import { Heart, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { formatINR, apiFetch } from '../lib/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export interface ProductSummary {
  id: string;
  sku: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  sellingPrice: number;
  compareAtPrice?: number | null;
  discountPercent?: number;
  inStock: boolean;
  isSampleData?: boolean;
  category?: { name: string; slug: string } | null;
  images: Array<{ url: string; altText?: string | null }>;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    colorName: string;
    colorHex?: string | null;
    availableStock: number;
  }>;
}

export function ProductCard({
  product,
  onWishlisted,
}: {
  product: ProductSummary;
  onWishlisted?: () => void;
}) {
  const { addToCart } = useCart();
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);

  const imgUrl = product.images[0]?.url || '/images/placeholder.svg';
  const defaultVariant = product.variants[0] || null;

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!product.inStock || adding) return;
    setAdding(true);
    try {
      await addToCart({
        productId: product.id,
        variantId: defaultVariant?.id || null,
        quantity: 1,
      });
    } finally {
      setAdding(false);
    }
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!user) {
      window.location.href = '/login';
      return;
    }
    try {
      const res = await apiFetch<{ saved: boolean }>('/account/wishlist', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, variantId: defaultVariant?.id }),
      });
      setWishlisted(res.saved);
      onWishlisted?.();
    } catch {
      // ignore
    }
  };

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-espresso/10 bg-white/80 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-soft">
      <Link to={`/products/${product.slug}`} className="relative aspect-[4/5] overflow-hidden bg-sand/40">
        <img
          src={imgUrl}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {product.discountPercent && product.discountPercent > 0 ? (
            <span className="rounded-full bg-terracotta px-2.5 py-0.5 text-[11px] font-medium text-ivory">
              {product.discountPercent}% OFF
            </span>
          ) : null}
          {!product.inStock ? (
            <span className="rounded-full bg-espresso/80 px-2.5 py-0.5 text-[11px] font-medium text-ivory">
              Sold Out
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleWishlist}
          aria-label="Save to wishlist"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-ivory/90 text-espresso shadow-sm transition hover:bg-rose/40"
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-terracotta text-terracotta' : ''}`} />
        </button>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          {product.category ? (
            <p className="text-[11px] uppercase tracking-[0.14em] text-terracotta">
              {product.category.name}
            </p>
          ) : null}
          <Link
            to={`/products/${product.slug}`}
            className="mt-1 block font-serif text-xl font-medium leading-snug text-espresso transition group-hover:text-terracotta"
          >
            {product.name}
          </Link>

          {product.variants.length > 0 ? (
            <div className="mt-2 flex items-center gap-1.5">
              {product.variants.slice(0, 4).map((v) => (
                <span
                  key={v.id}
                  title={v.colorName}
                  className="h-3.5 w-3.5 rounded-full border border-espresso/20"
                  style={{ backgroundColor: v.colorHex || '#EAE2D8' }}
                />
              ))}
              {product.variants.length > 4 ? (
                <span className="text-[11px] text-espresso/60">+{product.variants.length - 4}</span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 pt-2">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold text-espresso">
              {formatINR(product.sellingPrice)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.sellingPrice ? (
              <span className="text-xs text-espresso/45 line-through">
                {formatINR(product.compareAtPrice)}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={!product.inStock || adding}
            onClick={handleQuickAdd}
            className="inline-flex items-center gap-1.5 rounded-full border border-espresso/20 bg-ivory px-3.5 py-1.5 text-xs font-medium text-espresso transition hover:border-espresso hover:bg-espresso hover:text-ivory disabled:opacity-40"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {adding ? 'Adding...' : 'Quick Add'}
          </button>
        </div>
      </div>
    </div>
  );
}
