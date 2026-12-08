export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsFetcher;
  BUILD?: string | undefined;
}

const NO_STORE_JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
} as const;

/**
 * Handles incoming HTTP requests for `/healthz`, `/mcp*`, and static asset fallback.
 */
export async function handleRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === '/healthz') {
    const build = typeof env.BUILD === 'string' && env.BUILD.length > 0 ? env.BUILD : 'dev';
    return Response.json(
      {
        ok: true,
        build,
        engine: '0.0.0',
        schema: '1',
        ranking: 'fit-1',
        tzdb: 'pending',
      },
      { status: 200, headers: NO_STORE_JSON_HEADERS },
    );
  }

  if (pathname === '/mcp' || pathname.startsWith('/mcp/')) {
    return Response.json(
      { error: 'not_implemented' },
      { status: 501, headers: NO_STORE_JSON_HEADERS },
    );
  }

  return env.ASSETS.fetch(request);
}

const worker = {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};

export default worker;
