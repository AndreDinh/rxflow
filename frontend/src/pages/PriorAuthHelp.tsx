export default function PriorAuthHelp() {
  return (
    <div className="max-w-xl">
      <p className="font-mono text-xs uppercase tracking-widest text-amber mb-3">Help center</p>
      <h1 className="font-display text-3xl font-semibold mb-6">What does "prior authorization" mean?</h1>

      <div className="space-y-4 text-ink/80 leading-relaxed">
        <p>
          Prior authorization (often shortened to "PA") means your insurance company wants
          your doctor to confirm that a specific medication is medically necessary before
          they'll agree to cover it.
        </p>
        <p>
          It isn't a sign that anything is wrong with your prescription. It's a routine step
          some insurance plans require for certain medications — often ones that are newer,
          more expensive, or that have a lower-cost alternative the plan wants ruled out first.
        </p>
        <p className="font-medium text-ink">Here's what happens next:</p>
        <ol className="list-decimal list-inside space-y-2">
          <li>Your pharmacy contacts your doctor's office with the details your insurance needs.</li>
          <li>Your doctor's office submits that information to your insurance company.</li>
          <li>Your insurance reviews it — this typically takes 1-3 business days.</li>
          <li>Once approved, your pharmacy resumes filling your order automatically.</li>
        </ol>
        <p>
          You don't need to do anything unless your pharmacy asks you to follow up with your
          doctor directly. If it's been more than a few business days, it's reasonable to call
          your doctor's office to check on the status.
        </p>
      </div>
    </div>
  );
}
