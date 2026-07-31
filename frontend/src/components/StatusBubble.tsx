import { useState } from 'react';
import { Link } from 'react-router-dom';

interface StatusInfo {
  bubbleLabel: string;
  description: string;
}

interface CancellationInfo {
  label: string;
  description: string;
}

const HOLD_STATUSES = new Set(['prior_auth_required', 'on_hold']);
const NEGATIVE_STATUSES = new Set(['cancelled', 'expired']);

/**
 * The one shared status indicator used by both the prescription list and
 * order tracking — same component, same colors, same interaction, so the
 * two sections read as one consistent design rather than two different
 * ones. Internal pipeline labels (data_entry, data_verification, etc.)
 * never reach this component's text directly — callers always pass a
 * plain-language `info.bubbleLabel` / `info.description`.
 *
 * Color logic (shared across every use of this component):
 *   - "cancelled" / "expired" → red/clay, for a status that needs
 *     attention and won't resolve on its own
 *   - "prior_auth_required" / "on_hold" → amber (a pause, not a failure)
 *   - everything else, including "active" → solid pine, the same
 *     treatment any other in-progress or positive status gets
 *
 * Interaction: hover is pure CSS (`group-hover`), so it doesn't depend on
 * any JavaScript event firing correctly. Click toggles an independent
 * "pinned open" state that works identically on touch devices.
 */
export function StatusBubble({
  status,
  info,
  cancellationDetail,
  carrier,
  trackingNumber,
}: {
  status: string;
  info: StatusInfo | null;
  cancellationDetail?: CancellationInfo | null;
  carrier?: string | null;
  trackingNumber?: string | null;
}) {
  const [pinned, setPinned] = useState(false);
  const label = cancellationDetail ? cancellationDetail.label : info?.bubbleLabel || status;
  const isNegative = NEGATIVE_STATUSES.has(status);
  const isHold = HOLD_STATUSES.has(status);

  return (
    <div className="group inline-block max-w-full">
      <button
        type="button"
        onClick={() => setPinned((p) => !p)}
        aria-expanded={pinned}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
          isNegative
            ? 'bg-clay/[0.06] text-clay border-clay'
            : isHold
              ? 'bg-amber-100 text-pine-900 border-amber'
              : 'bg-pine text-paper border-pine'
        }`}
      >
        {isNegative && (
          <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.4" />
            <path d="M10 6v5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="10" cy="13.6" r="1" fill="currentColor" />
          </svg>
        )}
        {label}
        <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
          <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10 9.2v4.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="10" cy="6.2" r="1" fill="currentColor" />
        </svg>
      </button>

      <div
        className={`mt-2 max-w-sm border border-sage-400 bg-white rounded-sm p-3 text-sm text-ink/80 shadow-sm ${
          pinned ? 'block' : 'hidden group-hover:block'
        }`}
      >
        <p>{cancellationDetail ? cancellationDetail.description : info?.description}</p>
        {trackingNumber && (
          <p className="mt-2 font-mono text-xs text-ink/60">
            {carrier?.toUpperCase()} tracking: {trackingNumber}
          </p>
        )}
        {status === 'prior_auth_required' && (
          <Link to="/help/prior-authorization" className="mt-2 inline-block text-xs underline text-pine">
            Learn more about prior authorization
          </Link>
        )}
      </div>
    </div>
  );
}
