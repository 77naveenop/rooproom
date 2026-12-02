import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch, formatINR } from '../../lib/api';

export function AdminAffiliatesPage() {
  const { data, refetch } = useQuery<{ affiliates: any[]; commissions: any[]; payouts: any[] }>({
    queryKey: ['admin-affiliates'],
    queryFn: () => apiFetch('/admin/affiliates'),
  });

  const handleStatus = async (id: string, status: string) => {
    await apiFetch(`/admin/affiliates/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    refetch();
  };

  const handleApproveCommission = async (id: string) => {
    await apiFetch(`/admin/affiliates/commissions/${id}/approve`, { method: 'POST' });
    refetch();
  };

  const handlePayout = async (affiliateId: string) => {
    const ref = window.prompt('Enter UTR / Payout Reference Number:');
    if (!ref) return;
    await apiFetch(`/admin/affiliates/${affiliateId}/payout`, {
      method: 'POST',
      body: JSON.stringify({ method: 'UPI', referenceNumber: ref }),
    });
    refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Affiliates & Creators</h1>

      <div className="overflow-x-auto rounded-2xl border border-espresso/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-espresso/10 bg-sand/40 text-xs uppercase text-espresso/65">
            <tr>
              <th className="p-3.5">Creator</th>
              <th className="p-3.5">Code</th>
              <th className="p-3.5">Clicks / Orders</th>
              <th className="p-3.5">Rate</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data?.affiliates.map((a) => (
              <tr key={a.id} className="border-b border-espresso/5">
                <td className="p-3.5">
                  <p className="font-medium">{a.displayName} ({a.handle})</p>
                  <p className="text-xs text-espresso/60">{a.platform} • {a.email}</p>
                </td>
                <td className="p-3.5 font-mono text-xs font-semibold">{a.referralCode}</td>
                <td className="p-3.5 text-xs">{a._count.clicks} clicks / {a._count.conversions} orders</td>
                <td className="p-3.5">{Number(a.commissionRate)}%</td>
                <td className="p-3.5 text-xs font-medium text-terracotta">{a.status}</td>
                <td className="p-3.5 space-x-2 text-xs">
                  {a.status !== 'APPROVED' ? (
                    <button onClick={() => handleStatus(a.id, 'APPROVED')} className="text-terracotta underline">Approve</button>
                  ) : null}
                  <button onClick={() => handlePayout(a.id)} className="text-espresso underline">Mark Payout Paid</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-espresso/10 bg-white p-5">
        <h2 className="font-serif text-2xl font-medium">Commission Ledger</h2>
        {data?.commissions.length === 0 ? (
          <p className="mt-2 text-sm text-espresso/60">No affiliate commissions recorded yet.</p>
        ) : (
          <div className="mt-3 space-y-2 text-sm">
            {data?.commissions.map((c) => (
              <div key={c.id} className="flex items-center justify-between border-b border-espresso/5 pb-2">
                <span>
                  {c.affiliate.displayName} • Order {c.order.orderNumber} ({formatINR(c.commissionAmount)}) — <strong>{c.status}</strong>
                </span>
                {c.status === 'PENDING' || c.status === 'ELIGIBLE' ? (
                  <button onClick={() => handleApproveCommission(c.id)} className="rounded-full bg-sand px-3 py-1 text-xs">
                    Approve Commission
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminMarketingPage() {
  const { data, refetch } = useQuery<{ coupons: any[]; subscribers: any[] }>({
    queryKey: ['admin-marketing'],
    queryFn: () => apiFetch('/admin/marketing'),
  });
  const [code, setCode] = useState('');
  const [value, setValue] = useState('10');

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code,
        discountType: 'PERCENT',
        discountValue: Number(value),
        description: `${value}% promotional discount`,
      }),
    });
    setCode('');
    refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Marketing, Coupons & Feeds</h1>
      <form onSubmit={createCoupon} className="flex flex-wrap gap-3 rounded-2xl border border-espresso/10 bg-white p-5">
        <input required placeholder="Coupon Code (e.g. FESTIVE15)" value={code} onChange={(e) => setCode(e.target.value)} className="input-boutique w-56" />
        <input required type="number" placeholder="Percent Off" value={value} onChange={(e) => setValue(e.target.value)} className="input-boutique w-32" />
        <button type="submit" className="btn-primary py-2">Create Coupon</button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-espresso/10 bg-white p-5">
          <h2 className="font-serif text-2xl font-medium">Active Coupons</h2>
          <div className="mt-3 space-y-2 text-sm">
            {data?.coupons.map((c) => (
              <div key={c.id} className="flex justify-between border-b border-espresso/5 pb-2">
                <span><strong>{c.code}</strong> ({Number(c.discountValue)}{c.discountType === 'PERCENT' ? '%' : '₹'}) — Used {c.usedCount}</span>
                <span className="text-xs text-terracotta">{c.isActive ? 'Active' : 'Paused'}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-espresso/10 bg-white p-5">
          <h2 className="font-serif text-2xl font-medium">Newsletter Subscribers ({data?.subscribers.length || 0})</h2>
          <div className="mt-3 space-y-1.5 text-xs">
            {data?.subscribers.map((s) => <p key={s.id}>{s.email} • {s.source}</p>)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminChannelsPage() {
  const { data, refetch } = useQuery<{ channels: any[]; mappings: any[]; syncLogs: any[] }>({
    queryKey: ['admin-channels'],
    queryFn: () => apiFetch('/admin/channels'),
  });
  const [selectedCode, setSelectedCode] = useState('amazon');
  const [csvImport, setCsvImport] = useState(
    'external_order_id,customer_name,sku,quantity,unit_price,marketplace_fee,payment_status\nAMZ-1001,Priya Menon,RR-SCR-001-IVR,2,229,45,PAID'
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleExportCsv = async (code: string) => {
    const csv = await apiFetch<string>(`/admin/channels/${code}/export-products.csv`);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rooproom-${code}-catalogue.csv`;
    a.click();
    URL.revokeObjectURL(url);
    refetch();
  };

  const handleSyncCheck = async (code: string) => {
    const res = await apiFetch<any>(`/admin/channels/${code}/sync`, { method: 'POST' });
    setFeedback(`${res.channel.name}: ${res.authResult.mode} — ${res.authResult.message}`);
    refetch();
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<any>(`/admin/channels/${selectedCode}/import-orders.csv`, {
      method: 'POST',
      body: JSON.stringify({ csvText: csvImport }),
    });
    setFeedback(`Imported ${res.imported} orders, skipped ${res.skippedDuplicates} duplicates, ${res.errors.length} errors.`);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-medium">Omnichannel Sales Channels</h1>
        <p className="text-xs text-espresso/65">Modular marketplace adapters, SKU mappings, CSV export/import & sync audit logs.</p>
      </div>

      {feedback ? <div className="rounded-xl border border-gold bg-sand/60 p-3 text-xs text-espresso">{feedback}</div> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data?.channels.map((ch) => (
          <div key={ch.id} className="rounded-2xl border border-espresso/10 bg-white p-5">
            <div className="flex items-start justify-between">
              <h3 className="font-serif text-xl font-medium">{ch.name}</h3>
              <span className="rounded-full bg-sand px-2.5 py-0.5 text-[10px] font-semibold">{ch.status}</span>
            </div>
            <p className="mt-1 text-xs text-espresso/65">{ch.integrationMethod}</p>
            <p className="mt-2 text-xs">Mappings: {ch._count.productMappings} • Orders: {ch._count.orders}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <button onClick={() => handleSyncCheck(ch.code)} className="rounded-full border border-espresso/20 px-3 py-1 hover:bg-sand">
                Check Sync
              </button>
              <button onClick={() => handleExportCsv(ch.code)} className="rounded-full bg-espresso px-3 py-1 text-ivory">
                Export CSV
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleImportCsv} className="space-y-3 rounded-2xl border border-espresso/10 bg-white p-5">
          <h2 className="font-serif text-2xl font-medium">Import External Orders (CSV)</h2>
          <select value={selectedCode} onChange={(e) => setSelectedCode(e.target.value)} className="input-boutique">
            {data?.channels.filter((c) => c.code !== 'website').map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
          <textarea rows={5} value={csvImport} onChange={(e) => setCsvImport(e.target.value)} className="input-boutique font-mono text-xs" />
          <button type="submit" className="btn-primary py-2">Import Orders & Sync Central Stock</button>
        </form>

        <div className="rounded-2xl border border-espresso/10 bg-white p-5">
          <h2 className="font-serif text-2xl font-medium">Recent Channel Sync Logs</h2>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
            {data?.syncLogs.map((log) => (
              <div key={log.id} className="border-b border-espresso/5 pb-2">
                <p className="font-medium">{log.salesChannel.name} • {log.syncType} ({log.status})</p>
                <p className="text-espresso/65">{log.errorSummary || `${log.itemsProcessed} processed`}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminNotificationsPage() {
  const { data, refetch } = useQuery<{ notifications: any[] }>({
    queryKey: ['admin-notifications'],
    queryFn: () => apiFetch('/admin/notifications'),
  });
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-3xl font-medium">Notifications</h1>
      {(data?.notifications || []).length === 0 ? (
        <p className="rounded-2xl border border-espresso/10 bg-white p-8 text-center text-sm text-espresso/60">No notifications yet.</p>
      ) : (
        data?.notifications.map((n) => (
          <div key={n.id} className="flex items-center justify-between rounded-2xl border border-espresso/10 bg-white p-4 text-sm">
            <div>
              <p className="font-semibold">{n.title}</p>
              <p className="text-xs text-espresso/70">{n.message}</p>
            </div>
            {!n.isRead ? (
              <button
                onClick={async () => {
                  await apiFetch(`/admin/notifications/${n.id}/read`, { method: 'PATCH' });
                  refetch();
                }}
                className="text-xs text-terracotta underline"
              >
                Mark Read
              </button>
            ) : (
              <span className="text-xs text-espresso/45">Read</span>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const { data, refetch } = useQuery<{ settings: any[] }>({
    queryKey: ['admin-settings'],
    queryFn: () => apiFetch('/admin/settings'),
  });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const saveSettings = async () => {
    const updates = Object.entries(edits).map(([key, val]) => ({
      key,
      valueJson: val === 'true' ? true : val === 'false' ? false : !Number.isNaN(Number(val)) && val !== '' ? Number(val) : val,
    }));
    await apiFetch('/admin/settings', { method: 'PATCH', body: JSON.stringify({ updates }) });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl font-medium">Store & Attribution Settings</h1>
        <button onClick={saveSettings} className="btn-primary py-2">Save Changes</button>
      </div>
      {saved ? <p className="text-sm text-terracotta">Settings updated.</p> : null}
      <div className="space-y-3 rounded-2xl border border-espresso/10 bg-white p-6">
        {data?.settings.map((s) => (
          <div key={s.key} className="grid items-center gap-3 border-b border-espresso/5 pb-3 sm:grid-cols-2">
            <span className="font-mono text-xs font-medium">{s.key}</span>
            <input
              defaultValue={String(s.valueJson)}
              onChange={(e) => setEdits({ ...edits, [s.key]: e.target.value })}
              className="input-boutique py-1.5 text-sm"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminStaffPage() {
  const { data } = useQuery<{ staff: any[]; roles: any[]; auditLogs: any[] }>({
    queryKey: ['admin-staff'],
    queryFn: () => apiFetch('/admin/staff'),
  });
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Staff Roles & Audit Trail</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-espresso/10 bg-white p-5">
          <h2 className="font-serif text-2xl font-medium">Authorised Staff</h2>
          <div className="mt-3 space-y-2 text-sm">
            {data?.staff.map((u) => (
              <div key={u.id} className="flex justify-between border-b border-espresso/5 pb-2">
                <span>{u.name} ({u.email})</span>
                <span className="text-xs font-medium text-terracotta">
                  {u.userRoles.map((ur: any) => ur.role.name).join(', ')}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-espresso/10 bg-white p-5">
          <h2 className="font-serif text-2xl font-medium">Recent Audit Logs</h2>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
            {data?.auditLogs.map((l) => (
              <div key={l.id} className="border-b border-espresso/5 pb-1.5">
                <p className="font-semibold">{l.action} ({l.entityType})</p>
                <p className="text-espresso/60">{l.actor?.name || 'System'} • {new Date(l.createdAt).toLocaleString('en-IN')}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
