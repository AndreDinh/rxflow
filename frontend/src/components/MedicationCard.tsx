import { useState } from 'react';
import { StatusBubble } from './StatusBubble';

interface Prescription {
  id: string;
  medicationName: string;
  rxNumber: string;
  quantity: string;
  status: string;
  expiresAt: string;
  refillsAuthorized: number;
  refillsRemaining: number;
  daysSupply: number | null;
  isControlledSubstance: boolean;
  controlledSchedule: string | null;
  isDeactivated: boolean;
  deactivatedReason: string | null;
}

interface Order {
  id: string;
  status: string;
  fulfillmentMethod: 'pickup' | 'mail_order';
  carrier: string | null;
  trackingNumber: string | null;
  etaShipDate: string | null;
  pharmacyName: string;
  statusBubble: { bubbleLabel: string; description: string } | null;
  cancellationDetail: { label: string; description: string } | null;
}

// Terminal order states where it makes sense to offer a fresh refill again.
const REORDERABLE_ORDER_STATUSES = new Set(['delivered', 'collected', 'cancelled']);

// Client-side glossary for the plain prescription-level statuses shown
// only when a prescription has no order in flight yet.
const PRESCRIPTION_STATUS_INFO: Record<string, { bubbleLabel: string; description: string }> = {
  active: {
    bubbleLabel: 'Active',
    description: 'This prescription is active. You can request a refill once your refill window opens.',
  },
  expired: {
    bubbleLabel: 'Expired',
    description: 'This prescription has expired and can no longer be filled. Contact your prescriber for a new one.',
  },
  cancelled: {
    bubbleLabel: 'Cancelled',
    description: 'This prescription was cancelled by your prescriber or pharmacist.',
  },
};

