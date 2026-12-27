# splitmyexpenses-mcp

A remote [MCP](https://modelcontextprotocol.io) server that lets Claude (or any MCP client) read and edit your
[SplitMyExpenses](https://app.splitmyexpenses.com) account. Runs on Cloudflare Workers; multi-user via OAuth 2.1.

> Unofficial: it drives SplitMyExpenses' web API (session cookie + XSRF), which may change without notice.

## Tools

| Tool | What it does |
|---|---|
| `list_groups` | Your expense groups, with members (`keyedUsers` = id → name). |
| `list_friends` | Friends with balances. |
| `list_categories` | Category name → id map (ids 1–134) for create/update. |
| `list_expenses` | Every expense in a group or a friend's non-group balance (all pages). |
| `create_expense` | Create an equal-split expense, or a solo one-person expense. |
| `update_expense` | Edit fields; amount/participants/payer changes recompute an equal split. |
| `delete_expense` | Permanently delete (requires `confirm: true`). |
| `get_presigned_upload_url` | One-hour link to upload up to 50 images/PDFs (25MB each). |
| `view_upload` | Let the model read an uploaded receipt. |
| `add_attachment_from_upload` | Attach an uploaded file to an expense. |
| `add_attachment_from_path` | Returns a `curl` command that uploads a local file (needs a shell). |
| `add_attachment_from_base64` | Attach a small base64 file directly. |
| `delete_attachment` | Permanently delete an attachment (requires `confirm: true`; id from `list_expenses`). |

Conventions:
- **Amounts are minor units**: AED 119.20 = `11920`.
- **Scope**: tools that take it need exactly one of `group_id` (a group) or `friend_id` (a non-group expense).
- **User ids** come from `list_groups` / `list_friends`; never guess them.
- **Dates** are `YYYY-MM-DD`; currency defaults to `AED`.

### Solo (one-person) expenses

Omit `participants` on `create_expense` and only the payer is in the split:

```json
{ "group_id": 21896, "description": "Taxi", "amount": 4500, "date": "2026-10-04", "paid_by": 6913 }
```

Passing `participants: [6913]` is equivalent. `update_expense` can also shrink a split to one person the same way.

## How it works

```
MCP client ──OAuth──▶ Worker ──▶ AuthHandler (/authorize sign-in form, validates SME login)
           ──/mcp───▶ Worker ──▶ SplitMyExpensesMCP (Durable Object per session)
                                    └─ SME (domain API) ─ SmeSession (cookies, XSRF, re-login) ─▶ app.splitmyexpenses.com
```

| File | Role |
|---|---|
| `site/` | React front end for every page (Vite), built on deploy and served as static assets. |
| `src/render.ts` | Serves the built app with the page's data (sign-in, upload, errors) embedded. |
| `src/index.ts` | Entry: wires `OAuthProvider` (`/mcp`, `/authorize`, `/token`, `/register`). |
| `src/auth.ts` | `AuthHandler` + `ConsentPage`: sign-in form; verifies credentials by logging in. |
| `src/mcp.ts` | `SplitMyExpensesMCP`: registers the tools. |
| `src/upload.ts` | Upload route and encrypted temporary file storage (KV). |
| `src/sme.ts` | `SME`: groups, friends, expenses, equal-split maths, attachments. |
| `src/session.ts` | `SmeSession`: cookie jar, XSRF header, one retry on 401/419. |
| `src/types.ts`, `src/categories.ts` | Shared types; category id map. |

Credentials: SplitMyExpenses has no token API, so your email and password are stored in the OAuth grant `props`,
encrypted at rest by `workers-oauth-provider`, and used only to sign in for you. Google-only accounts must set a
password in SplitMyExpenses first.

## Deploy

```sh
npm i
npx wrangler kv namespace create OAUTH_KV   # paste the id into wrangler.jsonc
npx wrangler deploy                          # set CLOUDFLARE_ACCOUNT_ID if you have several accounts
```

Then add `https://<worker>.workers.dev/mcp` as a connector. See [INSTALL.md](INSTALL.md) for Claude Desktop,
Claude Code, Gemini and OpenAI. Clients register automatically (DCR); CIMD is not enabled.

Develop: `npm run dev` (local), `npm run check` (typecheck), `npx prettier --write src` (format, 120 cols).

## Limits

- Equal splits only for create/update (unequal `splitType 2` needs the Python wrapper).
- The sign-in form has no rate limit or CSRF token; add Turnstile if you expose it widely.
- Solo expenses assume the API accepts a single-share split, which works for group expenses; untested for friend scope.
- `delete_attachment` uses the conventional `DELETE /expenses/{id}/attachments/{attachment_id}` route, unverified live.
- `get_expense` scans all pages, so very large groups are slower to edit.
