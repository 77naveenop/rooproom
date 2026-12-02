import { Link } from 'react-router-dom';
import { Minus, Plus, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { formatINR } from '../lib/api';

export function CartPage() {
  const { cart, updateQuantity, removeItem, applyCoupon } = useCart();
  const [couponInput, setCouponInput] = useState('');
  const [couponErr, setCouponErr] = useState<string | null>(null);

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponErr(null);
    try {
      await applyCoupon(couponInput.trim() || null);
      setCouponInput('');
    } catch (err: any) {
      setCouponErr(err.message);
    }
  };

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="font-serif text-4xl font-medium">Your Shopping Bag is Empty</h1>
        <p className="mt-2 text-sm text-espresso/70">Discover scrunchies, pearl hair pins, claw clips & curated gift sets.</p>
        <Link to="/shop" className="btn-primary mt-6">Continue Shopping</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-serif text-4xl font-medium">Shopping Bag</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {cart.items.map((item) => (
            <div key={item.id} className="flex gap-3.5 rounded-2xl border border-espresso/10 bg-white/85 p-3.5 sm:gap-5 sm:p-4">
              <img src={item.imageUrl} alt={item.name} className="h-24 w-20 shrink-0 rounded-xl bg-sand/40 object-cover sm:h-28 sm:w-24" />
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/products/${item.slug}`} className="block truncate font-serif text-xl font-medium hover:text-terracotta sm:text-2xl">
                      {item.name}
                    </Link>
                    {item.variantTitle ? <p className="text-xs text-espresso/65">{item.variantTitle} • SKU: {item.sku}</p> : null}
                    {item.customisation ? (
                      <p className="mt-1 text-xs text-terracotta">
                        Customised: {item.customisation.fabric} • {item.customisation.colour} • {item.customisation.embellishment}
                      </p>
                    ) : null}
                  </div>
                  <button onClick={() => removeItem(item.id)} className="text-espresso/45 hover:text-terracotta">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div className="inline-flex items-center rounded-full border border-espresso/15 bg-ivory">
                    <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="p-2"><Minus className="h-3.5 w-3.5" /></button>
                    <span className="px-3 text-sm font-medium">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="p-2"><Plus className="h-3.5 w-3.5" /></button>
                  </div>
                  <span className="text-base font-semibold">{formatINR(item.lineTotal)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-3xl border border-espresso/10 bg-sand/50 p-6">
            <h2 className="font-serif text-2xl font-medium">Order Summary</h2>

            <form onSubmit={handleCoupon} className="mt-4 flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon code (e.g. WELCOME10)"
                className="input-boutique py-2 text-xs"
              />
              <button type="submit" className="btn-secondary py-2 px-4 text-xs">Apply</button>
            </form>
            {couponErr ? <p className="mt-1.5 text-xs text-red-700">{couponErr}</p> : null}
            {cart.couponCode ? (
              <div className="mt-2 flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs text-terracotta">
                <span className="flex items-center gap-1.5"><Tag className="h-3.5 w-3.5" /> {cart.couponCode} applied</span>
                <button onClick={() => applyCoupon(null)} className="underline">Remove</button>
              </div>
            ) : null}

            <dl className="mt-5 space-y-2.5 border-t border-espresso/10 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-espresso/70">Subtotal</dt>
                <dd>{formatINR(cart.summary.subtotal)}</dd>
              </div>
              {cart.summary.discountAmount > 0 ? (
                <div className="flex justify-between text-terracotta">
                  <dt>Coupon Discount</dt>
                  <dd>-{formatINR(cart.summary.discountAmount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-espresso/70">Shipping</dt>
                <dd>{cart.summary.shippingCharge === 0 ? 'FREE' : formatINR(cart.summary.shippingCharge)}</dd>
              </div>
              <div className="flex justify-between border-t border-espresso/10 pt-3 text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(cart.summary.totalAmount)}</dd>
              </div>
            </dl>

            <Link to="/checkout" className="btn-primary mt-6 w-full text-center">
              Proceed to Checkout
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
