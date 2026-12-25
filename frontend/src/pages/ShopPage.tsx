import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useEffect } from 'react';
import { publicFetch, readLocalCache, writeLocalCache } from '../lib/api';
import { ProductCard, ProductSummary } from '../components/ProductCard';

interface ShopResponse {
  items: ProductSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || 'all';
  const sort = searchParams.get('sort') || 'newest';
  const page = Number(searchParams.get('page') || 1);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'all') next.delete(key);
    else next.set(key, val);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const isDefaultShopView = !q && category === 'all' && sort === 'newest' && page === 1;

  const { data, isLoading } = useQuery<ShopResponse>({
    queryKey: ['shop-products', q, category, sort, page],
    queryFn: async () => {
      if (isDefaultShopView) {
        const pre = (window as any).__RR_SHOP_PREFETCH;
        if (pre) {
          delete (window as any).__RR_SHOP_PREFETCH;
          const resolved = await pre;
          if (resolved) {
            writeLocalCache('shop_default', resolved);
            return resolved;
          }
        }
      }
      const params = new URLSearchParams({
        ...(q ? { q } : {}),
        ...(category && category !== 'all' ? { category } : {}),
        sort,
        page: String(page),
        limit: '12',
      });
      return publicFetch(
        `/catalogue/products?${params.toString()}`,
        isDefaultShopView ? 'shop_default' : undefined
      );
    },
    placeholderData: (prev) =>
      prev ?? (isDefaultShopView ? readLocalCache<ShopResponse>('shop_default') : undefined),
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      import('./ProductDetailPage').catch(() => {});
    }, 300);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-3 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-espresso/10 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-terracotta">ROOPROOM Boutique</p>
          <h1 className="mt-1 font-serif text-4xl font-medium text-espresso sm:text-5xl">
            Shop Accessories
          </h1>
          <p className="mt-1 text-sm text-espresso/65">
            Showing {data?.pagination.total ?? 0} curated designs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-espresso/45" />
            <input
              type="text"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Search products..."
              className="input-boutique pl-9 py-2"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="input-boutique w-auto py-2"
          >
            <option value="newest">Newest</option>
            <option value="best_selling">Best Selling</option>
            <option value="popular">Popularity</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="mt-6 sm:mt-8">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="aspect-[5/4] animate-pulse rounded-xl bg-sand/60 sm:aspect-[4/5] sm:rounded-2xl" />
            ))}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="rounded-2xl border border-espresso/10 bg-white/70 p-12 text-center">
            <p className="font-serif text-2xl">No matching accessories found</p>
            <p className="mt-1 text-sm text-espresso/65">Try clearing your search or viewing all items.</p>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="btn-secondary mt-5"
            >
              Show All Accessories
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-4 lg:gap-6">
              {data.items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>

            {data.pagination.totalPages > 1 ? (
              <div className="mt-10 flex items-center justify-center gap-2">
                {Array.from({ length: data.pagination.totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => updateParam('page', String(pg))}
                    className={`h-9 w-9 rounded-full text-sm font-medium ${
                      pg === page
                        ? 'bg-espresso text-ivory'
                        : 'border border-espresso/20 hover:bg-sand'
                    }`}
                  >
                    {pg}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
