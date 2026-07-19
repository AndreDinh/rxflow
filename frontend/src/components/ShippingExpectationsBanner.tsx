interface ShippingExpectations {
  processingDaysMin: number;
  processingDaysMax: number;
  shippingDaysMin: number;
  shippingDaysMax: number;
  totalDaysMin: number;
  totalDaysMax: number;
  summary: string;
}

export function ShippingExpectationsBanner({ expectations }: { expectations: ShippingExpectations }) {
  return (
    <div className="border border-sage-400 bg-white/70 rounded-sm p-4 flex gap-4 items-start">
      <div className="font-mono text-xs uppercase tracking-widest text-amber shrink-0 pt-0.5">
        {expectations.totalDaysMin}-{expectations.totalDaysMax} days
      </div>
      <p className="text-sm text-ink/70">{expectations.summary}</p>
    </div>
  );
}
