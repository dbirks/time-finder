import { McpServer } from '@modelcontextprotocol/server';

import { ENGINE_VERSION } from '@time-finder/core';

import { registerSchedulingTools, type ToolDeps } from './tools';

/**
 * Fresh McpServer with all scheduling tools registered (one per request in
 * the stateless server adapter; spike S2 pattern). Version tracks the core
 * engine release.
 */
export function createServer(deps: ToolDeps): McpServer {
  const server = new McpServer({
    name: 'time-finder',
    version: ENGINE_VERSION,
  });
  registerSchedulingTools(server, deps);
  return server;
}
