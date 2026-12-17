import type { ReactElement } from 'react';

import './Wordmark.css';

/**
 * The "timezone pie" wordmark (README "The logo and wordmark", ADR-0023):
 * lower-case "timezone " followed by "pie" in the sunset colour. It inherits
 * its size from the header (18 px) or the intro h1 (30 px), and its text
 * content is exactly "timezone pie".
 */
export function Wordmark(): ReactElement {
  return (
    <span className="tf-wordmark">
      {'timezone '}
      <span className="tf-wordmark-pie">pie</span>
    </span>
  );
}
