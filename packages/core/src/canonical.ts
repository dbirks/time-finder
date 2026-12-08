/**
 * Canonical JSON for browser/MCP parity: objects are serialised with their
 * keys sorted recursively, arrays keep their order. Numbers follow
 * JSON.stringify (non-finite -> null). Undefined values are skipped in
 * objects and serialised as null inside arrays (JSON.stringify semantics);
 * a top-level undefined/null-ish value serialises as 'null'.
 */
export function canonicalJson(value: unknown): string {
  return serialize(value);
}

function serialize(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    case 'undefined':
      return 'null';
    case 'object': {
      if (Array.isArray(value)) {
        const parts: string[] = [];
        for (const item of value) parts.push(serialize(item));
        return `[${parts.join(',')}]`;
      }
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record).sort();
      const parts: string[] = [];
      for (const key of keys) {
        const item = record[key];
        if (item === undefined) continue; // JSON.stringify skips undefined values
        parts.push(`${JSON.stringify(key)}:${serialize(item)}`);
      }
      return `{${parts.join(',')}}`;
    }
    default:
      // Functions/symbols/bigints: JSON.stringify drops or throws; keep it
      // simple and predictable for engine outputs.
      return 'null';
  }
}