function initialsFor(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

// Buckets the computed days-supply into the two labels a patient actually
// cares about (30-day vs. 90-day, the standard retail vs. mail-order
// supply lengths), falling back to the exact day count for anything that
// doesn't cleanly fit either — a short antibiotic course, for instance.
function supplyLabel(daysSupply: number | null): string | null {
  if (daysSupply === null) return 'Varies (as needed)';
  if (daysSupply <= 33) return '30-Day Supply';
  if (daysSupply >= 84) return '90-Day Supply';
  return `${daysSupply}-Day Supply`;
}

export function MedicationCard({
  rx,
  order,
  patientFullName,
  onOrderRefill,
  placing,
}: {
  rx: Prescription;
  order: Order | null;
  patientFullName: string;
  onOrderRefill: (id: string) => void;
  placing: boolean;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [refillRequested, setRefillRequested] = useState(false);
  const isExpired = new Date(rx.expiresAt).getTime() < Date.now();
  const prescriptionDisplayStatus = rx.status === 'cancelled' ? 'cancelled' : isExpired ? 'expired' : 'active';

  const canOrder =
    rx.status === 'issued' &&
    !rx.isDeactivated &&
    !isExpired &&
    rx.refillsRemaining > 0 &&
    (!order || REORDERABLE_ORDER_STATUSES.has(order.status));

  // An order exists and is still worth looking at (not a dead end) — this
  // is when the reference design shows "View Order Details" instead of a
  // refill action.
  const hasViewableOrder = !!order && !canOrder;

  const nextEligible = isExpired
    ? 'Prescription expired'
    : rx.refillsRemaining > 0
      ? 'Refill Eligible'
      : 'No refills remaining';

  const showEta = order?.etaShipDate && order.status !== 'delivered' && order.status !== 'cancelled';

  return (
    <li className="border border-sage-400 bg-white rounded-sm p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-[260px]">
          {order ? (
            <StatusBubble
              status={order.status}
              info={order.statusBubble}
              cancellationDetail={order.cancellationDetail}
              carrier={order.carrier}
              trackingNumber={order.trackingNumber}
            />
          ) : (
            <StatusBubble status={prescriptionDisplayStatus} info={PRESCRIPTION_STATUS_INFO[prescriptionDisplayStatus]} />
          )}

          <h3 className="mt-2 font-body text-lg text-pine font-bold underline decoration-2 underline-offset-2">
            {rx.medicationName}
          </h3>

          {rx.isControlledSubstance && (
            <span className="inline-block mt-1 text-[11px] font-mono uppercase tracking-wide bg-clay/10 text-clay px-2 py-0.5 rounded-sm">
              Schedule {rx.controlledSchedule} · ID required at pickup
            </span>
          )}

          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-pine text-paper text-[11px] font-semibold shrink-0">
              {initialsFor(patientFullName)}
            </span>
            <span className="text-sm text-ink/70">{patientFullName}</span>
          </div>

          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-ink/70">
            <div>
              <dt className="inline text-ink/50">RX Number:</dt>{' '}
              <dd className="inline font-semibold text-ink">{rx.rxNumber}</dd>
            </div>
            <div>
              <dt className="inline text-ink/50">Next Eligible Fill Date:</dt>{' '}
              <dd className="inline font-semibold text-ink">{nextEligible}</dd>
            </div>
            <div>
              <dt className="inline text-ink/50">Quantity:</dt>{' '}
              <dd className="inline font-semibold text-ink">{rx.quantity}</dd>
            </div>
            <div>
              <dt className="inline text-ink/50">Supply:</dt>{' '}
              <dd className="inline font-semibold text-ink">{supplyLabel(rx.daysSupply)}</dd>
            </div>
            <div>
              <dt className="inline text-ink/50">{isExpired ? 'Expired On:' : 'Expires On:'}</dt>{' '}
              <dd className="inline font-semibold text-ink">{new Date(rx.expiresAt).toLocaleDateString()}</dd>
            </div>
          </dl>

          {/* Refills Available gets its own row, matching the reference layout. */}
          <p className="mt-1.5 text-xs text-ink/70">
            <span className="text-ink/50">Refills Available:</span>{' '}
            <span className="font-semibold text-ink">{rx.refillsRemaining}</span>
          </p>

          {order && (detailsOpen || hasViewableOrder) && (
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-ink/70 border-t border-sage-400 pt-2">
              <div>
                <dt className="inline text-ink/50">Pharmacy:</dt>{' '}
                <dd className="inline font-semibold text-ink">{order.pharmacyName}</dd>
              </div>
              {order.trackingNumber && (
                <div>
                  <dt className="inline text-ink/50">Tracking:</dt>{' '}
                  <dd className="inline font-semibold text-ink">
                    {order.carrier?.toUpperCase()} {order.trackingNumber}
                  </dd>
                </div>
              )}
              {showEta && (
                <div>
                  <dt className="inline text-ink/50">Estimated Arrival:</dt>{' '}
                  <dd className="inline font-semibold text-ink">
                    {new Date(order.etaShipDate as string).toLocaleDateString()}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {rx.isDeactivated && (
            <p className="text-xs text-clay mt-2">Deactivated by pharmacist: {rx.deactivatedReason}</p>
          )}
        </div>

        <div className="shrink-0">
          {canOrder ? (
            <button
              onClick={() => onOrderRefill(rx.id)}
              disabled={placing}
              className="bg-pine text-paper font-medium text-sm rounded-sm px-4 py-2.5 hover:bg-pine-700 transition disabled:opacity-60 whitespace-nowrap"
            >
              {placing ? 'Placing…' : 'Order Refill'}
            </button>
          ) : hasViewableOrder ? (
            <button
              onClick={() => setDetailsOpen((o) => !o)}
              className="border border-pine text-pine font-medium text-sm rounded-sm px-4 py-2.5 hover:bg-pine hover:text-paper transition whitespace-nowrap"
            >
              {detailsOpen ? 'Hide Order Details' : 'View Order Details'}
            </button>
          ) : rx.refillsRemaining === 0 || isExpired ? (
            refillRequested ? (
              <p className="text-xs text-pine font-medium max-w-[180px] text-right">
                Request sent to your prescriber.
              </p>
            ) : (
              <button
                onClick={() => setRefillRequested(true)}
                className="bg-pine text-paper font-medium text-sm rounded-sm px-4 py-2.5 hover:bg-pine-700 transition whitespace-nowrap"
              >
                Request Additional Refills
              </button>
            )
          ) : null}
        </div>
      </div>
    </li>
  );
}
