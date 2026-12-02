import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatINR, getActiveAffiliateCode } from '../lib/api';

const checkoutSchema = z.object({
  customerName: z.string().min(2, 'Enter full name'),
  customerEmail: z.string().email('Enter valid email'),
  customerPhone: z.string().min(8, 'Enter valid mobile number'),
  line1: z.string().min(4, 'Enter street address'),
  line2: z.string().optional(),
  city: z.string().min(2, 'Enter city'),
  state: z.string().min(2, 'Enter state'),
  postalCode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian PIN code required'),
  notes: z.string().optional(),
  method: z.enum(['upi', 'card', 'netbanking']).default('upi'),
});

type CheckoutForm = z.infer<typeof checkoutSchema>;

export function CheckoutPage() {
  const { cart, refreshCart } = useCart();
  const { user } = useAuth();
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customerName: user?.name || '',
      customerEmail: user?.email || '',
      customerPhone: user?.phone || '',
      method: 'upi',
    },
  });

  const onSubmit = async (values: CheckoutForm) => {
    setProcessing(true);
    setErrorMsg(null);
    try {
      const { order } = await apiFetch<{ order: any }>('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          customerName: values.customerName,
          customerEmail: values.customerEmail,
          customerPhone: values.customerPhone,
          shippingAddress: {
            line1: values.line1,
            line2: values.line2,
            city: values.city,
            state: values.state,
            postalCode: values.postalCode,
            country: 'India',
          },
          notes: values.notes,
          affiliateCode: getActiveAffiliateCode(),
        }),
      });

      const intent = await apiFetch<{
        paymentMode: 'sandbox' | 'live';
        gatewayOrderId: string;
      }>('/payments/create-intent', {
        method: 'POST',
        body: JSON.stringify({ orderNumber: order.orderNumber, method: values.method }),
      });

      if (intent.paymentMode === 'sandbox') {
        await apiFetch('/payments/sandbox-confirm', {
          method: 'POST',
          body: JSON.stringify({ gatewayOrderId: intent.gatewayOrderId, method: values.method }),
        });
      }

      const verified = await apiFetch<{ order: any }>(`/orders/${order.orderNumber}`);
      setConfirmedOrder(verified.order);
      await refreshCart();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setProcessing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-terracotta" />
        <p className="mt-4 text-xs uppercase tracking-[0.2em] text-terracotta">Payment Verified via Signed Webhook</p>
        <h1 className="mt-2 font-serif text-4xl font-medium">Thank You, {confirmedOrder.customerName}</h1>
        <p className="mt-2 text-sm text-espresso/75">
          Order <span className="font-semibold text-espresso">{confirmedOrder.orderNumber}</span> is confirmed and queued for Jaipur studio packing.
        </p>

        <div className="mt-8 rounded-3xl border border-espresso/10 bg-white/85 p-6 text-left text-sm">
          <div className="flex justify-between border-b border-espresso/10 pb-3">
            <span>Status</span>
            <span className="font-semibold text-terracotta">{confirmedOrder.status}</span>
          </div>
          <div className="mt-3 space-y-2">
            {confirmedOrder.items?.map((i: any) => (
              <div key={i.id} className="flex justify-between">
                <span>{i.title} × {i.quantity}</span>
                <span>{formatINR(i.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-between border-t border-espresso/10 pt-3 font-semibold">
            <span>Total Paid</span>
            <span>{formatINR(confirmedOrder.totalAmount)}</span>
          </div>
        </div>

        <div className="mt-8 flex justify-center gap-3">
          <Link to="/shop" className="btn-secondary">Continue Shopping</Link>
          {user ? <Link to="/account" className="btn-primary">View My Orders</Link> : null}
        </div>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-serif text-4xl">Your bag is empty</h1>
        <Link to="/shop" className="btn-primary mt-5">Shop Accessories</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between border-b border-espresso/10 pb-5">
        <h1 className="font-serif text-4xl font-medium">Checkout</h1>
        <span className="flex items-center gap-1.5 text-xs text-espresso/70">
          <Lock className="h-3.5 w-3.5 text-terracotta" /> Secure Encrypted Checkout
        </span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-3xl border border-espresso/10 bg-white/85 p-6">
            <h2 className="font-serif text-2xl font-medium">Contact & Delivery Details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium">Full Name *</label>
                <input {...register('customerName')} className="input-boutique mt-1" />
                {errors.customerName ? <p className="mt-1 text-xs text-red-700">{errors.customerName.message}</p> : null}
              </div>
              <div>
                <label className="text-xs font-medium">Email *</label>
                <input {...register('customerEmail')} className="input-boutique mt-1" />
                {errors.customerEmail ? <p className="mt-1 text-xs text-red-700">{errors.customerEmail.message}</p> : null}
              </div>
              <div>
                <label className="text-xs font-medium">Mobile Number *</label>
                <input {...register('customerPhone')} className="input-boutique mt-1" />
                {errors.customerPhone ? <p className="mt-1 text-xs text-red-700">{errors.customerPhone.message}</p> : null}
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium">Address Line 1 *</label>
                <input {...register('line1')} className="input-boutique mt-1" />
                {errors.line1 ? <p className="mt-1 text-xs text-red-700">{errors.line1.message}</p> : null}
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium">Apartment / Landmark (Optional)</label>
                <input {...register('line2')} className="input-boutique mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium">City *</label>
                <input {...register('city')} className="input-boutique mt-1" />
                {errors.city ? <p className="mt-1 text-xs text-red-700">{errors.city.message}</p> : null}
              </div>
              <div>
                <label className="text-xs font-medium">State *</label>
                <input {...register('state')} className="input-boutique mt-1" />
                {errors.state ? <p className="mt-1 text-xs text-red-700">{errors.state.message}</p> : null}
              </div>
              <div>
                <label className="text-xs font-medium">PIN Code *</label>
                <input {...register('postalCode')} maxLength={6} className="input-boutique mt-1" />
                {errors.postalCode ? <p className="mt-1 text-xs text-red-700">{errors.postalCode.message}</p> : null}
              </div>
              <div>
                <label className="text-xs font-medium">Order / Gift Note</label>
                <input {...register('notes')} className="input-boutique mt-1" />
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-espresso/10 bg-white/85 p-6">
            <h2 className="font-serif text-2xl font-medium">Payment Method</h2>
            <p className="mt-1 text-xs text-espresso/65">
              Sandbox mode active for local development: dispatches an HMAC-SHA256 signed webhook to verify payment server-side. No card details are stored.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                ['upi', 'UPI (GPay / PhonePe)'],
                ['card', 'Debit / Credit Card'],
                ['netbanking', 'Net Banking'],
              ].map(([val, label]) => (
                <label key={val} className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-espresso/15 bg-ivory p-3.5 text-sm">
                  <input type="radio" value={val} {...register('method')} className="accent-terracotta" />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-espresso/10 bg-sand/55 p-6">
            <h2 className="font-serif text-2xl font-medium">Order Summary</h2>
            <div className="mt-4 space-y-3 border-b border-espresso/10 pb-4">
              {cart.items.map((item) => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span>{item.name} × {item.quantity}</span>
                  <span className="font-medium">{formatINR(item.lineTotal)}</span>
                </div>
              ))}
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(cart.summary.subtotal)}</dd></div>
              {cart.summary.discountAmount > 0 ? (
                <div className="flex justify-between text-terracotta"><dt>Discount</dt><dd>-{formatINR(cart.summary.discountAmount)}</dd></div>
              ) : null}
              <div className="flex justify-between"><dt>Shipping</dt><dd>{cart.summary.shippingCharge === 0 ? 'FREE' : formatINR(cart.summary.shippingCharge)}</dd></div>
              <div className="flex justify-between border-t border-espresso/10 pt-3 text-base font-semibold">
                <dt>Payable Total</dt>
                <dd>{formatINR(cart.summary.totalAmount)}</dd>
              </div>
            </dl>

            {errorMsg ? <p className="mt-3 text-xs text-red-700">{errorMsg}</p> : null}

            <button type="submit" disabled={processing} className="btn-primary mt-6 w-full">
              <ShieldCheck className="h-4 w-4" />
              {processing ? 'Processing Payment...' : `Pay ${formatINR(cart.summary.totalAmount)}`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
