import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../api/client';
import { CopayCard } from '../components/CopayCard';

interface ProfileInfo {
  fullName: string;
  email: string;
  phone: string;
  costcoMemberId: string;
}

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
  pharmacy_insurance: 'Pharmacy insurance',
  manufacturer_coupon: 'Manufacturer coupon',
  other_coupon: 'Other coupon',
};

export default function Profile() {
  const { token } = useAuth();
  const [profile, setProfile] = useState<ProfileInfo | null>(null);
  const [plans, setPlans] = useState<InsurancePlan[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<{ profile: ProfileInfo }>('/profile', { token }),
      apiRequest<{ insurancePlans: InsurancePlan[] }>('/insurance', { token }),
    ])
      .then(([profileRes, insuranceRes]) => {
        setProfile(profileRes.profile);
        setPlans(insuranceRes.insurancePlans);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load your profile.'));
  }, [token]);

  const primaryPlan = plans.find((p) => p.isPrimary) || plans[0];

  return (
    <div className="space-y-10 max-w-2xl">
      <div>
        <h1 className="font-body text-3xl font-extrabold text-ink">Profile</h1>
        <p className="text-sm text-ink/60 mt-1">Your account details, insurance, and copay card.</p>
      </div>

      {error && <p className="text-sm text-clay">{error}</p>}

      {profile && (
        <section>
          <h2 className="font-display text-xl font-medium mb-4">Account</h2>
          <dl className="border border-sage-400 bg-white rounded-sm p-5 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-ink/50 uppercase tracking-wide font-mono">Name</dt>
              <dd className="font-medium text-ink mt-0.5">{profile.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/50 uppercase tracking-wide font-mono">Email</dt>
              <dd className="font-medium text-ink mt-0.5">{profile.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/50 uppercase tracking-wide font-mono">Phone</dt>
              <dd className="font-medium text-ink mt-0.5">{profile.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/50 uppercase tracking-wide font-mono">Costco Member ID</dt>
              <dd className="font-medium text-ink mt-0.5">{profile.costcoMemberId}</dd>
            </div>
          </dl>
        </section>
      )}

      {primaryPlan && profile && (
        <section>
          <h2 className="font-display text-xl font-medium mb-4">Copay card</h2>
          <CopayCard plan={primaryPlan} patientFullName={profile.fullName} />
          <p className="text-xs text-ink/50 mt-3">
            Show this at the pharmacy counter, or use these details when asked for your insurance
            information over the phone.
          </p>
        </section>
      )}

      <section>
        <h2 className="font-display text-xl font-medium mb-4">Insurance &amp; coupons</h2>
        {plans.length === 0 && !error ? (
          <p className="text-sm text-ink/60 border border-dashed border-sage-400 rounded-sm p-6">
            No insurance or coupons on file yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {plans.map((plan) => (
              <li
                key={plan.id}
                className="border border-sage-400 bg-white rounded-sm p-3 flex items-center justify-between text-sm"
              >
                <div>
                  <span className="font-medium">{PLAN_LABEL[plan.planType]}</span>
                  <span className="text-ink/50 font-mono text-xs ml-2">
                    BIN {plan.bin}
                    {plan.pcn ? ` · PCN ${plan.pcn}` : ''}
                    {plan.grp ? ` · GRP ${plan.grp}` : ''}
                  </span>
                </div>
                {plan.isPrimary && (
                  <span className="text-xs font-mono uppercase tracking-wide bg-amber-100 text-pine px-2 py-1 rounded-sm">
                    Primary
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
