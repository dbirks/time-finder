export interface OutputActionsProps {
  onCopySummary: () => void;
  onDownloadIcs: () => void;
  onBack: () => void;
  compact?: boolean;
}

export function OutputActions({
  onCopySummary,
  onDownloadIcs,
  onBack,
  compact = false,
}: OutputActionsProps) {
  return (
    <div className="tf-output-row" data-testid="output-actions">
      <button
        type="button"
        className="tf-pill-btn tf-primary"
        data-testid="copy-summary-btn"
        onClick={onCopySummary}
      >
        Copy summary
      </button>
      <button
        type="button"
        className="tf-pill-btn"
        data-testid="download-ics-btn"
        onClick={onDownloadIcs}
      >
        Download .ics
      </button>
      <button
        type="button"
        className="tf-pill-btn tf-output-back"
        data-testid="back-to-add-btn"
        aria-label="Back to adding zones"
        onClick={onBack}
      >
        {compact ? '← Back' : '← Back to adding zones'}
      </button>
    </div>
  );
}
