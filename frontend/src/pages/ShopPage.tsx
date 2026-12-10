import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { publicFetch, readLocalCache } from '../lib/api';
import { ProductCard, ProductSummary } from '../components/ProductCard';

interface ShopResponse {
  items: ProductSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  facets: { colors: string[] };
}

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || 'all';
  const sort = searchParams.get('sort') || 'newest';
  const color = searchParams.get('color') || '';
  const inStock = searchParams.get('inStock') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const page = Number(searchParams.get('page') || 1);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'all') next.delete(key);
    else next.set(key, val);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const { data: categoriesData } = useQuery<{ categories: Array<{ id: string; name: string; slug: string }> }>({
    queryKey: ['categories'],
    queryFn: () => publicFetch('/catalogue/categories', 'categories'),
    placeholderData: () => readLocalCache('categories'),
  });

  const isDefaultShopView =
    !q && category === 'all' && sort === 'newest' && !color && !inStock && !minPrice && !maxPrice && page === 1;

  const { data, isLoading } = useQuery<ShopResponse>({
    queryKey: ['shop-products', q, category, sort, color, inStock, minPrice, maxPrice, page],
    queryFn: () => {
      const params = new URLSearchParams({
        ...(q ? { q } : {}),
        ...(category && category !== 'all' ? { category } : {}),
        sort,
        ...(color ? { color } : {}),
        ...(inStock ? { inStock } : {}),
        ...(minPrice ? { minPrice } : {}),
        ...(maxPrice ? { maxPrice } : {}),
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

  const FilterPanel = (
    <div className="space-y-6">
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso">Categories</h4>
        <div className="mt-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => updateParam('category', 'all')}
            className={`rounded-lg px-3 py-1.5 text-left text-sm ${
              category === 'all' ? 'bg-espresso text-ivory' : 'hover:bg-sand/70'
            }`}
          >
            All Accessories
          </button>
          {categoriesData?.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => updateParam('category', c.slug)}
              className={`rounded-lg px-3 py-1.5 text-left text-sm ${
                category === c.slug ? 'bg-espresso text-ivory' : 'hover:bg-sand/70'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso">Price Range (₹)</h4>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input
            type="number"
            placeholder="Min"
            value={minPrice}
            onChange={(e) => updateParam('minPrice', e.target.value)}
            className="input-boutique py-1.5 text-xs"
          />
          <input
            type="number"
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => updateParam('maxPrice', e.target.value)}
            className="input-boutique py-1.5 text-xs"
          />
        </div>
      </div>

      <div>
        <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso">Colour</h4>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => updateParam('color', '')}
            className={`rounded-full border px-3 py-1 text-xs ${
              !color ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/20'
            }`}
          >
            Any
          </button>
          {(data?.facets.colors || []).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => updateParam('color', c === color ? '' : c)}
              className={`rounded-full border px-3 py-1 text-xs ${
                color === c ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/20'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={inStock === 'true'}
            onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-espresso/30 accent-terracotta"
          />
          In stock only
        </label>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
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

          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="btn-secondary py-2 px-4 lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <aside className="hidden min-w-0 lg:col-span-3 lg:block">{FilterPanel}</aside>

        <div className="min-w-0 lg:col-span-9">
          {isLoading ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3 lg:gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="aspect-[5/4] animate-pulse rounded-xl bg-sand/60 sm:aspect-[4/5] sm:rounded-2xl" />
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="rounded-2xl border border-espresso/10 bg-white/70 p-12 text-center">
              <p className="font-serif text-2xl">No matching accessories found</p>
              <p className="mt-1 text-sm text-espresso/65">Try clearing a filter or searching another keyword.</p>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="btn-secondary mt-5"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3 lg:gap-6">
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

      {mobileFilterOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-espresso/40" onClick={() => setMobileFilterOpen(false)} />
          <div className="relative w-80 overflow-y-auto bg-ivory p-6">
            <div className="mb-5 flex items-center justify-between border-b border-espresso/10 pb-3">
              <h3 className="font-serif text-2xl">Filter Accessories</h3>
              <button onClick={() => setMobileFilterOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      ) : null}
    </div>
  );
}
