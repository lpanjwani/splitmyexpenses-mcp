// Receipt staging: the user uploads files through a capability link, then MCP tools read and attach them.
// The token is the only secret: KV holds its hash as the key name and files encrypted with a key derived from it.
import type { Env } from "./types.js";

export const MAX_FILES = 50;
export const MAX_BYTES = 25 * 1024 * 1024 - 4096; // KV value limit (25 MiB) minus our header and GCM overhead
const TTL = 3600;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];

export type Staged = { name: string; mime: string; bytes: Uint8Array };
type KV = Env["OAUTH_KV"];

export function assertAllowed(f: Staged) {
  if (!TYPES.includes(f.mime)) throw new Error("only JPEG, PNG, WebP, GIF or PDF");
  if (!f.bytes.length || f.bytes.length > MAX_BYTES) throw new Error("file is empty or over 25MB");
}

const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;

/** Shell command that sends a local file to slot 0 of an upload link. */
export function curlCommand(url: string, path: string) {
  const name = path.split(/[\\/]/).pop()!;
  const ext = name.split(".").pop()!.toLowerCase();
  const mime = TYPES.find((t) => t.split("/")[1] === (ext === "jpg" ? "jpeg" : ext));
  if (!mime) throw new Error("only JPEG, PNG, WebP, GIF or PDF");
  return `curl --fail-with-body -X PUT -H 'content-type: ${mime}' --data-binary ${quote(`@${path}`)} ${quote(`${url}/0?name=${encodeURIComponent(name)}`)}`;
}

const enc = new TextEncoder();
const sha = (s: string) => crypto.subtle.digest("SHA-256", enc.encode(s));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function derive(token: string) {
  return {
    prefix: `up:${hex(await sha(`name:${token}`))}`,
    key: await crypto.subtle.importKey("raw", await sha(`key:${token}`), "AES-GCM", false, ["encrypt", "decrypt"]),
  };
}

const ownerId = async (email: string) => hex(await sha(`owner:${email.toLowerCase()}`));

/**
 * Expiry (unix seconds) of a live link; throws if it never existed or has expired.
 * With `reader`, also requires that account to be the link's creator. Reading files always passes one.
 */
async function expiry(kv: KV, prefix: string, reader?: string) {
  const link = JSON.parse((await kv.get(prefix)) ?? "null");
  if (!link?.exp || (reader !== undefined && link.owner !== (await ownerId(reader))))
    throw new Error("upload link is invalid or expired; get a new one");
  return link.exp as number;
}

export async function createUpload(kv: KV, owner: string) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const exp = Math.floor(Date.now() / 1000) + TTL;
  await kv.put((await derive(token)).prefix, JSON.stringify({ exp, owner: await ownerId(owner) }), { expiration: exp });
  return token;
}

export async function putFile(kv: KV, token: string, n: number, f: Staged) {
  if (!Number.isInteger(n) || n < 0 || n >= MAX_FILES) throw new Error(`at most ${MAX_FILES} files per link`);
  assertAllowed(f);
  const { prefix, key } = await derive(token);
  const exp = await expiry(kv, prefix);
  if (exp - Date.now() / 1000 < 90) throw new Error("link is about to expire; get a new one"); // KV needs >=60s

  const head = enc.encode(JSON.stringify({ name: f.name.slice(0, 100), mime: f.mime }));
  const plain = new Uint8Array(2 + head.length + f.bytes.length);
  new DataView(plain.buffer).setUint16(0, head.length);
  plain.set(head, 2);
  plain.set(f.bytes, 2 + head.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const out = new Uint8Array(12 + sealed.length);
  out.set(iv);
  out.set(sealed, 12);
  await kv.put(`${prefix}:${n}`, out, { expiration: exp });
}

/** Slot numbers that hold a file. ponytail: KV list is eventually consistent; a just-uploaded file can lag ~60s. */
export async function listSlots(kv: KV, token: string, reader?: string) {
  const { prefix } = await derive(token);
  await expiry(kv, prefix, reader);
  const { keys } = await kv.list({ prefix: `${prefix}:` });
  return keys.map((k) => Number(k.name.split(":").pop())).sort((a, b) => a - b);
}

export async function getFile(kv: KV, token: string, n: number, reader: string): Promise<Staged> {
  const { prefix, key } = await derive(token);
  await expiry(kv, prefix, reader);
  const raw = await kv.get(`${prefix}:${n}`, "arrayBuffer");
  if (!raw) throw new Error(`no file ${n} on this upload link (or it expired)`);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, key, raw.slice(12)),
  );
  const len = new DataView(plain.buffer).getUint16(0);
  const head = JSON.parse(new TextDecoder().decode(plain.subarray(2, 2 + len)));
  return { ...head, bytes: plain.subarray(2 + len) };
}

