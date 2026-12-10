import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Instagram, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, publicFetch, readLocalCache, writeLocalCache } from '../lib/api';
import { ProductCard, ProductSummary } from '../components/ProductCard';

interface HomePayload {
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    productCount: number;
  }>;
  newArrivals: ProductSummary[];
  bestSellers: ProductSummary[];
}

export function HomePage() {
  const { data, isLoading, error } = useQuery<HomePayload>({
    queryKey: ['catalogue-home'],
    queryFn: async () => {
      const pre = (window as any).__RR_HOME_PREFETCH;
      if (pre) {
        delete (window as any).__RR_HOME_PREFETCH;
        const resolved = await pre;
        if (resolved) {
          writeLocalCache('home', resolved);
          return resolved;
        }
      }
      return publicFetch<HomePayload>('/catalogue/home', 'home');
    },
    placeholderData: () => readLocalCache<HomePayload>('home'),
  });

  const [email, setEmail] = useState('');
  const [subMsg, setSubMsg] = useState<string | null>(null);
  const [subErr, setSubErr] = useState<string | null>(null);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubMsg(null);
    setSubErr(null);
    try {
      const res = await apiFetch<{ message: string }>('/catalogue/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email, source: 'homepage' }),
      });
      setSubMsg(res.message);
      setEmail('');
    } catch (err: any) {
      setSubErr(err.message);
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-sand/50">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-8 sm:gap-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="min-w-0 lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-ivory px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-terracotta sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              Make Room for Style
            </span>
            <h1 className="mt-4 font-serif text-4xl font-medium leading-[1.08] text-espresso sm:mt-5 sm:text-5xl lg:text-6xl">
              Style that feels <span className="italic text-terracotta">like you.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-espresso/80 sm:mt-5 sm:text-lg">
              Aesthetic women's hair accessories blending timeless Indian textiles, luminous pearls, and warm contemporary silhouettes designed for everyday grace and festive celebrations.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 sm:mt-8 sm:gap-4">
              <Link to="/shop" className="btn-primary w-full sm:w-auto">
                Shop Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/customise" className="btn-secondary w-full sm:w-auto">
                Explore Customisation
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.12em] text-espresso/65 sm:mt-8 sm:gap-6 sm:text-xs">
              <span>Hand-Finished Craft</span>
              <span>•</span>
              <span>Gentle on Hair</span>
              <span>•</span>
              <span>Custom Bridal & Gift Sets</span>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-espresso/10 bg-white shadow-soft">
              <img
                src="/images/hero-rooproom.jpg"
                alt="ROOPROOM silk scrunchie, pearl hair pins, and terracotta claw clip flat-lay"
                fetchPriority="high"
                decoding="async"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/50 bg-ivory/90 px-5 py-3.5 backdrop-blur-md sm:left-6 sm:right-auto">
                <p className="text-[11px] uppercase tracking-[0.18em] text-terracotta">Debut Collection</p>
                <p className="font-serif text-xl font-medium text-espresso">The Heritage & Everyday Edit</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Shop by Category */}
      <section className="mx-auto max-w-7xl px-3 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end sm:gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-terracotta">Curated Essentials</p>
            <h2 className="mt-1 font-serif text-3xl font-medium text-espresso sm:text-4xl">Shop by Category</h2>
          </div>
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta hover:text-espresso">
            View Full Catalogue <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="aspect-[5/4] animate-pulse rounded-xl bg-sand/70 sm:aspect-[4/5] sm:rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 rounded-2xl border border-terracotta/30 bg-sand/40 p-6 text-sm text-espresso">
            Unable to load boutique catalogue right now. Please ensure the backend server is running.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {data?.categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/shop?category=${cat.slug}`}
                className="group relative overflow-hidden rounded-xl border border-espresso/10 bg-white/80 transition hover:-translate-y-0.5 hover:shadow-soft sm:rounded-2xl"
              >
                <div className="aspect-[5/4] overflow-hidden bg-sand/40 sm:aspect-[4/5]">
                  <img
                    src={cat.imageUrl || '/images/placeholder.svg'}
                    alt={cat.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-3.5 text-center">
                  <h3 className="font-serif text-xl font-medium text-espresso">{cat.name}</h3>
                  <p className="text-xs text-espresso/60">{cat.productCount} designs</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* New Arrivals */}
      <section className="bg-sand/45 py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end sm:gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-terracotta">Fresh from the Atelier</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-espresso sm:text-4xl">New Arrivals</h2>
            </div>
            <Link to="/shop?sort=newest" className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta hover:text-espresso">
              Explore New In <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-5 lg:grid-cols-4 lg:gap-6 [&>*:nth-child(n+5)]:lg:hidden">
            {data?.newArrivals.slice(0, 6).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>

      {/* Best Sellers */}
      <section className="mx-auto max-w-7xl px-3 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end sm:gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-terracotta">Most Loved</p>
            <h2 className="mt-1 font-serif text-3xl font-medium text-espresso sm:text-4xl">Best Sellers</h2>
          </div>
          <Link to="/shop?sort=best_selling" className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta hover:text-espresso">
            Shop Favourites <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-5 lg:grid-cols-4 lg:gap-6 [&>*:nth-child(n+5)]:lg:hidden">
          {data?.bestSellers.slice(0, 6).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* Customise Your Style Promotional Banner */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid items-center gap-6 overflow-hidden rounded-3xl border border-gold/40 bg-espresso p-6 text-ivory sm:gap-8 sm:p-12 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <p className="text-xs uppercase tracking-[0.22em] text-gold">Bespoke Studio</p>
            <h2 className="mt-2 font-serif text-3xl font-medium leading-tight sm:text-5xl">
              Customise Your Style with ROOPROOM
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ivory/80 sm:text-base">
              Designing bridesmaid hampers, matching your silk saree shade, or curating personalised gift boxes? Configure ready-to-buy combinations or submit a custom studio brief for a tailored quotation.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/customise"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-medium text-espresso transition hover:bg-rose sm:w-auto"
              >
                Start Customising <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/customise?mode=request"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-ivory/30 px-6 py-3 text-sm font-medium text-ivory transition hover:bg-ivory/10 sm:w-auto"
              >
                Request Wedding / Bulk Quote
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            {['Matching Bridal Sets', 'Custom Fabric Swatches', 'Handwritten Gift Notes', 'Event Bulk Favours'].map((item) => (
              <div key={item} className="rounded-2xl border border-ivory/15 bg-white/5 p-4">
                <CheckCircle2 className="h-4 w-4 text-gold" />
                <p className="mt-2 text-sm font-medium text-ivory">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Editorial Brand Story */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-espresso/10 shadow-soft">
              <img
                src="/images/story-rooproom.jpg"
                alt="ROOPROOM Indian craft materials, Banarasi silk, brass pins, and gift box"
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-6">
            <p className="text-xs uppercase tracking-[0.2em] text-terracotta">Our Heritage & Craft</p>
            <h2 className="mt-2 font-serif text-4xl font-medium text-espresso">
              Where Indian craft meets effortless everyday styling.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-espresso/80">
              ROOPROOM was born from a simple belief: your daily hair accessories deserve the same warmth and intention as fine jewellery. From Jaipur block-printed cottons and zari brocades to gentle mulberry satins and brushed brass pins, every piece is thoughtfully finished for modern Indian women.
            </p>
            <Link to="/our-story" className="btn-secondary mt-7">
              Read Our Story
            </Link>
          </div>
        </div>
      </section>

      {/* Social Media Inspiration */}
      <section className="bg-sand/50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center">
            <Instagram className="h-6 w-6 text-terracotta" />
            <h2 className="mt-2 font-serif text-4xl font-medium text-espresso">Styled by Our Community</h2>
            <p className="mt-2 max-w-xl text-sm text-espresso/75">
              Tag @rooproom.atelier or join our Creator Collective to earn commissions sharing your favourite hair looks.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { img: '/images/prod-satin-scrunchie.svg', caption: 'Everyday Satin Buns' },
              { img: '/images/prod-traditional-scrunchie.svg', caption: 'Festive Zari Morning' },
              { img: '/images/prod-floral-claw.svg', caption: 'Matte Lotus Updo' },
              { img: '/images/prod-traditional-set.svg', caption: 'Bridesmaid Keepsake' },
            ].map((post) => (
              <Link
                key={post.caption}
                to="/shop"
                className="group relative overflow-hidden rounded-2xl border border-espresso/10 bg-white"
              >
                <img
                  src={post.img}
                  alt={post.caption}
                  loading="lazy"
                  className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-espresso/75 to-transparent p-4 text-ivory">
                  <p className="text-xs font-medium tracking-wide">{post.caption}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Newsletter */}
      <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <p className="text-xs uppercase tracking-[0.2em] text-terracotta">The ROOPROOM Journal</p>
        <h2 className="mt-2 font-serif text-4xl font-medium text-espresso">
          Receive early access to small-batch drops
        </h2>
        <p className="mt-2 text-sm text-espresso/75">
          Seasonal lookbooks, customisation openings, and warm styling notes — never spam.
        </p>
        <form onSubmit={handleSubscribe} className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address"
            className="input-boutique sm:max-w-sm"
          />
          <button type="submit" className="btn-primary">
            Subscribe
          </button>
        </form>
        {subMsg ? <p className="mt-3 text-sm text-terracotta">{subMsg}</p> : null}
        {subErr ? <p className="mt-3 text-sm text-red-700">{subErr}</p> : null}
      </section>
    </div>
  );
}
