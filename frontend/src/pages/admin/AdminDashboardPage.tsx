import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatINR } from '../../lib/api';

export function AdminDashboardPage() {
  const [preset, setPreset] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard', preset, from, to],
    queryFn: () => {
      const qs = new URLSearchParams({ preset, ...(from ? { from } : {}), ...(to ? { to } : {}) });
      return apiFetch(`/admin/dashboard?${qs.toString()}`);
    },
  });

  if (isLoading) return <div>Loading executive dashboard...</div>;

  const k = data?.kpis || {};
  const maxRev = Math.max(1, ...(data?.revenueSeries || []).map((r: any) => r.revenue));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-medium">Business Overview</h1>
          <p className="text-xs text-espresso/65">Live metrics computed directly from PostgreSQL records.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            ['today', 'Today'],
            ['7d', 'Last 7 Days'],
            ['30d', 'Last 30 Days'],
            ['month', 'This Month'],
            ['custom', 'Custom'],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPreset(id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                preset === id ? 'bg-espresso text-ivory' : 'border border-espresso/15 bg-white'
              }`}
            >
              {label}
            </button>
          ))}
          {preset === 'custom' ? (
            <div className="flex gap-2">
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input-boutique py-1 text-xs" />
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input-boutique py-1 text-xs" />
            </div>
          ) : null}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Total Revenue', formatINR(k.totalRevenue || 0)],
          ['Total Orders', k.totalOrders ?? 0],
          ['Pending Orders', k.pendingOrders ?? 0],
          ['Completed Orders', k.completedOrders ?? 0],
          ['Active Products', k.totalProducts ?? 0],
          ['Low-Stock Alerts', k.lowStockCount ?? 0],
          ['Pending Custom Requests', k.pendingCustomRequests ?? 0],
          ['Affiliate-Generated Sales', formatINR(k.affiliateSales || 0)],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border border-espresso/10 bg-white p-5 shadow-card">
            <p className="text-xs uppercase tracking-wider text-espresso/60">{label}</p>
            <p className="mt-1.5 text-2xl font-semibold text-espresso">{val}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Revenue Graph */}
        <div className="rounded-2xl border border-espresso/10 bg-white p-6 lg:col-span-7">
          <h2 className="font-serif text-2xl font-medium">Revenue Trend</h2>
          {!data?.revenueSeries || data.revenueSeries.length === 0 ? (
            <div className="mt-6 rounded-xl bg-sand/40 p-8 text-center text-sm text-espresso/65">
              No genuine sales transactions recorded in this date range yet.
            </div>
          ) : (
            <div className="mt-6 flex h-48 items-end gap-2 border-b border-espresso/10 pb-2">
              {data.revenueSeries.map((pt: any) => (
                <div key={pt.date} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    title={`${pt.date}: ${formatINR(pt.revenue)}`}
                    className="w-full max-w-[36px] rounded-t-lg bg-terracotta transition-all"
                    style={{ height: `${Math.max(8, Math.round((pt.revenue / maxRev) * 160))}px` }}
                  />
                  <span className="text-[10px] text-espresso/60">{pt.date.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Channel-wise sales */}
        <div className="rounded-2xl border border-espresso/10 bg-white p-6 lg:col-span-5">
          <h2 className="font-serif text-2xl font-medium">Channel-Wise Sales</h2>
          <div className="mt-4 space-y-3">
            {(data?.channelBreakdown || []).map((ch: any) => (
              <div key={ch.code} className="flex items-center justify-between rounded-xl bg-sand/35 px-3.5 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{ch.name}</p>
                  <p className="text-xs text-espresso/60">{ch.orders} orders</p>
                </div>
                <span className="font-semibold">{formatINR(ch.revenue)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Orders */}
        <div className="rounded-2xl border border-espresso/10 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-medium">Recent Orders</h2>
            <Link to="/admin/orders" className="text-xs text-terracotta underline">Manage All</Link>
          </div>
          {data?.recentOrders?.length === 0 ? (
            <p className="mt-4 text-sm text-espresso/60">No orders placed yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5 text-sm">
              {data?.recentOrders.map((o: any) => (
                <div key={o.id} className="flex items-center justify-between border-b border-espresso/5 pb-2">
                  <div>
                    <p className="font-medium">{o.orderNumber} • {o.customerName}</p>
                    <p className="text-xs text-espresso/60">{o.salesChannel?.name} • {o.status}</p>
                  </div>
                  <span className="font-semibold">{formatINR(o.totalAmount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Alerts & Best Sellers */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-espresso/10 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-medium">Low-Stock Alerts</h2>
              <Link to="/admin/inventory" className="text-xs text-terracotta underline">Restock</Link>
            </div>
            {data?.lowStockItems?.length === 0 ? (
              <p className="mt-3 text-sm text-espresso/65">All SKUs are above reorder level.</p>
            ) : (
              <div className="mt-3 space-y-2 text-xs">
                {data?.lowStockItems.map((i: any) => (
                  <div key={i.id} className="flex justify-between rounded-lg bg-rose/25 px-3 py-2">
                    <span>{i.name} ({i.sku})</span>
                    <span className="font-semibold text-terracotta">{i.availableQty} left (reorder ≤ {i.reorderLevel})</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-espresso/10 bg-white p-6">
            <h2 className="font-serif text-2xl font-medium">Best-Selling Products</h2>
            {data?.bestSellingProducts?.length === 0 ? (
              <p className="mt-3 text-sm text-espresso/65">Sales rankings will populate as orders arrive.</p>
            ) : (
              <div className="mt-3 space-y-2 text-sm">
                {data?.bestSellingProducts.map((p: any) => (
                  <div key={p.sku} className="flex justify-between">
                    <span>{p.title} ({p.unitsSold} units)</span>
                    <span className="font-semibold">{formatINR(p.revenue)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