// Photos are shrunk in the browser so the model can read them; PDFs and GIFs go as they are.
const page = (next: number) => `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Upload receipts</title><style>body{font:16px system-ui;max-width:420px;margin:8vh auto;padding:0 16px}input,button{width:100%;padding:10px;margin:6px 0;font:inherit;box-sizing:border-box}li{overflow-wrap:anywhere}</style>
<h2>Upload receipts</h2><p>Up to ${MAX_FILES} images or PDFs, 25MB each. When done, go back to your chat.</p>
<input id=f type=file multiple accept="image/*,.heic,.heif,application/pdf"><button id=b>Upload</button><p id=s role=status></p><ul id=l></ul>
<script>
let next = ${next};
// HEIC: only some browsers decode it natively; others load a pinned decoder on demand.
function loadHeic() {
  return (window.heicLoad ||= new Promise((ok, no) => {
    const t = document.createElement("script");
    t.src = "https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js";
    t.integrity = "sha384-f0j56i/85T2+bZ9Y5sSaw7lvxHImEr3LuncAm2tNkfvJdhfcNBPj7ES//QWvXCYC";
    t.crossOrigin = "anonymous";
    t.onload = ok;
    t.onerror = () => { window.heicLoad = null; t.remove(); no(new Error("could not load the HEIC converter")); };
    document.head.appendChild(t);
  }));
}
async function decode(file) {
  try { return await createImageBitmap(file); }
  catch (e) {
    if (!/\\.(heic|heif)$/i.test(file.name) && !/hei[cf]/.test(file.type)) throw e;
    await loadHeic();
    return createImageBitmap(await HeicTo({ blob: file, type: "image/jpeg", quality: 0.9 }));
  }
}
async function shrink(file) {
  // HEIC files often have an empty type, so only the pass-through types are matched here
  if (file.type === "application/pdf" || file.type === "image/gif") return file;
  const img = await decode(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  if (k === 1 && file.size < 500000 && /jpeg|png|webp/.test(file.type)) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((o) => (o ? ok(o) : no(new Error("could not convert"))), "image/jpeg", 0.85));
}
b.onclick = async () => {
  b.disabled = true;
  let done = 0;
  const files = [...f.files];
  for (const file of files) {
    const li = l.appendChild(document.createElement("li"));
    li.textContent = file.name + ": uploading";
    try {
      const body = await shrink(file);
      // a converted photo is a JPEG: name it one, so nothing downstream takes it for HEIC
      const name = body !== file && body.type === "image/jpeg" ? file.name.replace(/\\.[^.]*$/, "") + ".jpg" : file.name;
      const r = await fetch(location.pathname + "/" + next + "?name=" + encodeURIComponent(name), {
        method: "PUT", headers: { "content-type": body.type }, body,
      });
      if (!r.ok) throw new Error(await r.text());
      next++; done++;
      li.textContent = file.name + ": uploaded";
    } catch (e) {
      li.textContent = file.name + ": failed, " + e.message;
    }
  }
  s.textContent = done + " of " + files.length + " uploaded.";
  f.value = ""; b.disabled = false;
};
</script>`;

const headers = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

/** GET /upload/<token> shows the form; PUT /upload/<token>/<n>?name= stores one file (raw body). */
export async function handleUpload(request: Request, kv: KV): Promise<Response> {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/upload\/([0-9a-f]{64})(?:\/(\d{1,2}))?$/);
  if (!m) return new Response("not found", { status: 404, headers });
  const [, token, slot] = m;
  try {
    if (request.method === "GET" && slot === undefined) {
      const next = ((await listSlots(kv, token)).at(-1) ?? -1) + 1;
      return new Response(page(next), { headers: { ...headers, "content-type": "text/html;charset=utf-8" } });
    }
    if (request.method !== "PUT" || slot === undefined)
      return new Response("method not allowed", { status: 405, headers });
    if (Number(request.headers.get("content-length")) > MAX_BYTES) throw new Error("file is over 25MB");
    await putFile(kv, token, Number(slot), {
      name: url.searchParams.get("name") || `receipt-${slot}`,
      mime: (request.headers.get("content-type") ?? "").split(";")[0],
      bytes: new Uint8Array(await request.arrayBuffer()),
    });
    return new Response("ok", { headers });
  } catch (e) {
    return new Response((e as Error).message, { status: 400, headers });
  }
}
