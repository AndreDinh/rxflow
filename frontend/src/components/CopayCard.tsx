interface InsurancePlan {
  id: string;
  planType: 'pharmacy_insurance' | 'manufacturer_coupon' | 'other_coupon';
  bin: string;
  pcn: string | null;
  grp: string | null;
  memberId: string;
  isPrimary: boolean;
}

const PLAN_LABEL: Record<string, string> = {
  pharmacy_insurance: 'Pharmacy Insurance',
  manufacturer_coupon: 'Manufacturer Coupon',
  other_coupon: 'Coupon',
};

export function CopayCard({ plan, patientFullName }: { plan: InsurancePlan; patientFullName: string }) {
  return (
    <div className="relative w-full max-w-sm aspect-[1.586/1] rounded-xl bg-pine text-paper p-5 shadow-md overflow-hidden">
      <div
        className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-pine-700/40"
        aria-hidden="true"
      />
      <div
        className="absolute -right-2 top-16 h-28 w-28 rounded-full bg-pine-900/40"
        aria-hidden="true"
      />
      <div className="relative flex flex-col justify-between h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">RxFlow</p>
            <p className="font-mono text-[10px] uppercase tracking-widest opacity-70">
              {PLAN_LABEL[plan.planType]}
              {plan.isPrimary ? ' · Primary' : ''}
            </p>
          </div>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="opacity-80">
            <circle cx="9" cy="12" r="7" fill="currentColor" opacity="0.55" />
            <circle cx="15" cy="12" r="7" fill="currentColor" opacity="0.85" />
          </svg>
        </div>

        <div className="grid grid-cols-3 gap-3 font-mono text-xs">
          <div>
            <p className="opacity-60 text-[10px] uppercase tracking-wide">BIN</p>
            <p className="font-semibold tracking-wider">{plan.bin}</p>
          </div>
          <div>
            <p className="opacity-60 text-[10px] uppercase tracking-wide">PCN</p>
            <p className="font-semibold tracking-wider">{plan.pcn || '—'}</p>
          </div>
          <div>
            <p className="opacity-60 text-[10px] uppercase tracking-wide">GRP</p>
            <p className="font-semibold tracking-wider">{plan.grp || '—'}</p>
          </div>
        </div>

        <div className="flex items-end justify-between">
          <div>
            <p className="opacity-60 text-[10px] uppercase tracking-wide">Member ID</p>
            <p className="font-mono font-semibold tracking-wider text-sm">{plan.memberId}</p>
          </div>
          <p className="text-xs font-medium">{patientFullName}</p>
        </div>
      </div>
    </div>
  );
}
