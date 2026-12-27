/** Data the React app (site/) reads from the page to decide what to show. */
export type Page =
  | { page: "signin"; client: string; host: string; action: string; error: string }
  | { page: "upload"; max: number; next: number }
  | { page: "message"; label: string; heading: string; detail: string };

const TITLES = { signin: "Connect SplitMyExpenses", upload: "Upload receipts" };

/** The built app shell with `data` embedded. `<` is escaped so no value can close the script tag. */
export async function render(
  assets: Fetcher,
  request: Request,
  data: Page,
  init: { status?: number; headers?: Record<string, string> } = {},
) {
  const shell = await (await assets.fetch(new URL("/", request.url))).text();
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const html = shell
    .replace(/<title>.*?<\/title>/, () => `<title>${data.page === "message" ? data.heading : TITLES[data.page]}</title>`)
    .replace("</head>", () => `<script type="application/json" id="page">${json}</script></head>`);
  return new Response(html, {
    status: init.status,
    headers: { "x-frame-options": "DENY", ...init.headers, "content-type": "text/html;charset=utf-8" },
  });
}
