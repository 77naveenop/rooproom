import { useQuery } from '@tanstack/react-query';
import { Copy, Sparkles, Check } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatINR } from '../lib/api';

export function AffiliatePage() {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({
    displayName: user?.name || '',
    handle: '@',
    platform: 'Instagram',
    email: user?.email || '',
    phone: user?.phone || '',
    preferredCode: '',
    upiId: '',
  });
  const [submitted, setSubmitted] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data: dashData, refetch } = useQuery<{ affiliate: any; metrics: any; conversions: any[]; commissions: any[] }>({
    queryKey: ['affiliate-dashboard'],
    queryFn: () => apiFetch('/affiliates/dashboard'),
    enabled: Boolean(user),
  });

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const res = await apiFetch<{ affiliate: any }>('/affiliates/apply', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          preferredCode: form.preferredCode || undefined,
          upiId: form.upiId || undefined,
        }),
      });
      setSubmitted(res.affiliate);
      refetch();
    } catch (error: any) {
      setErr(error.message);
    }
  };

  const aff = dashData?.affiliate;
  const fullReferralUrl = aff ? `${window.location.origin}/?ref=${aff.referralCode}` : '';

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-sand/50 px-4 py-1 text-xs uppercase tracking-[0.2em] text-terracotta">
          <Sparkles className="h-3.5 w-3.5 text-gold" /> Creator Collective
        </span>
        <h1 className="mt-3 font-serif text-4xl font-medium sm:text-5xl">ROOPROOM Creator & Affiliate Program</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-espresso/75 sm:text-base">
          Share aesthetic styling reels, curated festive edits, and earn transparent commissions on verified orders.
        </p>
      </div>

      {user && aff ? (
        <div className="mt-10 space-y-8">
          <div className="rounded-3xl border border-espresso/10 bg-white/90 p-6 shadow-card sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-terracotta">Creator Dashboard</p>
                <h2 className="font-serif text-3xl font-medium">{aff.displayName} ({aff.handle})</h2>
                <p className="text-xs text-espresso/65">
                  Status: <strong className="text-terracotta">{aff.status}</strong> • Commission Rate: <strong>{aff.commissionRate}%</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-espresso/15 bg-ivory px-4 py-2.5 text-xs">
                <span className="font-mono font-semibold text-espresso">{fullReferralUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(fullReferralUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-espresso px-3 py-1 text-ivory"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-4">
              {[
                ['Referral Clicks', dashData.metrics.clicks],
                ['Attributed Orders', dashData.metrics.orders],
                ['Conversion Rate', `${dashData.metrics.conversionRate}%`],
                ['Eligible Sales', formatINR(dashData.metrics.eligibleSales)],
                ['Pending Commission', formatINR(dashData.metrics.pendingCommission)],
                ['Approved Commission', formatINR(dashData.metrics.approvedCommission)],
                ['Paid Commission', formatINR(dashData.metrics.paidCommission)],
                ['Referral Code', aff.referralCode],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-2xl border border-espresso/10 bg-sand/40 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-espresso/65">{label}</p>
                  <p className="mt-1 text-xl font-semibold text-espresso">{val}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-espresso/10 bg-white/85 p-6">
            <h3 className="font-serif text-2xl font-medium">Commission Ledger</h3>
            {dashData.commissions.length === 0 ? (
              <p className="mt-3 text-sm text-espresso/65">No conversions recorded yet. Share your link or code {aff.referralCode} to start earning.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-espresso/10 text-xs uppercase text-espresso/60">
                      <th className="py-2">Order Amount</th>
                      <th className="py-2">Rate</th>
                      <th className="py-2">Commission</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashData.commissions.map((c) => (
                      <tr key={c.id} className="border-b border-espresso/5">
                        <td className="py-2.5">{formatINR(c.orderAmount)}</td>
                        <td className="py-2.5">{Number(c.commissionRate)}%</td>
                        <td className="py-2.5 font-semibold">{formatINR(c.commissionAmount)}</td>
                        <td className="py-2.5 text-xs font-medium text-terracotta">{c.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mx-auto mt-10 max-w-2xl rounded-3xl border border-espresso/10 bg-white/90 p-8 shadow-card">
          {submitted ? (
            <div className="py-6 text-center">
              <h2 className="font-serif text-3xl font-medium">Application Received!</h2>
              <p className="mt-2 text-sm text-espresso/75">
                Your requested referral code <strong>{submitted.referralCode}</strong> is pending admin approval.
              </p>
              {!user ? (
                <Link to="/login" className="btn-primary mt-5">Sign in to check status</Link>
              ) : null}
            </div>
          ) : (
            <form onSubmit={handleApply} className="space-y-4">
              <h2 className="font-serif text-3xl font-medium">Apply to Become a Creator</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium">Display Name *</label>
                  <input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Social Handle *</label>
                  <input required value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Primary Platform</label>
                  <select value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} className="input-boutique mt-1">
                    <option>Instagram</option>
                    <option>YouTube</option>
                    <option>Pinterest</option>
                    <option>Blog</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Email *</label>
                  <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Preferred Referral Code</label>
                  <input placeholder="e.g. AANYA10" value={form.preferredCode} onChange={(e) => setForm({ ...form, preferredCode: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">UPI ID for Payouts</label>
                  <input placeholder="name@upi" value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} className="input-boutique mt-1" />
                </div>
              </div>
              {err ? <p className="text-xs text-red-700">{err}</p> : null}
              <button type="submit" className="btn-primary w-full">Submit Creator Application</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
