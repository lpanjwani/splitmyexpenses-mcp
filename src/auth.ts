import { SME } from "./sme.js";
import { handleUpload } from "./upload.js";
import { render } from "./render.js";
import type { Env, Props } from "./types.js";

// ponytail: no per-attempt rate limit or CSRF token on the form; the OAuth request is re-validated from the query string on POST. Add Turnstile if exposed publicly.
export class AuthHandler {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/upload/")) return handleUpload(request, env);
    if (url.pathname !== "/authorize")
      return render(
        env.ASSETS,
        request,
        { page: "message", label: "404", heading: "Page not found", detail: "Connect your MCP client at /mcp." },
        { status: 404 },
      );

    const oauthReq = await env.OAUTH_PROVIDER.parseAuthRequest(new Request(url, { method: "GET" }));
    const client = await env.OAUTH_PROVIDER.lookupClient(oauthReq.clientId);
    // the sign-in form shown during the OAuth authorize step
    const consent = (error = "") =>
      render(env.ASSETS, request, {
        page: "signin",
        client: client?.clientName ?? oauthReq.clientId,
        host: new URL(oauthReq.redirectUri).host,
        action: url.pathname + url.search,
        error,
      });

    if (request.method !== "POST") return consent();
    const creds = await this.readCredentials(request);
    try {
      await new SME(creds.email, creds.password).login();
    } catch {
      return consent("Sign-in to SplitMyExpenses failed. Check your email and password.");
    }

    const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
      request: oauthReq,
      userId: encodeURIComponent(creds.email.toLowerCase()),
      metadata: { email: creds.email },
      scope: oauthReq.scope,
      props: creds satisfies Props,
    });
    return Response.redirect(redirectTo, 302);
  }

  private async readCredentials(request: Request): Promise<Props> {
    const f = await request.formData();
    return { email: String(f.get("email") ?? "").trim(), password: String(f.get("password") ?? "") };
  }
}
