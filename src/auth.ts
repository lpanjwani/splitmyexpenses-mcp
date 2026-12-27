import { SME } from "./sme.js";
import { handleUpload } from "./upload.js";
import { render } from "./render.js";
import home from "./templates/home.html";
import message from "./templates/message.html";
import signin from "./templates/signin.html";
import type { Env, Props } from "./types.js";

/** The sign-in form shown during the OAuth authorize step. */
class ConsentPage {
  constructor(
    private client: string,
    private host: string,
    private action: string,
  ) {}

  render(error = "") {
    return render(signin, "Connect SplitMyExpenses", {
      client: this.client,
      host: this.host,
      action: this.action,
      error,
      hidden: error ? "" : "hidden",
    });
  }
}

// ponytail: no per-attempt rate limit or CSRF token on the form; the OAuth request is re-validated from the query string on POST. Add Turnstile if exposed publicly.
export class AuthHandler {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/upload/")) return handleUpload(request, env.OAUTH_KV);
    if (url.pathname === "/") return render(home, "SplitMyExpenses MCP", { url: `${url.origin}/mcp` });
    if (url.pathname !== "/authorize")
      return render(
        message,
        "Page not found",
        { label: "404", heading: "Page not found", detail: "Connect your MCP client at /mcp." },
        { status: 404 },
      );

    const oauthReq = await env.OAUTH_PROVIDER.parseAuthRequest(new Request(url, { method: "GET" }));
    const client = await env.OAUTH_PROVIDER.lookupClient(oauthReq.clientId);
    const consent = new ConsentPage(
      client?.clientName ?? oauthReq.clientId,
      new URL(oauthReq.redirectUri).host,
      url.pathname + url.search,
    );

    if (request.method !== "POST") return consent.render();
    const creds = await this.readCredentials(request);
    try {
      await new SME(creds.email, creds.password).login();
    } catch {
      return consent.render("Sign-in to SplitMyExpenses failed. Check your email and password.");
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
