import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useState } from 'react';
import { apiFetch, formatINR } from '../lib/api';

declare global {
  interface Window {
    Razorpay?: any;
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

type PayMethod = 'upi' | 'card' | 'netbanking';

const UPI_APPS = [
  { id: 'gpay', name: 'Google Pay', tag: 'Instant UPI', accent: 'border-emerald-700/30 bg-emerald-50/60' },
  { id: 'phonepe', name: 'PhonePe', tag: 'Most Popular', accent: 'border-purple-700/30 bg-purple-50/60' },
  { id: 'paytm', name: 'Paytm UPI', tag: 'Fast Checkout', accent: 'border-sky-700/30 bg-sky-50/60' },
  { id: 'upi_id', name: 'Other UPI ID', tag: 'BHIM / Any App', accent: 'border-espresso/20 bg-sand/40' },
];

const POPULAR_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Kotak Mahindra Bank',
];

const OTHER_BANKS = [
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'IndusInd Bank',
  'Yes Bank',
  'IDFC First Bank',
];

export function PaymentGatewayPage() {
  const { orderNumber } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const initialMethod = (params.get('method') as PayMethod) || 'upi';
  const method: PayMethod = ['upi', 'card', 'netbanking'].includes(initialMethod)
    ? initialMethod
    : 'upi';
  const gatewayOrderIdParam = params.get('gatewayOrderId') || '';

  const { data, isLoading, error } = useQuery<{ order: any }>({
    queryKey: ['pay-order', orderNumber],
    queryFn: () => apiFetch(`/orders/${orderNumber}`),
    enabled: Boolean(orderNumber),
  });

  const { data: payConfig } = useQuery<{
    paymentMode: 'sandbox' | 'live';
    razorpayConfigured: boolean;
    razorpayKeyId: string | null;
  }>({
    queryKey: ['payments-config'],
    queryFn: () => apiFetch('/payments/config'),
  });

  // UPI state
  const [upiApp, setUpiApp] = useState('gpay');
  const [upiId, setUpiId] = useState('');

  // Card state (strictly client-side sandbox validation — NEVER sent to server)
  const [cardType, setCardType] = useState<'debit' | 'credit'>('debit');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');

  // NetBanking state
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  const [processing, setProcessing] = useState(false);
  const [payErr, setPayErr] = useState<string | null>(null);

  const order = data?.order;

  const switchMethod = (next: PayMethod) => {
    setPayErr(null);
    const nextParams = new URLSearchParams(params);
    nextParams.set('method', next);
    setParams(nextParams, { replace: true });
  };

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const handleCompletePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayErr(null);

    if (method === 'upi' && upiApp === 'upi_id') {
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
        setPayErr('Please enter a valid UPI ID (e.g. subhi@okicici)');
        return;
      }
    }

    if (method === 'card') {
      const digits = cardNumber.replace(/\s/g, '');
      if (digits.length < 16) {
        setPayErr('Please enter a valid 16-digit debit/credit card number.');
        return;
      }
      if (!cardHolder.trim()) {
        setPayErr('Please enter the cardholder name.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        setPayErr('Please enter a valid expiry date in MM/YY format.');
        return;
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        setPayErr('Please enter a valid 3 or 4 digit CVV.');
        return;
      }
    }

    if (method === 'netbanking' && !selectedBank) {
      setPayErr('Please select your bank to proceed.');
      return;
    }

    setProcessing(true);
    try {
      let gatewayOrderId =
        gatewayOrderIdParam ||
        order?.payments?.find((p: any) => p.status === 'PENDING')?.gatewayOrderId;
      let paymentMode = payConfig?.paymentMode || 'sandbox';
      let razorpayKeyId = payConfig?.razorpayKeyId || null;

      if (!gatewayOrderId) {
        const intent = await apiFetch<{
          gatewayOrderId: string;
          paymentMode: 'sandbox' | 'live';
          razorpayKeyId: string | null;
        }>('/payments/create-intent', {
          method: 'POST',
          body: JSON.stringify({ orderNumber, method }),
        });
        gatewayOrderId = intent.gatewayOrderId;
        paymentMode = intent.paymentMode;
        razorpayKeyId = intent.razorpayKeyId;
      }

      if (paymentMode === 'live' && razorpayKeyId) {
        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Unable to load Razorpay Checkout. Please check your internet connection.');
        }

        const rzp = new window.Razorpay({
          key: razorpayKeyId,
          amount: Math.round(Number(order.totalAmount) * 100),
          currency: 'INR',
          name: 'ROOPROOM',
          description: `Order ${order.orderNumber}`,
          order_id: gatewayOrderId,
          prefill: {
            name: order.customerName,
            email: order.customerEmail,
            contact: order.customerPhone,
            ...(method === 'upi' && upiApp === 'upi_id' && upiId ? { vpa: upiId } : {}),
            method,
          },
          theme: { color: '#5D3B86' },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await apiFetch('/payments/verify-razorpay', {
                method: 'POST',
                body: JSON.stringify({ ...response, method }),
              });
              navigate(`/order-confirmed/${orderNumber}`, { replace: true });
            } catch (err: any) {
              setPayErr(err.message || 'Payment verification failed.');
              setProcessing(false);
            }
          },
          modal: {
            ondismiss: () => {
              setProcessing(false);
            },
          },
        });
        rzp.open();
        return;
      }

      // Sandbox mode: verifies via server HMAC-SHA256 webhook pipeline (no real money charged)
      await apiFetch('/payments/sandbox-confirm', {
        method: 'POST',
        body: JSON.stringify({ gatewayOrderId, method }),
      });

      navigate(`/order-confirmed/${orderNumber}`, { replace: true });
    } catch (err: any) {
      setPayErr(err.message || 'Payment verification failed. Please try again.');
      setProcessing(false);
    }
  };

  if (isLoading) {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-center">Loading payment gateway...</div>;
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-serif text-3xl">Order Not Found</h1>
        <p className="mt-2 text-sm text-espresso/70">Unable to load payment session for {orderNumber}.</p>
      </div>
    );
  }

  if (order.paymentStatus === 'PAID') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-terracotta" />
        <h1 className="mt-3 font-serif text-3xl">Order Already Paid</h1>
        <p className="mt-2 text-sm text-espresso/70">Order {order.orderNumber} is already verified.</p>
        <button
          onClick={() => navigate(`/order-confirmed/${order.orderNumber}`)}
          className="btn-primary mt-6"
        >
          View Order Confirmation
        </button>
      </div>
    );
  }

  const isLiveMode = payConfig?.paymentMode === 'live' && Boolean(payConfig?.razorpayKeyId);
  const activeUpiName = UPI_APPS.find((a) => a.id === upiApp)?.name || 'UPI App';

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      {!isLiveMode ? (
        <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Sandbox Test Mode Active:</strong> No real money is charged or transferred to your bank account yet. To collect real UPI / Card / NetBanking payments into your bank account, complete Razorpay KYC, link your bank account in Razorpay Dashboard, and set <code className="font-mono">PAYMENT_MODE=live</code> in Vercel.
        </div>
      ) : null}

      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-espresso/10 bg-espresso p-5 text-ivory sm:p-6">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-gold">
            <Lock className="h-3.5 w-3.5" />{' '}
            {isLiveMode ? 'ROOPROOM Live Razorpay Checkout' : 'ROOPROOM Sandbox Payment Simulator'}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-medium sm:text-3xl">
            Complete Payment for {order.orderNumber}
          </h1>
          <p className="text-xs text-ivory/75">
            {order.customerName} • {order.customerEmail}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-[11px] uppercase tracking-wider text-ivory/70">Amount Payable</p>
          <p className="text-2xl font-semibold text-gold">{formatINR(order.totalAmount)}</p>
        </div>
      </div>

      {/* Method Switcher */}
      <div className="mt-6 grid grid-cols-3 gap-2 rounded-2xl border border-espresso/10 bg-sand/45 p-1.5">
        {[
          { id: 'upi' as PayMethod, label: 'UPI', icon: Smartphone },
          { id: 'card' as PayMethod, label: 'Debit / Credit Card', icon: CreditCard },
          { id: 'netbanking' as PayMethod, label: 'Net Banking', icon: Building2 },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchMethod(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition sm:text-sm ${
                method === tab.id
                  ? 'bg-espresso text-ivory shadow-sm'
                  : 'text-espresso/75 hover:bg-white/70'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Payment Box */}
      <form onSubmit={handleCompletePayment} className="mt-6 rounded-3xl border border-espresso/10 bg-white/90 p-6 shadow-card sm:p-8">
        {/* A. UPI VIEW */}
        {method === 'upi' ? (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-medium">Choose Your UPI App</h2>
              <p className="mt-1 text-xs text-espresso/65">
                Select Google Pay, PhonePe, Paytm, or enter any BHIM / UPI ID.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {UPI_APPS.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setUpiApp(app.id)}
                  className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                    upiApp === app.id
                      ? 'border-espresso ring-2 ring-espresso/20 ' + app.accent
                      : 'border-espresso/15 bg-ivory/60 hover:border-terracotta'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-espresso">{app.name}</p>
                    <p className="text-[11px] text-espresso/65">{app.tag}</p>
                  </div>
                  <span
                    className={`h-4 w-4 rounded-full border-2 ${
                      upiApp === app.id ? 'border-espresso bg-terracotta' : 'border-espresso/30'
                    }`}
                  />
                </button>
              ))}
            </div>

            {upiApp === 'upi_id' ? (
              <div>
                <label className="text-xs font-medium">Enter UPI ID *</label>
                <input
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okicici or 98xxxxxxxx@ybl"
                  className="input-boutique mt-1"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-espresso/10 bg-sand/35 p-4 text-xs text-espresso/80">
                <p className="font-medium text-espresso">
                  Selected: {activeUpiName}
                </p>
                <p className="mt-1">
                  In sandbox mode, clicking below verifies the payment via our signed webhook for{' '}
                  <strong>{formatINR(order.totalAmount)}</strong>. In live Razorpay mode, it launches {activeUpiName} directly.
                </p>
              </div>
            )}

            {payErr ? <p className="text-xs text-red-700">{payErr}</p> : null}

            <button type="submit" disabled={processing} className="btn-primary w-full">
              <ShieldCheck className="h-4 w-4" />
              {processing
                ? `Verifying ${activeUpiName} Payment...`
                : isLiveMode
                  ? `Pay ${formatINR(order.totalAmount)} via ${activeUpiName}`
                  : `Simulate Sandbox ${activeUpiName} Payment (${formatINR(order.totalAmount)})`}
            </button>
          </div>
        ) : null}

        {/* B. DEBIT / CREDIT CARD VIEW */}
        {method === 'card' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-2xl font-medium">Debit / Credit Card Details</h2>
                <p className="mt-1 text-xs text-espresso/65">
                  Visa, Mastercard, RuPay & Maestro supported.
                </p>
              </div>
              <div className="inline-flex rounded-full border border-espresso/15 bg-ivory p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCardType('debit')}
                  className={`rounded-full px-3.5 py-1 font-medium ${
                    cardType === 'debit' ? 'bg-espresso text-ivory' : 'text-espresso/70'
                  }`}
                >
                  Debit Card
                </button>
                <button
                  type="button"
                  onClick={() => setCardType('credit')}
                  className={`rounded-full px-3.5 py-1 font-medium ${
                    cardType === 'credit' ? 'bg-espresso text-ivory' : 'text-espresso/70'
                  }`}
                >
                  Credit Card
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium">Card Number *</label>
                <input
                  required
                  inputMode="numeric"
                  placeholder="4111 1111 1111 1111"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                  className="input-boutique mt-1 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-medium">Name on {cardType === 'debit' ? 'Debit' : 'Credit'} Card *</label>
                <input
                  required
                  placeholder="SUBHI SHARMA"
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  className="input-boutique mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-medium">Expiry (MM/YY) *</label>
                <input
                  required
                  inputMode="numeric"
                  placeholder="12/29"
                  value={expiry}
                  onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                  className="input-boutique mt-1 font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-medium">CVV *</label>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="123"
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="input-boutique mt-1 font-mono"
                />
              </div>
            </div>

            <p className="rounded-xl bg-sand/40 px-3.5 py-2.5 text-[11px] text-espresso/75">
              Security Notice: Card details are validated client-side only for sandbox testing and are never transmitted to or stored on ROOPROOM servers.
            </p>

            {payErr ? <p className="text-xs text-red-700">{payErr}</p> : null}

            <button type="submit" disabled={processing} className="btn-primary w-full">
              <Lock className="h-4 w-4" />
              {processing
                ? 'Authorizing Card Payment...'
                : isLiveMode
                  ? `Proceed to Pay ${formatINR(order.totalAmount)}`
                  : `Simulate Sandbox Card Payment (${formatINR(order.totalAmount)})`}
            </button>
          </div>
        ) : null}

        {/* C. NET BANKING VIEW */}
        {method === 'netbanking' ? (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-medium">Select Your Bank (Net Banking)</h2>
              <p className="mt-1 text-xs text-espresso/65">
                Choose your bank to authorize {formatINR(order.totalAmount)} via Net Banking.
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {POPULAR_BANKS.map((bank) => (
                <button
                  key={bank}
                  type="button"
                  onClick={() => setSelectedBank(bank)}
                  className={`rounded-2xl border p-3.5 text-left text-xs font-semibold transition sm:text-sm ${
                    selectedBank === bank
                      ? 'border-espresso bg-sand text-espresso ring-2 ring-espresso/15'
                      : 'border-espresso/15 bg-ivory/70 text-espresso/80 hover:border-terracotta'
                  }`}
                >
                  {bank}
                </button>
              ))}
            </div>

            <div>
              <label className="text-xs font-medium">Or Choose Another Indian Bank</label>
              <select
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
                className="input-boutique mt-1"
              >
                {[...POPULAR_BANKS, ...OTHER_BANKS].map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl border border-espresso/10 bg-sand/35 p-4 text-xs text-espresso/80">
              <p className="font-medium text-espresso">Selected Bank: {selectedBank}</p>
              <p className="mt-1">
                In live Razorpay mode you will be redirected to {selectedBank}&apos;s secure login portal. In sandbox mode, clicking below confirms your order immediately via signed webhook.
              </p>
            </div>

            {payErr ? <p className="text-xs text-red-700">{payErr}</p> : null}

            <button type="submit" disabled={processing} className="btn-primary w-full">
              <Building2 className="h-4 w-4" />
              {processing
                ? `Connecting to ${selectedBank}...`
                : isLiveMode
                  ? `Proceed to ${selectedBank} NetBanking (${formatINR(order.totalAmount)})`
                  : `Simulate Sandbox ${selectedBank} Payment (${formatINR(order.totalAmount)})`}
            </button>
          </div>
        ) : null}
      </form>
    </div>
  );
}
