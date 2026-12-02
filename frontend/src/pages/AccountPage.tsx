import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatINR } from '../lib/api';

export function AccountPage() {
  const { user, logout, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') || 'orders');
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipientName: '',
    phone: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [quoteActionMsg, setQuoteActionMsg] = useState<string | null>(null);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  const { data: ordersData, refetch: refetchOrders } = useQuery<{ orders: any[] }>({
    queryKey: ['account-orders'],
    queryFn: () => apiFetch('/account/orders'),
    enabled: Boolean(user),
  });

  const { data: wishlistData, refetch: refetchWishlist } = useQuery<{ items: any[] }>({
    queryKey: ['account-wishlist'],
    queryFn: () => apiFetch('/account/wishlist'),
    enabled: Boolean(user),
  });

  const { data: addressesData, refetch: refetchAddresses } = useQuery<{ addresses: any[] }>({
    queryKey: ['account-addresses'],
    queryFn: () => apiFetch('/account/addresses'),
    enabled: Boolean(user),
  });

  const { data: customData, refetch: refetchCustom } = useQuery<{ requests: any[] }>({
    queryKey: ['account-custom-requests'],
    queryFn: () => apiFetch('/customisations/requests/mine'),
    enabled: Boolean(user),
  });

  const { data: couponsData } = useQuery<{ coupons: any[] }>({
    queryKey: ['account-coupons'],
    queryFn: () => apiFetch('/account/coupons'),
    enabled: Boolean(user),
  });

  if (loading) return <div className="py-16 text-center">Loading account...</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-serif text-4xl">My ROOPROOM Account</h1>
        <p className="mt-2 text-sm text-espresso/70">Sign in to view your orders, wishlist, saved addresses, and customisation quotes.</p>
        <Link to="/login" className="btn-primary mt-6">Sign In</Link>
      </div>
    );
  }

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/account/addresses', { method: 'POST', body: JSON.stringify(addrForm) });
    setAddrForm({ label: 'Home', recipientName: '', phone: '', line1: '', city: '', state: '', postalCode: '' });
    refetchAddresses();
  };

  const handleApproveAndPayQuote = async (crId: string) => {
    setQuoteActionMsg(null);
    await apiFetch(`/customisations/requests/${crId}/approve`, { method: 'POST' });
    const intent = await apiFetch<{ paymentMode: string; gatewayOrderId: string }>('/payments/create-intent', {
      method: 'POST',
      body: JSON.stringify({ customRequestId: crId, method: 'upi' }),
    });
    if (intent.paymentMode === 'sandbox') {
      await apiFetch('/payments/sandbox-confirm', {
        method: 'POST',
        body: JSON.stringify({ gatewayOrderId: intent.gatewayOrderId, method: 'upi' }),
      });
    }
    setQuoteActionMsg('Quotation approved and payment verified! Moved to production queue.');
    refetchCustom();
  };

  const handleReturn = async (orderNumber: string) => {
    const reason = window.prompt('Please tell us why you wish to return this order:');
    if (!reason || reason.trim().length < 5) return;
    await apiFetch(`/orders/${orderNumber}/return`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    refetchOrders();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-espresso/10 pb-6">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-terracotta">Member Account</p>
          <h1 className="font-serif text-4xl font-medium">Hello, {user.name}</h1>
          <p className="text-xs text-espresso/65">{user.email} {user.phone ? `• ${user.phone}` : ''}</p>
        </div>
        <div className="flex gap-3">
          {user.isAdmin ? <Link to="/admin" className="btn-secondary py-2">Admin Dashboard</Link> : null}
          <button
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="btn-secondary py-2"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          ['orders', 'Orders & Tracking'],
          ['custom', 'Customisation Requests'],
          ['wishlist', 'Wishlist'],
          ['addresses', 'Saved Addresses'],
          ['coupons', 'Available Coupons'],
          ['security', 'Security / Password'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-2 text-xs font-medium ${
              tab === id ? 'bg-espresso text-ivory' : 'border border-espresso/15 bg-white hover:bg-sand'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === 'orders' ? (
          <div className="space-y-4">
            {(ordersData?.orders || []).length === 0 ? (
              <p className="rounded-2xl border border-espresso/10 bg-white p-8 text-center text-sm text-espresso/65">
                You haven't placed an order yet.
              </p>
            ) : (
              ordersData?.orders.map((o) => (
                <div key={o.id} className="rounded-2xl border border-espresso/10 bg-white/85 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-espresso/10 pb-3">
                    <div>
                      <p className="font-semibold">{o.orderNumber}</p>
                      <p className="text-xs text-espresso/60">{new Date(o.placedAt).toLocaleDateString('en-IN')}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full bg-sand px-3 py-1 text-xs font-medium">{o.status}</span>
                      <span className="font-semibold">{formatINR(o.totalAmount)}</span>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1 text-sm">
                    {o.items?.map((i: any) => (
                      <p key={i.id}>{i.title} × {i.quantity} — {formatINR(i.lineTotal)}</p>
                    ))}
                  </div>
                  {o.shipments?.length > 0 ? (
                    <p className="mt-2 text-xs text-terracotta">
                      Courier: {o.shipments[0].courierName} • Tracking: {o.shipments[0].trackingNumber}
                    </p>
                  ) : null}
                  {o.status === 'DELIVERED' && o.returns?.length === 0 ? (
                    <button onClick={() => handleReturn(o.orderNumber)} className="mt-3 text-xs text-terracotta underline">
                      Request Return / Refund
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        ) : null}

        {tab === 'custom' ? (
          <div className="space-y-4">
            {quoteActionMsg ? <p className="rounded-xl bg-sand p-3 text-sm text-terracotta">{quoteActionMsg}</p> : null}
            {(customData?.requests || []).length === 0 ? (
              <div className="rounded-2xl border border-espresso/10 bg-white p-8 text-center text-sm">
                <p>No customisation requests yet.</p>
                <Link to="/customise?mode=request" className="btn-primary mt-4">Create Custom Request</Link>
              </div>
            ) : (
              customData?.requests.map((cr) => {
                const quote = cr.quotations?.[0];
                return (
                  <div key={cr.id} className="rounded-2xl border border-espresso/10 bg-white/85 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">{cr.requestNumber} — {cr.productType}</p>
                        <p className="text-xs text-espresso/65">{cr.preferredColour} • {cr.fabricPreference} • Qty: {cr.quantity}</p>
                      </div>
                      <span className="rounded-full bg-sand px-3 py-1 text-xs font-semibold text-terracotta">{cr.status}</span>
                    </div>
                    {quote ? (
                      <div className="mt-3 rounded-xl border border-gold/40 bg-ivory p-4 text-sm">
                        <div className="flex items-center justify-between">
                          <span>Studio Quotation: <strong>{formatINR(quote.quotedAmount)}</strong></span>
                          {cr.status === 'QUOTATION_SENT' ? (
                            <button onClick={() => handleApproveAndPayQuote(cr.id)} className="btn-primary py-1.5 px-4 text-xs">
                              Approve & Pay Quote
                            </button>
                          ) : null}
                        </div>
                        {quote.notes ? <p className="mt-1 text-xs text-espresso/75">{quote.notes}</p> : null}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        ) : null}

        {tab === 'wishlist' ? (
          <div className="grid gap-4 sm:grid-cols-3">
            {(wishlistData?.items || []).map((item) => (
              <div key={item.id} className="rounded-2xl border border-espresso/10 bg-white p-4">
                <img src={item.imageUrl || '/images/placeholder.svg'} alt={item.name} className="aspect-square w-full rounded-xl object-cover" />
                <Link to={`/products/${item.slug}`} className="mt-3 block font-serif text-xl hover:text-terracotta">{item.name}</Link>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-semibold">{formatINR(item.sellingPrice)}</span>
                  <button
                    onClick={async () => {
                      await apiFetch('/account/wishlist', { method: 'POST', body: JSON.stringify({ productId: item.productId, variantId: item.variantId }) });
                      refetchWishlist();
                    }}
                    className="text-xs text-terracotta underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'addresses' ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              {(addressesData?.addresses || []).map((a) => (
                <div key={a.id} className="rounded-2xl border border-espresso/10 bg-white p-4 text-sm">
                  <p className="font-semibold">{a.label} — {a.recipientName}</p>
                  <p className="mt-1 text-espresso/75">{a.line1}, {a.city}, {a.state} {a.postalCode}</p>
                  <p className="text-xs text-espresso/60">{a.phone}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddAddress} className="space-y-3 rounded-2xl border border-espresso/10 bg-white p-5">
              <h3 className="font-serif text-2xl">Add New Address</h3>
              <input required placeholder="Recipient Name" value={addrForm.recipientName} onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })} className="input-boutique" />
              <input required placeholder="Mobile" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="input-boutique" />
              <input required placeholder="Address Line 1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="input-boutique" />
              <div className="grid grid-cols-3 gap-2">
                <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="input-boutique" />
                <input required placeholder="State" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="input-boutique" />
                <input required placeholder="PIN" maxLength={6} value={addrForm.postalCode} onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })} className="input-boutique" />
              </div>
              <button type="submit" className="btn-primary w-full">Save Address</button>
            </form>
          </div>
        ) : null}

        {tab === 'coupons' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {(couponsData?.coupons || []).map((c) => (
              <div key={c.id} className="rounded-2xl border border-dashed border-gold bg-white p-5">
                <span className="font-mono text-lg font-bold text-terracotta">{c.code}</span>
                <p className="mt-1 text-sm text-espresso/80">{c.description}</p>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'security' ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPwMsg(null);
              try {
                const res = await apiFetch<{ message: string }>('/auth/change-password', {
                  method: 'POST',
                  body: JSON.stringify(pwForm),
                });
                setPwForm({ currentPassword: '', newPassword: '' });
                setPwMsg(res.message);
              } catch (err: any) {
                setPwMsg(err.message);
              }
            }}
            className="max-w-md space-y-4 rounded-2xl border border-espresso/10 bg-white p-6"
          >
            <h3 className="font-serif text-2xl">Change Account Password</h3>
            <div>
              <label className="text-xs font-medium">Current Password</label>
              <input
                required
                type="password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="input-boutique mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-medium">New Password (min 8 characters)</label>
              <input
                required
                minLength={8}
                type="password"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="input-boutique mt-1"
              />
            </div>
            {pwMsg ? <p className="text-xs text-terracotta">{pwMsg}</p> : null}
            <button type="submit" className="btn-primary w-full">
              Update Password
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
