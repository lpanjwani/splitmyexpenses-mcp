import layout from "./templates/layout.html";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** `{{name}}` inserts an escaped value, `{{{name}}}` inserts trusted HTML. Single pass: values are never re-expanded. */
export const fill = (template: string, values: Record<string, string> = {}) =>
  template.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g, (_, raw, name) =>
    raw ? (values[raw] ?? "") : esc(values[name] ?? ""),
  );

/** A page template wrapped in the shared layout. */
export const render = (
  template: string,
  title: string,
  values: Record<string, string> = {},
  init: { status?: number; headers?: Record<string, string> } = {},
) =>
  new Response(fill(layout, { title, body: fill(template, values) }), {
    status: init.status,
    headers: { "x-frame-options": "DENY", ...init.headers, "content-type": "text/html;charset=utf-8" },
  });
