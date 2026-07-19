import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../api/client';
import { MedicationCard } from '../components/MedicationCard';
import { ShippingExpectationsBanner } from '../components/ShippingExpectationsBanner';
import { NotificationsPanel } from '../components/NotificationsPanel';

interface Prescription {
  id: string;
  medicationName: string;
  rxNumber: string;
  quantity: string;
  status: string;
  issuedAt: string;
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
  prescriptionId: string;
  status: string;
  fulfillmentMethod: 'pickup' | 'mail_order';
  carrier: string | null;
  trackingNumber: string | null;
  etaShipDate: string | null;
  requestedAt: string;
  medicationName: string;
  pharmacyName: string;
  statusBubble: { bubbleLabel: string; description: string } | null;
  cancellationDetail: { label: string; description: string } | null;
}

interface ShippingExpectations {
  processingDaysMin: number;
  processingDaysMax: number;
  shippingDaysMin: number;
  shippingDaysMax: number;
  totalDaysMin: number;
  totalDaysMax: number;
  summary: string;
}

const NEEDS_ATTENTION = new Set(['prior_auth_required', 'on_hold']);
const COMPLETED = new Set(['delivered', 'collected']);
const IN_PROGRESS = new Set(['requested', 'data_entry', 'data_verification', 'preparing', 'ready', 'shipped']);

type StatusFilter = 'all' | 'active' | 'in_progress' | 'needs_attention' | 'completed' | 'cancelled';
type Timeframe = '6' | '12' | '24' | 'all';

