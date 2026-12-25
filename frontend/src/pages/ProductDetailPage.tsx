import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, MapPin, ShieldCheck, ShoppingBag, Star, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch, formatINR, publicFetch, readLocalCache } from '../lib/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { ProductCard, ProductSummary } from '../components/ProductCard';

type ProductDetailResponse = {
  product: ProductSummary & {
    description: string;
    materialCare?: string;
    brand?: string | null;
    style?: string | null;
    highlights?: string[];
    totalStock: number;
    reviews: Array<{ id: string; rating: number; title?: string; comment: string; authorName: string; createdAt: string }>;
  };
  related: ProductSummary[];
};

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addToCart } = useCart();
  const { user } = useAuth();

  const findCachedProductPreview = (): ProductDetailResponse | undefined => {
    if (!slug) return undefined;
    const local = readLocalCache<ProductDetailResponse>(`prod_${slug}`);
    if (local) return local;

    const homeData = queryClient.getQueryData<any>(['catalogue-home']) || readLocalCache<any>('home');
    const shopQueries = queryClient.getQueriesData<any>({ queryKey: ['shop-products'] });
    const candidates: ProductSummary[] = [
      ...(homeData?.newArrivals || []),
      ...(homeData?.bestSellers || []),
      ...(homeData?.featured || []),
      ...shopQueries.flatMap(([, d]) => d?.items || []),
    ];
    const match = candidates.find((p) => p.slug === slug);
    if (!match) return undefined;
    return {
      product: {
        ...match,
        description: match.shortDescription || '',
        totalStock: (match as any).totalStock ?? (match.inStock ? 1 : 0),
        reviews: [],
      },
      related: [],
    };
  };

  const { data, isLoading, refetch } = useQuery<ProductDetailResponse>({
    queryKey: ['product', slug],
    queryFn: () => publicFetch(`/catalogue/products/${slug}`, slug ? `prod_${slug}` : undefined),
    placeholderData: findCachedProductPreview,
  });

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [pincode, setPincode] = useState('');
  const [pinResult, setPinResult] = useState<any>(null);
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  const product = data?.product;

  useEffect(() => {
    setActiveImageIdx(0);
  }, [slug]);

  useEffect(() => {
    if (product && product.variants.length > 0 && !selectedVariantId) {
      setSelectedVariantId(product.variants[0].id);
    }
    if (product) {
      const recent: ProductSummary[] = JSON.parse(localStorage.getItem('rooproom_recent') || '[]');
      const next = [product, ...recent.filter((r) => r.id !== product.id)].slice(0, 4);
      localStorage.setItem('rooproom_recent', JSON.stringify(next));
    }
  }, [product]);

  if (isLoading) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-center">Loading accessory details...</div>;
  }

  if (!product) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-center">Product not found.</div>;
  }

  const activeVariant = product.variants.find((v) => v.id === selectedVariantId) || product.variants[0] || null;
  const activeStock = activeVariant ? activeVariant.availableStock : product.totalStock;

  const handlePinCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinErr(null);
    setPinResult(null);
    try {
      const res = await apiFetch('/catalogue/pincode-check', {
        method: 'POST',
        body: JSON.stringify({ pincode }),
      });
      setPinResult(res);
    } catch (err: any) {
      setPinErr(err.message);
    }
  };

  const handleAdd = async (buyNow = false) => {
    await addToCart({
      productId: product.id,
      variantId: activeVariant?.id || null,
      quantity,
    });
    if (buyNow) navigate('/checkout');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMsg(null);
    try {
      await apiFetch('/account/reviews', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, rating: reviewRating, comment: reviewComment }),
      });
      setReviewComment('');
      setReviewMsg('Thank you! Your review has been published.');
      refetch();
    } catch (err: any) {
      setReviewMsg(err.message);
    }
  };

  const recentlyViewed: ProductSummary[] = JSON.parse(localStorage.getItem('rooproom_recent') || '[]').filter(
    (r: ProductSummary) => r.id !== product.id
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Image Gallery */}
        <div className="min-w-0 space-y-3 lg:col-span-6">
          <div className="overflow-hidden rounded-3xl border border-espresso/10 bg-white shadow-card">
            <img
              src={product.images[activeImageIdx]?.url || product.images[0]?.url || '/images/placeholder.svg'}
              alt={product.name}
              className="aspect-[4/5] w-full object-cover"
            />
          </div>
          {product.images.length > 1 ? (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {product.images.map((img: any, idx: number) => (
                <button
                  key={img.id || `${img.url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  aria-label={`View photo ${idx + 1} of ${product.name}`}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white transition ${
                    idx === activeImageIdx
                      ? 'border-terracotta ring-2 ring-terracotta/25'
                      : 'border-espresso/10 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={`${product.name} ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Product Info */}
        <div className="min-w-0 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            {product.category ? (
              <span className="text-xs uppercase tracking-[0.2em] text-terracotta">
                {product.category.name}
              </span>
            ) : null}
            {product.brand ? (
              <span className="rounded-full border border-espresso/15 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-espresso">
                Brand: {product.brand}
              </span>
            ) : null}
            {product.isSampleData ? (
              <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-medium text-espresso/75">
                Sample Catalogue Item
              </span>
            ) : null}
          </div>

          <h1 className="mt-2 font-serif text-4xl font-medium text-espresso sm:text-5xl">
            {product.name}
          </h1>
          {product.shortDescription ? (
            <p className="mt-1.5 text-sm font-medium text-espresso/75">{product.shortDescription}</p>
          ) : null}
          <p className="mt-1 text-xs tracking-wider text-espresso/55">SKU: {activeVariant?.sku || product.sku}</p>

          <div className="mt-5 flex items-baseline gap-3">
            <span className="text-2xl font-semibold text-espresso">
              {formatINR(product.sellingPrice)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.sellingPrice ? (
              <>
                <span className="text-base text-espresso/45 line-through">
                  {formatINR(product.compareAtPrice)}
                </span>
                <span className="rounded-full bg-terracotta/15 px-2.5 py-0.5 text-xs font-semibold text-terracotta">
                  Save {product.discountPercent}%
                </span>
              </>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-espresso/60">Inclusive of all taxes</p>

          {product.style ? (
            <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-full border border-espresso/15 bg-white/80 px-3.5 py-1 text-xs text-espresso">
              <span className="font-semibold text-terracotta">Style:</span>
              <span>{product.style}</span>
            </div>
          ) : null}

          <div className="mt-5 whitespace-pre-line text-sm leading-relaxed text-espresso/85">
            {product.description}
          </div>

          {product.highlights && product.highlights.length > 0 ? (
            <div className="mt-5 rounded-2xl border border-espresso/10 bg-white/75 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-espresso">
                Product Highlights
              </p>
              <ul className="mt-2.5 space-y-1.5 text-sm text-espresso/85">
                {product.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-terracotta" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Variants */}
          {product.variants.length > 0 ? (
            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-espresso">
                Colour / Finish: <span className="text-terracotta">{activeVariant?.title}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition ${
                      activeVariant?.id === v.id
                        ? 'border-espresso bg-espresso text-ivory'
                        : 'border-espresso/20 bg-white hover:border-terracotta'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-espresso/25"
                      style={{ backgroundColor: v.colorHex || '#EAE2D8' }}
                    />
                    {v.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Quantity & Availability */}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center rounded-full border border-espresso/20 bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-4 py-2 text-sm font-medium"
              >
                -
              </button>
              <span className="px-3 text-sm font-semibold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, activeStock), q + 1))}
                className="px-4 py-2 text-sm font-medium"
              >
                +
              </button>
            </div>
            <span className={`text-xs font-medium ${activeStock > 0 ? 'text-terracotta' : 'text-red-700'}`}>
              {activeStock > 0 ? `${activeStock} units ready to ship` : 'Currently out of stock'}
            </span>
          </div>

          {/* Actions */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={activeStock <= 0}
              onClick={() => handleAdd(false)}
              className="btn-secondary w-full"
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Bag
            </button>
            <button
              type="button"
              disabled={activeStock <= 0}
              onClick={() => handleAdd(true)}
              className="btn-primary w-full"
            >
              Buy Now
            </button>
          </div>

          {/* PIN Code Checker */}
          <div className="mt-7 rounded-2xl border border-espresso/10 bg-sand/40 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
              <MapPin className="h-3.5 w-3.5 text-terracotta" />
              Check Delivery Availability
            </p>
            <form onSubmit={handlePinCheck} className="mt-2.5 flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="Enter 6-digit PIN (e.g. 560038)"
                className="input-boutique py-2"
              />
              <button type="submit" className="btn-secondary py-2 px-4 text-xs">
                Check
              </button>
            </form>
            {pinResult ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-espresso/80">
                <Check className="h-3.5 w-3.5 text-terracotta" />
                Deliverable to {pinResult.pincode} in {pinResult.estimatedDelivery}. Free shipping above ₹799.
              </p>
            ) : null}
            {pinErr ? <p className="mt-2 text-xs text-red-700">{pinErr}</p> : null}
          </div>

          {/* Material & Care + Shipping */}
          <div className="mt-6 space-y-3 border-t border-espresso/10 pt-5 text-sm text-espresso/80">
            {product.materialCare ? (
              <div>
                <p className="font-semibold text-espresso">Material & Care</p>
                <p className="mt-0.5">{product.materialCare}</p>
              </div>
            ) : null}
            <div className="flex items-start gap-2.5">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
              <p>Dispatched within 24–48 hours from our Jaipur studio. 7-day easy returns on unused items.</p>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
              <p>Encrypted checkout supporting UPI, cards & netbanking.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-16 border-t border-espresso/10 pt-12">
        <h2 className="font-serif text-3xl font-medium">Customer Reviews</h2>
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {product.reviews.length === 0 ? (
              <p className="rounded-2xl border border-espresso/10 bg-white/70 p-6 text-sm text-espresso/65">
                No reviews yet. Be the first to share how you style this piece.
              </p>
            ) : (
              product.reviews.map((r) => (
                <div key={r.id} className="rounded-2xl border border-espresso/10 bg-white/80 p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{r.authorName}</span>
                    <div className="flex gap-0.5 text-gold">
                      {Array.from({ length: r.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-gold" />
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-espresso/80">{r.comment}</p>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-espresso/10 bg-sand/40 p-6 lg:col-span-5">
            <h3 className="font-serif text-2xl">Write a Review</h3>
            {user ? (
              <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-medium">Rating</label>
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="input-boutique mt-1"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Stars</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Your Experience</label>
                  <textarea
                    required
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Tell us about the fabric, hold, or styling..."
                    className="input-boutique mt-1"
                  />
                </div>
                <button type="submit" className="btn-primary w-full">Submit Review</button>
                {reviewMsg ? <p className="text-xs text-terracotta">{reviewMsg}</p> : null}
              </form>
            ) : (
              <p className="mt-2 text-sm text-espresso/75">
                Please <button onClick={() => navigate('/login')} className="underline text-terracotta">sign in</button> to leave a verified review.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {data.related.length > 0 ? (
        <section className="mt-12 sm:mt-16">
          <h2 className="font-serif text-3xl font-medium">Pair It With</h2>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            {data.related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}

      {recentlyViewed.length > 0 ? (
        <section className="mt-12 sm:mt-16">
          <h2 className="font-serif text-3xl font-medium">Recently Viewed</h2>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            {recentlyViewed.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
