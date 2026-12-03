import { useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatINR } from '../lib/api';

export function OrderConfirmedPage() {
  const { orderNumber } = useParams();
  const { user } = useAuth();

  const { data, isLoading } = useQuery<{ order: any }>({
    queryKey: ['order-confirmed', orderNumber],
    queryFn: () => apiFetch(`/orders/${orderNumber}`),
    enabled: Boolean(orderNumber),
  });

  if (isLoading) {
    return <div className="mx-auto max-w-2xl px-4 py-16 text-center">Loading order confirmation...</div>;
  }

  const order = data?.order;
  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-serif text-3xl">Order Not Found</h1>
        <Link to="/shop" className="btn-primary mt-5">Continue Shopping</Link>
      </div>
    );
  }

  const latestPayment = order.payments?.[0];

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 text-center sm:py-16">
      <CheckCircle2 className="mx-auto h-14 w-14 text-terracotta" />
      <p className="mt-4 text-xs uppercase tracking-[0.2em] text-terracotta">
        Payment Verified via Signed Webhook
      </p>
      <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">
        Thank You, {order.customerName}
      </h1>
      <p className="mt-2 text-sm text-espresso/75">
        Order <span className="font-semibold text-espresso">{order.orderNumber}</span> is confirmed and queued for packing.
      </p>

      <div className="mt-8 rounded-3xl border border-espresso/10 bg-white/85 p-6 text-left text-sm">
        <div className="flex justify-between border-b border-espresso/10 pb-3">
          <span>Order Status</span>
          <span className="font-semibold text-terracotta">{order.status}</span>
        </div>
        {latestPayment ? (
          <div className="flex justify-between border-b border-espresso/10 py-2.5 text-xs text-espresso/75">
            <span>Payment Method</span>
            <span className="font-medium uppercase">{latestPayment.method} • {latestPayment.gatewayPaymentId || latestPayment.gatewayOrderId}</span>
          </div>
        ) : null}
        <div className="mt-3 space-y-2">
          {order.items?.map((i: any) => (
            <div key={i.id} className="flex justify-between">
              <span>{i.title} × {i.quantity}</span>
              <span>{formatINR(i.lineTotal)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-between border-t border-espresso/10 pt-3 font-semibold">
          <span>Total Paid</span>
          <span>{formatINR(order.totalAmount)}</span>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/shop" className="btn-secondary">Continue Shopping</Link>
        {user ? <Link to="/account" className="btn-primary">View My Orders</Link> : null}
      </div>
    </div>
  );
}
