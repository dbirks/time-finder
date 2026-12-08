/**
 * "Opened from a shared link" notice (ADR-0011 item 5, handoff screenshot 14).
 * Dismissible; the app never rewrites the URL it was opened with.
 */

import { icons } from '@time-finder/ui';
import './share.css';

export interface ShareLinkBannerProps {
  onDismiss: () => void;
}

export function ShareLinkBanner({ onDismiss }: ShareLinkBannerProps) {
  return (
    <div className="tf-share-banner" role="note" data-testid="share-link-banner">
      <span
        className="tf-icon-inline"
        aria-hidden="true"
        // Static handoff SVG icon from @time-finder/ui
        dangerouslySetInnerHTML={{ __html: icons.shareLink }}
      />
      <p className="tf-share-banner-text">
        Opened from a shared link. Change anything; it’s only on your screen.
      </p>
      <button
        type="button"
        className="tf-pill-btn tf-share-banner-ok"
        data-testid="share-banner-dismiss"
        onClick={onDismiss}
      >
        OK
      </button>
    </div>
  );
}
