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

  const savings =
    product.compareAtPrice && product.compareAtPrice > product.sellingPrice
      ? Math.round(product.compareAtPrice - product.sellingPrice)
      : 0;

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-rose/60 bg-white shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-terracotta/40 hover:shadow-soft">
      <Link to={`/products/${product.slug}`} className="relative aspect-[5/4] overflow-hidden bg-sand sm:aspect-[4/5]">
        <img
          src={imgUrl}
          alt={product.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute left-0 top-2 flex flex-col gap-1 sm:top-2.5">
          {product.discountPercent && product.discountPercent > 0 ? (
            <span className="rounded-r-full bg-gradient-to-r from-espresso via-terracotta to-terracotta/85 pl-2 pr-3 py-0.5 text-[9px] font-semibold italic tracking-wide text-ivory shadow-sm sm:pl-2.5 sm:pr-3.5 sm:text-[11px]">
              {product.discountPercent}% OFF
            </span>
          ) : null}
          {!product.inStock ? (
            <span className="rounded-r-full bg-espresso/90 pl-2 pr-3 py-0.5 text-[9px] font-medium text-ivory sm:pl-2.5 sm:pr-3.5 sm:text-[11px]">
              Sold Out
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleWishlist}
          aria-label="Save to wishlist"
          className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-espresso shadow-sm transition hover:bg-rose/40 sm:bottom-2.5 sm:right-2.5 sm:h-8 sm:w-8"
        >
          <Heart className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${wishlisted ? 'fill-terracotta text-terracotta' : ''}`} />
        </button>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-2 sm:p-3.5">
        <div>
          {product.category ? (
            <p className="truncate text-[9px] uppercase tracking-[0.12em] text-terracotta sm:text-[10px] sm:tracking-[0.14em]">
              {product.category.name}
            </p>
          ) : null}
          <Link
            to={`/products/${product.slug}`}
            className="mt-0.5 block text-xs font-medium leading-snug text-espresso line-clamp-1 transition group-hover:text-terracotta sm:mt-1 sm:font-serif sm:text-lg"
          >
            {product.name}
          </Link>

          {product.variants.length > 0 ? (
            <div className="mt-1 flex items-center gap-1 sm:mt-1.5 sm:gap-1.5">
              {product.variants.slice(0, 4).map((v) => (
                <span
                  key={v.id}
                  title={v.colorName}
                  className="h-2.5 w-2.5 rounded-full border border-espresso/20 sm:h-3 sm:w-3"
                  style={{ backgroundColor: v.colorHex || '#DFCFF3' }}
                />
              ))}
              {product.variants.length > 4 ? (
                <span className="text-[9px] text-espresso/60 sm:text-[11px]">+{product.variants.length - 4}</span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="mt-1.5 space-y-1.5 sm:mt-3 sm:space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {savings > 0 ? (
              <span className="rounded bg-espresso px-1.5 py-0.5 text-[9px] font-semibold text-ivory sm:text-[10px]">
                Save ₹{savings}
              </span>
            ) : null}
            {product.compareAtPrice && product.compareAtPrice > product.sellingPrice ? (
              <span className="text-[10px] text-espresso/45 line-through decoration-red-500/80 sm:text-xs">
                {formatINR(product.compareAtPrice)}
              </span>
            ) : null}
            <span className="text-xs font-bold text-espresso sm:text-base">
              {formatINR(product.sellingPrice)}
            </span>
          </div>

          <button
            type="button"
            disabled={!product.inStock || adding}
            onClick={handleQuickAdd}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-espresso px-2 py-1.5 text-[11px] font-medium tracking-wide text-ivory transition hover:bg-terracotta disabled:opacity-45 sm:py-2 sm:text-xs"
          >
            <ShoppingBag className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            <span>{!product.inStock ? 'Sold Out' : adding ? 'Adding...' : 'Add To Bag'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
