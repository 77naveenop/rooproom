import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch, formatINR } from '../../lib/api';

export function AdminOrdersPage() {
  const [channel, setChannel] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [q, setQ] = useState('');
  const [shipOrderId, setShipOrderId] = useState<string | null>(null);
  const [courierName, setCourierName] = useState('Delhivery');
  const [trackingNumber, setTrackingNumber] = useState('');

  const { data, refetch } = useQuery<{ orders: any[] }>({
    queryKey: ['admin-orders', channel, status, q],
    queryFn: () => {
      const qs = new URLSearchParams({ channel, status, ...(q ? { q } : {}) });
      return apiFetch(`/admin/orders?${qs.toString()}`);
    },
  });

  const handleStatusChange = async (id: string, nextStatus: string) => {
    await apiFetch(`/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
    refetch();
  };

  const handleCreateShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipOrderId) return;
    await apiFetch(`/admin/orders/${shipOrderId}/shipment`, {
      method: 'POST',
      body: JSON.stringify({ courierName, trackingNumber, status: 'PICKED_UP' }),
    });
    setShipOrderId(null);
    setTrackingNumber('');
    refetch();
  };

  const handleDownloadInvoice = (order: any) => {
    const html = `
      <html><head><title>Invoice ${order.orderNumber}</title></head>
      <body style="font-family: sans-serif; padding: 32px;">
        <h1>ROOPROOM Tax Invoice</h1>
        <p><strong>Order:</strong> ${order.orderNumber} | <strong>Channel:</strong> ${order.salesChannel?.name}</p>
        <p><strong>Customer:</strong> ${order.customerName} (${order.customerEmail})</p>
        <hr/>
        <ul>${order.items.map((i: any) => `<li>${i.title} × ${i.quantity} — ₹${Number(i.lineTotal)}</li>`).join('')}</ul>
        <p><strong>Total:</strong> ₹${Number(order.totalAmount)}</p>
      </body></html>
    `;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${order.orderNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-medium">Omnichannel Orders</h1>
        <div className="flex flex-wrap gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order ID / customer" className="input-boutique w-52 py-1.5 text-xs" />
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="input-boutique w-auto py-1.5 text-xs">
            <option value="ALL">All Channels</option>
            <option value="website">Website</option>
            <option value="amazon">Amazon</option>
            <option value="flipkart">Flipkart</option>
            <option value="meesho">Meesho</option>
            <option value="blinkit">Blinkit</option>
            <option value="zepto">Zepto</option>
            <option value="affiliate">Affiliate</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-boutique w-auto py-1.5 text-xs">
            <option value="ALL">All Statuses</option>
            {['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED', 'REFUNDED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {shipOrderId ? (
        <form onSubmit={handleCreateShipment} className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold bg-white p-4">
          <span className="text-xs font-semibold">Dispatch Shipment:</span>
          <input required placeholder="Courier (e.g. Delhivery)" value={courierName} onChange={(e) => setCourierName(e.target.value)} className="input-boutique w-44 py-1.5 text-xs" />
          <input required placeholder="Tracking Number" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className="input-boutique w-48 py-1.5 text-xs" />
          <button type="submit" className="btn-primary py-1.5 px-4 text-xs">Save Shipment</button>
          <button type="button" onClick={() => setShipOrderId(null)} className="btn-secondary py-1.5 px-4 text-xs">Cancel</button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-espresso/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-espresso/10 bg-sand/40 text-xs uppercase text-espresso/65">
            <tr>
              <th className="p-3.5">Order</th>
              <th className="p-3.5">Channel</th>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Total</th>
              <th className="p-3.5">Payment</th>
              <th className="p-3.5">Fulfilment</th>
              <th className="p-3.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(data?.orders || []).length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-espresso/60">No orders match your filters.</td></tr>
            ) : (
              data?.orders.map((o) => (
                <tr key={o.id} className="border-b border-espresso/5">
                  <td className="p-3.5">
                    <p className="font-semibold">{o.orderNumber}</p>
                    {o.externalOrderId ? <p className="text-[11px] text-espresso/60">Ext: {o.externalOrderId}</p> : null}
                  </td>
                  <td className="p-3.5 text-xs">{o.salesChannel?.name}</td>
                  <td className="p-3.5 text-xs">{o.customerName}</td>
                  <td className="p-3.5 font-semibold">{formatINR(o.totalAmount)}</td>
                  <td className="p-3.5 text-xs">{o.paymentStatus}</td>
                  <td className="p-3.5">
                    <select
                      value={o.status}
                      onChange={(e) => handleStatusChange(o.id, e.target.value)}
                      className="rounded-lg border border-espresso/20 bg-ivory px-2 py-1 text-xs"
                    >
                      {['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED', 'REFUNDED'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td className="p-3.5 space-x-2 text-xs">
                    <button onClick={() => setShipOrderId(o.id)} className="text-terracotta underline">Ship</button>
                    <button onClick={() => handleDownloadInvoice(o)} className="text-espresso/75 underline">Invoice</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminPaymentsPage() {
  const { data, refetch } = useQuery<{ payments: any[] }>({
    queryKey: ['admin-payments'],
    queryFn: () => apiFetch('/admin/payments'),
  });
  const { data: gwConfig } = useQuery<{
    paymentMode: 'sandbox' | 'live';
    razorpayConfigured: boolean;
    webhookConfigured: boolean;
  }>({
    queryKey: ['admin-gateway-config'],
    queryFn: () => apiFetch('/payments/config'),
  });

  const handleReconcile = async (id: string) => {
    const note = window.prompt('Enter reconciliation or discrepancy investigation note:');
    if (!note) return;
    await apiFetch(`/admin/payments/${id}/reconcile`, { method: 'POST', body: JSON.stringify({ note }) });
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-medium">Payments & Bank Settlement</h1>
        <p className="text-xs text-espresso/65">Payments transition to PAID solely via signed gateway verification.</p>
      </div>

      <div className="rounded-2xl border border-gold/50 bg-sand/40 p-5 text-xs leading-relaxed text-espresso/85">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-espresso">
            Gateway Status:{' '}
            <span className={gwConfig?.paymentMode === 'live' ? 'text-emerald-800' : 'text-terracotta'}>
              {gwConfig?.paymentMode === 'live' ? 'LIVE RAZORPAY' : 'SANDBOX TEST MODE (No real money charged)'}
            </span>
          </p>
          <span className="rounded-full bg-white px-3 py-1 font-mono text-[11px]">
            Razorpay Keys: {gwConfig?.razorpayConfigured ? 'Configured' : 'Not Set'}
          </span>
        </div>
        <p className="mt-2">
          <strong>Where to add your Bank Account:</strong> For Indian regulatory & PCI-DSS compliance, your business settlement bank account (Account Number, IFSC, PAN/GST) is added inside your{' '}
          <strong>Razorpay Merchant Dashboard → Account &amp; Settings → Bank Account Details</strong> — never inside website code. Razorpay collects customer UPI / Card / NetBanking funds and settles them directly into your linked bank account.
        </p>
        <p className="mt-2">
          <strong>To go Live:</strong> Add <code className="font-mono">RAZORPAY_KEY_ID</code>, <code className="font-mono">RAZORPAY_KEY_SECRET</code>, <code className="font-mono">RAZORPAY_WEBHOOK_SECRET</code>, and set <code className="font-mono">PAYMENT_MODE=live</code> in Vercel Environment Variables → Redeploy, and register webhook{' '}
          <code className="font-mono">https://www.rooproom.com/api/v1/payments/webhook</code> (<code className="font-mono">payment.captured</code>) in Razorpay.
        </p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-espresso/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-espresso/10 bg-sand/40 text-xs uppercase text-espresso/65">
            <tr>
              <th className="p-3.5">Gateway Order</th>
              <th className="p-3.5">Reference</th>
              <th className="p-3.5">Method / Gateway</th>
              <th className="p-3.5">Amount</th>
              <th className="p-3.5">Webhook Verified</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {(data?.payments || []).length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-espresso/60">No payment transactions recorded yet.</td></tr>
            ) : (
              data?.payments.map((p) => (
                <tr key={p.id} className="border-b border-espresso/5">
                  <td className="p-3.5 font-mono text-xs">{p.gatewayOrderId}</td>
                  <td className="p-3.5 text-xs">{p.order?.orderNumber || p.customRequest?.requestNumber || '-'}</td>
                  <td className="p-3.5 text-xs">{p.method?.toUpperCase()} ({p.gateway})</td>
                  <td className="p-3.5 font-semibold">{formatINR(p.amount)}</td>
                  <td className="p-3.5 text-xs">{p.isWebhookVerified ? 'Yes (HMAC Verified)' : 'No'}</td>
                  <td className="p-3.5 text-xs font-medium text-terracotta">{p.status}</td>
                  <td className="p-3.5 text-xs">
                    <button onClick={() => handleReconcile(p.id)} className="text-terracotta underline">Add Recon Note</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminCustomersPage() {
  const { data } = useQuery<{ customers: any[] }>({
    queryKey: ['admin-customers'],
    queryFn: () => apiFetch('/admin/customers'),
  });
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Customers</h1>
      <div className="overflow-x-auto rounded-2xl border border-espresso/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-espresso/10 bg-sand/40 text-xs uppercase text-espresso/65">
            <tr>
              <th className="p-3.5">Name</th>
              <th className="p-3.5">Email / Mobile</th>
              <th className="p-3.5">Orders</th>
              <th className="p-3.5">Custom Requests</th>
              <th className="p-3.5">Lifetime Spend</th>
            </tr>
          </thead>
          <tbody>
            {data?.customers.map((c) => (
              <tr key={c.id} className="border-b border-espresso/5">
                <td className="p-3.5 font-medium">{c.name}</td>
                <td className="p-3.5 text-xs">{c.email} {c.phone ? `• ${c.phone}` : ''}</td>
                <td className="p-3.5">{c.orderCount}</td>
                <td className="p-3.5">{c._count?.customRequests || 0}</td>
                <td className="p-3.5 font-semibold">{formatINR(c.lifetimeSpend)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminCustomRequestsPage() {
  const { data, refetch } = useQuery<{ requests: any[] }>({
    queryKey: ['admin-custom-requests'],
    queryFn: () => apiFetch('/admin/custom-requests'),
  });
  const [quoteTarget, setQuoteTarget] = useState<string | null>(null);
  const [amount, setAmount] = useState('1499');
  const [eta, setEta] = useState('');
  const [notes, setNotes] = useState('Includes custom dyed raw silk & pearl detailing');

  const sendQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteTarget) return;
    await apiFetch(`/admin/custom-requests/${quoteTarget}/quote`, {
      method: 'POST',
      body: JSON.stringify({
        quotedAmount: Number(amount),
        notes,
        ...(eta ? { estimatedDeliveryDate: eta } : {}),
      }),
    });
    setQuoteTarget(null);
    refetch();
  };

  const updateStatus = async (id: string, status: string) => {
    await apiFetch(`/admin/custom-requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Customisation Requests & Quotations</h1>

      {quoteTarget ? (
        <form onSubmit={sendQuote} className="grid gap-3 rounded-2xl border border-gold bg-white p-5 sm:grid-cols-3">
          <input required type="number" placeholder="Quoted Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} className="input-boutique" />
          <input type="date" value={eta} onChange={(e) => setEta(e.target.value)} className="input-boutique" />
          <input placeholder="Studio Note" value={notes} onChange={(e) => setNotes(e.target.value)} className="input-boutique" />
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" className="btn-primary py-2">Send Quotation to Customer</button>
            <button type="button" onClick={() => setQuoteTarget(null)} className="btn-secondary py-2">Cancel</button>
          </div>
        </form>
      ) : null}

      <div className="space-y-4">
        {(data?.requests || []).length === 0 ? (
          <div className="rounded-2xl border border-espresso/10 bg-white p-8 text-center text-sm text-espresso/60">
            No bespoke customisation requests submitted yet.
          </div>
        ) : (
          data?.requests.map((cr) => (
            <div key={cr.id} className="rounded-2xl border border-espresso/10 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{cr.requestNumber} — {cr.customerName} ({cr.mobile})</p>
                  <p className="text-xs text-espresso/70">{cr.productType} • {cr.preferredColour} • {cr.fabricPreference} • Qty: {cr.quantity}</p>
                  <p className="mt-1 text-xs text-espresso/65">{cr.designPreference}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={cr.status}
                    onChange={(e) => updateStatus(cr.id, e.target.value)}
                    className="rounded-lg border border-espresso/20 bg-ivory px-2.5 py-1 text-xs"
                  >
                    {['SUBMITTED', 'UNDER_REVIEW', 'QUOTATION_SENT', 'CUSTOMER_APPROVED', 'PAYMENT_PENDING', 'PAID', 'IN_PRODUCTION', 'DISPATCHED', 'COMPLETED', 'CANCELLED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <button onClick={() => setQuoteTarget(cr.id)} className="btn-primary py-1.5 px-3 text-xs">Send Quote</button>
                </div>
              </div>
              {cr.quotations?.length > 0 ? (
                <p className="mt-2 text-xs text-terracotta">
                  Latest Quote: {formatINR(cr.quotations[0].quotedAmount)} ({cr.quotations[0].status})
                </p>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminReviewsPage() {
  const { data, refetch } = useQuery<{ reviews: any[] }>({
    queryKey: ['admin-reviews'],
    queryFn: () => apiFetch('/admin/reviews'),
  });

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Customer Reviews</h1>
      <div className="space-y-3">
        {(data?.reviews || []).length === 0 ? (
          <p className="rounded-2xl border border-espresso/10 bg-white p-8 text-center text-sm text-espresso/60">No reviews yet.</p>
        ) : (
          data?.reviews.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-2xl border border-espresso/10 bg-white p-4 text-sm">
              <div>
                <p className="font-semibold">{r.product?.name} — {r.rating}/5 ★ by {r.user?.name}</p>
                <p className="text-xs text-espresso/75">{r.comment}</p>
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  onClick={async () => {
                    await apiFetch(`/admin/reviews/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'APPROVED' }) });
                    refetch();
                  }}
                  className="rounded-full bg-sand px-3 py-1"
                >
                  Approve
                </button>
                <button
                  onClick={async () => {
                    await apiFetch(`/admin/reviews/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED' }) });
                    refetch();
                  }}
                  className="rounded-full border border-espresso/20 px-3 py-1"
                >
                  Hide
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminReportsPage() {
  const { data } = useQuery<any>({
    queryKey: ['admin-reports'],
    queryFn: () => apiFetch('/admin/reports/summary'),
  });

  const handleDownloadCsv = async () => {
    const csv = await apiFetch<string>('/admin/reports/export.csv');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rooproom-profitability-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium">Reports & Channel Profitability</h1>
          <p className="text-xs text-espresso/65">Separates estimated net contribution from actual settled marketplace amounts.</p>
        </div>
        <button onClick={handleDownloadCsv} className="btn-primary py-2">Export CSV Report</button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Gross Sales', formatINR(s.grossSales || 0)],
          ['Net Revenue', formatINR(s.netRevenue || 0)],
          ['Average Order Value', formatINR(s.averageOrderValue || 0)],
          ['COGS', formatINR(s.cogs || 0)],
          ['Fees & Packaging', formatINR((s.marketplaceAndGatewayFees || 0) + (s.packaging || 0))],
          ['Affiliate Commission Expense', formatINR(s.affiliateCommissionExpenses || 0)],
          ['Estimated Net Contribution', formatINR(s.estimatedNetContribution || 0)],
          ['Inventory Cost Valuation', formatINR(s.inventoryValuation || 0)],
        ].map(([k, v]) => (
          <div key={String(k)} className="rounded-2xl border border-espresso/10 bg-white p-4">
            <p className="text-xs uppercase text-espresso/60">{k}</p>
            <p className="mt-1 text-xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-espresso/10 bg-white p-5">
        <h2 className="font-serif text-2xl font-medium">Channel Profitability Breakdown</h2>
        <table className="mt-4 w-full text-left text-sm">
          <thead className="border-b border-espresso/10 text-xs uppercase text-espresso/60">
            <tr>
              <th className="py-2">Channel</th>
              <th className="py-2">Orders</th>
              <th className="py-2">Gross Revenue</th>
              <th className="py-2">COGS + Fees</th>
              <th className="py-2">Est. Net Contribution</th>
              <th className="py-2">Actual Settled</th>
            </tr>
          </thead>
          <tbody>
            {(data?.channelProfitability || []).map((c: any) => (
              <tr key={c.channelCode} className="border-b border-espresso/5">
                <td className="py-2.5 font-medium">{c.channelName}</td>
                <td className="py-2.5">{c.orders}</td>
                <td className="py-2.5">{formatINR(c.grossRevenue)}</td>
                <td className="py-2.5">{formatINR(c.cogs + c.feesAndPackaging)}</td>
                <td className="py-2.5 font-semibold text-terracotta">{formatINR(c.estimatedNetContribution)}</td>
                <td className="py-2.5">{formatINR(c.actualSettledAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
