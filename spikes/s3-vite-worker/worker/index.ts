export interface Env {
  ASSETS: Fetcher;
}

const NO_STORE_JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
} as const;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/healthz") {
      return Response.json(
        { ok: true, build: "s3" },
        { status: 200, headers: NO_STORE_JSON_HEADERS },
      );
    }

    if (pathname === "/mcp" || pathname.startsWith("/mcp/")) {
      return Response.json(
        { error: "not_implemented" },
        { status: 501, headers: NO_STORE_JSON_HEADERS },
      );
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
