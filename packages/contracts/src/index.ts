/**
 * @time-finder/contracts — the single validated data contract shared by
 * core, mcp, geo, ui and web. Zod schemas + inferred types, LIMITS, error
 * codes and share-link encoding. No runtime dependencies besides zod.
 */

export const SCHEMA_VERSION = '1';

export * from './errors';
export * from './limits';
export * from './time';
export * from './schedule';
export * from './requests';
export * from './results';
export * from './share';
