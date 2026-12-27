// HEIC: only some browsers decode it natively; others load a pinned decoder on demand.
function loadHeic() {
  return (window.heicLoad ||= new Promise((ok, no) => {
    const t = document.createElement("script");
    t.src = "https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js";
    t.integrity = "sha384-f0j56i/85T2+bZ9Y5sSaw7lvxHImEr3LuncAm2tNkfvJdhfcNBPj7ES//QWvXCYC";
    t.crossOrigin = "anonymous";
    t.onload = ok;
    t.onerror = () => {
      window.heicLoad = null;
      t.remove();
      no(new Error("could not load the HEIC converter"));
    };
    document.head.appendChild(t);
  }));
}

async function decode(file) {
  try {
    return await createImageBitmap(file);
  } catch (e) {
    if (!/\.(heic|heif)$/i.test(file.name) && !/hei[cf]/.test(file.type)) throw e;
    await loadHeic();
    return createImageBitmap(await window.HeicTo({ blob: file, type: "image/jpeg", quality: 0.9 }));
  }
}

/** Photos are shrunk in the browser so the model can read them; PDFs and GIFs go as they are. */
export async function shrink(file) {
  // HEIC files often have an empty type, so only the pass-through types are matched here
  if (file.type === "application/pdf" || file.type === "image/gif") return file;
  const img = await decode(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  if (k === 1 && file.size < 500000 && /jpeg|png|webp/.test(file.type)) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) =>
    c.toBlob((o) => (o ? ok(o) : no(new Error("could not convert"))), "image/jpeg", 0.85),
  );
}
