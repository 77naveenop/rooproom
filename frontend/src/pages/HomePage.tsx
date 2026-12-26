import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Instagram, CheckCircle2, ShieldCheck, Truck, Gem, ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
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

const FAQ_ITEMS = [
  {
    q: 'Are RoopRoom earrings and accessories skin-friendly & gentle?',
    a: 'Yes! Every piece is thoughtfully finished with smooth edges, lightweight fabrics, and skin-friendly metallic tones made for comfortable everyday and festive wear.',
  },
  {
    q: 'How fast is delivery across India?',
    a: 'Orders dispatch within 24–48 hours from our Jaipur studio and typically arrive within 2–6 business days with free shipping above ₹799.',
  },
  {
    q: 'Can I request custom colours or bridesmaid gift hampers?',
    a: 'Yes, visit our Customise page to mix styles or send a bespoke studio request for weddings, festive gifting, and curated hampers.',
  },
  {
    q: 'What payment methods do you accept?',
    a: 'We support all major UPI apps (Google Pay, PhonePe, Paytm), debit & credit cards, and netbanking through encrypted checkout.',
  },
];

export function HomePage() {
  const queryClient = useQueryClient();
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      import('./ShopPage').catch(() => {});
      import('./ProductDetailPage').catch(() => {});
      queryClient
        .prefetchQuery({
          queryKey: ['shop-products', '', 'all', 'newest', 1],
          queryFn: () =>
            publicFetch('/catalogue/products?sort=newest&page=1&limit=12', 'shop_default'),
        })
        .catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [queryClient]);

  const [email, setEmail] = useState('');
  const [subMsg, setSubMsg] = useState<string | null>(null);
  const [subErr, setSubErr] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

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
      {/* Hero Section: Clean White & Soft Lavender Showcase */}
      <section className="relative overflow-hidden bg-gradient-to-br from-sand via-white to-rose/40">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-8 sm:gap-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:px-8 lg:py-16">
          <div className="min-w-0 lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-terracotta/25 bg-white px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-terracotta shadow-sm sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              Make Room for Your Roop
            </span>
            <h1 className="mt-4 font-serif text-4xl font-medium leading-[1.08] text-espresso sm:mt-5 sm:text-5xl lg:text-6xl">
              Style that feels <span className="italic text-terracotta">effortlessly royal.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-espresso/80 sm:mt-5 sm:text-lg">
              Curated women's earrings, scrunchies, rings & crafted accessories blending modern silhouettes, luminous pearls, and warm gold finishes for everyday elegance.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 sm:mt-8 sm:gap-4">
              <Link to="/shop" className="btn-primary w-full sm:w-auto">
                Shop Collection
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/customise" className="btn-secondary w-full bg-white sm:w-auto">
                Customise Your Style
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.12em] text-espresso/70 sm:mt-8 sm:gap-5 sm:text-xs">
              <span>Hand-Finished Craft</span>
              <span>✦</span>
              <span>Lightweight & Gentle</span>
              <span>✦</span>
              <span>Bridal & Gift Sets</span>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-rose/70 bg-white shadow-soft">
              <img
                src="/images/hero-rooproom.jpg"
                alt="ROOPROOM crafted accessories, pearls, scrunchies and gold finishes"
                fetchPriority="high"
                decoding="async"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-rose/60 bg-white/95 px-5 py-3.5 shadow-card backdrop-blur-md sm:left-6 sm:right-auto">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-terracotta">
                  Signature Edit
                </p>
                <p className="font-serif text-xl font-medium text-espresso">
                  Everyday & Festive Statements
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Lavender Trust Strip (inspired by Laviscart divider strip) */}
      <div className="bg-espresso py-2.5 text-ivory">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 text-[11px] font-medium uppercase tracking-[0.14em] sm:text-xs">
          <span>Freshly Crafted Drops</span>
          <span className="text-gold">✦</span>
          <span>Free Shipping Above ₹799</span>
          <span className="text-gold">✦</span>
          <span>Pan-India Express Delivery</span>
          <span className="text-gold">✦</span>
          <span>Custom Gift Hampers</span>
        </div>
      </div>

      {/* New Arrivals (Crisp White Section) */}
      <section className="mx-auto max-w-7xl bg-white px-3 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end sm:gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="h-px w-8 bg-terracotta" />
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-terracotta">Fresh from the Atelier</p>
            </div>
            <h2 className="mt-1 font-serif text-3xl font-medium text-espresso sm:text-4xl">New Arrivals</h2>
          </div>
          <Link to="/shop?sort=newest" className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta hover:text-espresso">
            View All <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="aspect-[5/4] animate-pulse rounded-xl bg-sand sm:aspect-[4/5]" />
            ))}
          </div>
        ) : error ? (
          <div className="mt-6 rounded-2xl border border-rose bg-sand p-6 text-sm text-espresso">
            Unable to load boutique catalogue right now. Please try again shortly.
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-5 lg:grid-cols-4 lg:gap-6 [&>*:nth-child(n+5)]:lg:hidden">
            {data?.newArrivals.slice(0, 6).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* Best Sellers (Soft Lavender Band) */}
      <section className="border-y border-rose/50 bg-sand py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end sm:gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="h-px w-8 bg-terracotta" />
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-terracotta">Most Loved</p>
              </div>
              <h2 className="mt-1 font-serif text-3xl font-medium text-espresso sm:text-4xl">Our Bestsellers</h2>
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
        </div>
      </section>

      {/* Customise Your Style Promotional Banner (Rich Dark Lavender Gradient) */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid items-center gap-6 overflow-hidden rounded-3xl border border-gold/40 bg-gradient-to-br from-espresso via-[#4C2972] to-terracotta p-6 text-ivory shadow-soft sm:gap-8 sm:p-12 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">Bespoke Studio</p>
            <h2 className="mt-2 font-serif text-3xl font-medium leading-tight sm:text-5xl">
              Customise Your Style with ROOPROOM
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ivory/85 sm:text-base">
              Designing bridesmaid hampers, matching your festive saree shade, or curating personalised gift boxes? Configure combinations or submit a custom studio request.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/customise"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ivory px-6 py-3 text-sm font-semibold text-espresso transition hover:bg-rose sm:w-auto"
              >
                Start Customising <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/customise?mode=request"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-ivory/40 px-6 py-3 text-sm font-medium text-ivory transition hover:bg-white/10 sm:w-auto"
              >
                Request Wedding / Bulk Quote
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            {['Matching Bridal Sets', 'Custom Fabric Swatches', 'Handwritten Gift Notes', 'Event Bulk Favours'].map((item) => (
              <div key={item} className="rounded-2xl border border-ivory/20 bg-white/10 p-4 backdrop-blur-sm">
                <CheckCircle2 className="h-4 w-4 text-gold" />
                <p className="mt-2 text-sm font-medium text-ivory">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* The RoopRoom Promise (50/50 Heritage & Craft Split on Crisp White) */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-rose/60 shadow-soft">
              <img
                src="/images/story-rooproom.jpg"
                alt="ROOPROOM crafted pieces, gold hardware, pearls, and gift packaging"
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-8 bg-terracotta" />
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-terracotta">The RoopRoom Promise</p>
            </div>
            <h2 className="mt-2 font-serif text-4xl font-medium text-espresso">
              Effortless elegance crafted for modern everyday wear.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-espresso/80 sm:text-base">
              From gleaming gold-tone earrings and sculpted rings to silk scrunchies and artisan hair pins, every RoopRoom piece blends comfort, fine detail, and lasting shine.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
              {[
                { icon: Gem, title: 'Curated Designs', desc: 'Minimal, bold & festive pieces' },
                { icon: ShieldCheck, title: 'Fine Craft Finish', desc: 'Thoughtful skin-safe details' },
                { icon: Truck, title: 'Fast Pan-India', desc: 'Dispatched in 24–48 hours' },
                { icon: Sparkles, title: 'Gift-Ready Packs', desc: 'Pretty studio presentation' },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="rounded-2xl border border-rose/60 bg-sand p-3.5">
                  <Icon className="h-4 w-4 text-terracotta" />
                  <p className="mt-1.5 text-sm font-semibold text-espresso">{title}</p>
                  <p className="text-xs text-espresso/70">{desc}</p>
                </div>
              ))}
            </div>
            <Link to="/our-story" className="btn-secondary mt-7">
              Read Our Story
            </Link>
          </div>
        </div>
      </section>

      {/* Social Media Inspiration */}
      <section className="border-y border-rose/50 bg-sand py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center">
            <Instagram className="h-6 w-6 text-terracotta" />
            <h2 className="mt-2 font-serif text-4xl font-medium text-espresso">Styled by Our Community</h2>
            <p className="mt-2 max-w-xl text-sm text-espresso/75">
              Tag @rooproom.atelier or join our Creator Collective to earn commissions sharing your favourite looks.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {[
              { img: '/images/prod-satin-scrunchie.svg', caption: 'Everyday Satin Buns' },
              { img: '/images/prod-traditional-scrunchie.svg', caption: 'Festive Zari Morning' },
              { img: '/images/prod-floral-claw.svg', caption: 'Matte Lotus Updo' },
              { img: '/images/prod-traditional-set.svg', caption: 'Bridesmaid Keepsake' },
            ].map((post) => (
              <Link
                key={post.caption}
                to="/shop"
                className="group relative overflow-hidden rounded-2xl border border-rose/60 bg-white"
              >
                <img
                  src={post.img}
                  alt={post.caption}
                  loading="lazy"
                  className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-espresso/85 to-transparent p-4 text-ivory">
                  <p className="text-xs font-medium tracking-wide">{post.caption}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="text-center">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-terracotta">Need Help?</p>
          <h2 className="mt-1 font-serif text-3xl font-medium text-espresso sm:text-4xl">
            Frequently Asked Questions
          </h2>
        </div>
        <div className="mt-6 space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-xl border border-rose/60 bg-sand/75 transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium text-espresso"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-terracotta transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen ? (
                  <p className="border-t border-rose/50 bg-white px-4 py-3 text-xs leading-relaxed text-espresso/80 sm:text-sm">
                    {item.a}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Newsletter */}
      <section className="border-t border-rose/50 bg-sand/60 px-4 py-14 text-center sm:px-6">
        <div className="mx-auto max-w-3xl">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-terracotta">The ROOPROOM Journal</p>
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
              className="input-boutique rounded-full sm:max-w-sm"
            />
            <button type="submit" className="btn-primary">
              Subscribe
            </button>
          </form>
          {subMsg ? <p className="mt-3 text-sm text-terracotta">{subMsg}</p> : null}
          {subErr ? <p className="mt-3 text-sm text-red-700">{subErr}</p> : null}
        </div>
      </section>
    </div>
  );
}