export default function Dashboard() {
  const { user, token } = useAuth();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'pickup' | 'mail_order'>('mail_order');
  const [shippingExpectations, setShippingExpectations] = useState<ShippingExpectations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [placingFor, setPlacingFor] = useState<string | null>(null);
  const [rxSearch, setRxSearch] = useState('');
  const [rxStatusFilter, setRxStatusFilter] = useState<StatusFilter>('all');
  const [rxSort, setRxSort] = useState<'recent' | 'name'>('recent');
  const [timeframe, setTimeframe] = useState<Timeframe>('24');
  const [showExpired, setShowExpired] = useState(true);
  const [showZeroRefills, setShowZeroRefills] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'hidden'>('active');

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [rxRes, orderRes, configRes] = await Promise.all([
        apiRequest<{ prescriptions: Prescription[] }>('/prescriptions', { token }),
        apiRequest<{ orders: Order[] }>('/orders', { token }),
        apiRequest<{ shippingExpectations: ShippingExpectations }>('/config/shipping-expectations'),
      ]);
      setPrescriptions(rxRes.prescriptions);
      setOrders(orderRes.orders);
      setShippingExpectations(configRes.shippingExpectations);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your records.');
    }
  }, [token]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function orderPrescription(prescriptionId: string) {
    if (!token) return;
    setPlacingFor(prescriptionId);
    setError(null);
    try {
      await apiRequest('/orders', { method: 'POST', token, body: { prescriptionId, fulfillmentMethod } });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not place that order.');
    } finally {
      setPlacingFor(null);
    }
  }

  // One entry per prescription, paired with its most recent order (if any).
  const merged = prescriptions.map((rx) => {
    const rxOrders = orders
      .filter((o) => o.prescriptionId === rx.id)
      .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
    return { rx, order: rxOrders[0] || null };
  });

  function effectiveStatusBucket(rx: Prescription, order: Order | null): StatusFilter {
    if (order) {
      if (order.status === 'cancelled') return 'cancelled';
      if (NEEDS_ATTENTION.has(order.status)) return 'needs_attention';
      if (COMPLETED.has(order.status)) return 'completed';
      if (IN_PROGRESS.has(order.status)) return 'in_progress';
    }
    if (rx.status === 'cancelled') return 'cancelled';
    const isExpired = new Date(rx.expiresAt).getTime() < Date.now();
    return isExpired ? 'cancelled' : 'active';
  }

  const timeframeCutoff = timeframe === 'all' ? null : Date.now() - Number(timeframe) * 30 * 86400000;

  const filtered = merged
    .filter(({ rx }) => rx.medicationName.toLowerCase().includes(rxSearch.toLowerCase()))
    .filter(({ rx, order }) => rxStatusFilter === 'all' || effectiveStatusBucket(rx, order) === rxStatusFilter)
    .filter(({ rx }) => showExpired || new Date(rx.expiresAt).getTime() >= Date.now())
    .filter(({ rx }) => showZeroRefills || rx.refillsRemaining > 0)
    .filter(({ rx }) => !timeframeCutoff || new Date(rx.issuedAt).getTime() >= timeframeCutoff)
    .sort((a, b) =>
      rxSort === 'name'
        ? a.rx.medicationName.localeCompare(b.rx.medicationName)
        : new Date(b.rx.issuedAt).getTime() - new Date(a.rx.issuedAt).getTime()
    );

  const activeCount = merged.filter(
    ({ rx }) => rx.status !== 'cancelled' && new Date(rx.expiresAt).getTime() >= Date.now()
  ).length;

  return (
    <div className="space-y-10">
      {error && <p className="text-sm text-clay">{error}</p>}

      <section>
        <div className="flex items-center gap-2 mb-4">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="text-clay shrink-0">
            <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.6" />
            <path d="M10 6v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="10" cy="13.6" r="1.1" fill="currentColor" />
          </svg>
          <h2 className="font-body text-xl font-extrabold text-ink">Important!</h2>
        </div>
        <div className="border-l-4 border-clay bg-clay/5 rounded-sm p-4">
          <NotificationsPanel />
        </div>
      </section>

      {shippingExpectations && fulfillmentMethod === 'mail_order' && (
        <ShippingExpectationsBanner expectations={shippingExpectations} />
      )}

      <section>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <h1 className="font-body text-3xl font-extrabold text-ink">Prescription List</h1>
          <select
            value={fulfillmentMethod}
            onChange={(e) => setFulfillmentMethod(e.target.value as 'pickup' | 'mail_order')}
            className="border border-sage-400 rounded-sm px-2 py-1.5 bg-white text-xs font-mono uppercase tracking-wide"
          >
            <option value="mail_order">Ship to me</option>
            <option value="pickup">Pick up in store</option>
          </select>
        </div>

        <div className="flex items-center gap-6 border-b border-sage-400 mb-5">
          <button
            onClick={() => setActiveTab('active')}
            className={`pb-3 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              activeTab === 'active' ? 'border-pine text-pine' : 'border-transparent text-ink/50 hover:text-ink'
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            onClick={() => setActiveTab('hidden')}
            className={`pb-3 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              activeTab === 'hidden' ? 'border-pine text-pine' : 'border-transparent text-ink/50 hover:text-ink'
            }`}
          >
            My Hidden Prescriptions (0)
          </button>
        </div>

        {activeTab === 'active' && (
          <>
            <div className="relative mb-5">
              <input
                type="search"
                value={rxSearch}
                onChange={(e) => setRxSearch(e.target.value)}
                placeholder="Search for Prescription"
                className="w-full border border-sage-400 rounded-sm pl-3 pr-9 py-2.5 bg-white text-sm"
              />
              <svg
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/40"
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M18 18l-4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>

            <h2 className="font-body text-sm font-bold text-ink mb-3">Rx Filters</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <label className="text-xs text-ink/60">
                Family Member
                <select
                  value="everyone"
                  disabled
                  className="mt-1 w-full border border-sage-400 rounded-sm px-2 py-2 bg-white text-ink text-sm"
                >
                  <option value="everyone">Everyone</option>
                </select>
              </label>
              <label className="text-xs text-ink/60">
                Status
                <select
                  value={rxStatusFilter}
                  onChange={(e) => setRxStatusFilter(e.target.value as StatusFilter)}
                  className="mt-1 w-full border border-sage-400 rounded-sm px-2 py-2 bg-white text-ink text-sm"
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="in_progress">In progress</option>
                  <option value="needs_attention">Needs attention</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              <label className="text-xs text-ink/60">
                Timeframe
                <select
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as Timeframe)}
                  className="mt-1 w-full border border-sage-400 rounded-sm px-2 py-2 bg-white text-ink text-sm"
                >
                  <option value="6">Up to 6 Months</option>
                  <option value="12">Up to 12 Months</option>
                  <option value="24">Up to 24 Months</option>
                  <option value="all">All Time</option>
                </select>
              </label>
              <label className="text-xs text-ink/60">
                Sort By
                <select
                  value={rxSort}
                  onChange={(e) => setRxSort(e.target.value as typeof rxSort)}
                  className="mt-1 w-full border border-sage-400 rounded-sm px-2 py-2 bg-white text-ink text-sm"
                >
                  <option value="recent">Most Relevant</option>
                  <option value="name">Name A–Z</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-6 mb-6">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={showExpired}
                  onChange={(e) => setShowExpired(e.target.checked)}
                  className="h-4 w-4 accent-pine"
                />
                Display Expired
              </label>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={showZeroRefills}
                  onChange={(e) => setShowZeroRefills(e.target.checked)}
                  className="h-4 w-4 accent-pine"
                />
                Display Zero Refills
              </label>
            </div>

            {prescriptions.length === 0 ? (
              <p className="text-sm text-ink/60 border border-dashed border-sage-400 rounded-sm p-6">
                No prescriptions on file yet.
              </p>
            ) : filtered.length === 0 ? (
              <p className="text-sm text-ink/60 border border-dashed border-sage-400 rounded-sm p-6">
                No prescriptions match your search or filters.
              </p>
            ) : (
              <ul className="space-y-3">
                {filtered.map(({ rx, order }) => (
                  <MedicationCard
                    key={rx.id}
                    rx={rx}
                    order={order}
                    patientFullName={user?.fullName || ''}
                    onOrderRefill={orderPrescription}
                    placing={placingFor === rx.id}
                  />
                ))}
              </ul>
            )}
          </>
        )}

        {activeTab === 'hidden' && (
          <p className="text-sm text-ink/60 border border-dashed border-sage-400 rounded-sm p-6">
            You haven't hidden any prescriptions.
          </p>
        )}
      </section>
    </div>
  );
}
