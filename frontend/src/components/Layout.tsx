import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  LogIn,
  X,
  Plus,
  Minus,
  Trash2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR } from '../lib/api';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { cart, drawerOpen, setDrawerOpen, updateQuantity, removeItem } = useCart();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [consentGiven, setConsentGiven] = useState(
    () => localStorage.getItem('rooproom_cookie_consent') !== null
  );
  const navigate = useNavigate();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-xs uppercase tracking-[0.08em] transition-colors pb-0.5 ${
      isActive
        ? 'text-gold font-semibold border-b border-gold'
        : 'text-ivory/85 hover:text-ivory'
    }`;

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-ivory text-espresso">
      {/* 1. Announcement Bar */}
      <div className="border-b border-rose/50 bg-sand px-3 py-1.5 text-center text-[11px] font-medium leading-snug tracking-[0.06em] text-espresso sm:text-xs sm:tracking-[0.1em]">
        <span>Complimentary Pan-India Shipping above ₹799 • Handcrafted Anti-Tarnish & Boutique Accessories</span>
      </div>

      {/* 2. Sticky Header: Dark Lavender Navbar + Soft Lavender Search Bar */}
      <header className="sticky top-0 z-40 shadow-sm">
        {/* Top Navbar: Dark Lavender bar with crisp white controls & centered gold logo */}
        <div className="bg-espresso text-ivory">
          <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2.5 sm:px-6 lg:px-8">
            {/* Left Zone */}
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Shopping bag"
                className="relative flex h-9 items-center gap-1.5 rounded-full border border-ivory/25 bg-white/10 px-2.5 text-xs font-medium text-ivory transition hover:bg-white/20 sm:px-3.5"
              >
                <ShoppingBag className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Bag</span>
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ivory px-1 text-[10px] font-bold text-espresso">
                  {cart?.summary.itemCount || 0}
                </span>
              </button>

              <nav className="hidden items-center gap-5 lg:flex">
                <NavLink
                  to="/shop"
                  onMouseEnter={() => { import('../pages/ShopPage').catch(() => {}); }}
                  className={navLinkClass}
                >
                  Shop
                </NavLink>
                <NavLink
                  to="/collections"
                  onMouseEnter={() => { import('../pages/StaticPages').catch(() => {}); }}
                  className={navLinkClass}
                >
                  Collections
                </NavLink>
                <NavLink
                  to="/customise"
                  onMouseEnter={() => { import('../pages/CustomisePage').catch(() => {}); }}
                  className={navLinkClass}
                >
                  Customise
                </NavLink>
              </nav>
            </div>

            {/* Center Zone: Brand Logo */}
            <div className="flex justify-center">
              <Link to="/" className="flex items-center">
                <img
                  src="/images/rooproom-logo-gold.png"
                  alt="RoopRoom — Make Room for Your Roop."
                  className="h-9 w-auto max-w-[155px] object-contain sm:h-11 sm:max-w-[215px]"
                />
              </Link>
            </div>

            {/* Right Zone: Login/Register Icon + Sidebar Toggle */}
            <div className="flex items-center justify-end gap-1.5 sm:gap-2.5">
              {user?.isAdmin ? (
                <Link
                  to="/admin"
                  className="hidden items-center gap-1 rounded-full border border-gold/50 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-ivory transition hover:bg-gold hover:text-espresso md:inline-flex"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin
                </Link>
              ) : null}

              <Link
                to={user ? '/account?tab=wishlist' : '/login'}
                aria-label="Wishlist"
                className="hidden h-9 w-9 items-center justify-center rounded-full text-ivory/90 transition hover:bg-white/15 sm:flex"
              >
                <Heart className="h-4 w-4" />
              </Link>

              <Link
                to={user ? '/account' : '/login'}
                aria-label={user ? 'My Account' : 'Login or Register'}
                title={user ? `Account (${user.name})` : 'Login / Register'}
                className="flex h-9 items-center gap-1.5 rounded-full bg-ivory px-2.5 text-xs font-medium text-espresso transition hover:bg-rose sm:px-3.5"
              >
                {user ? <User className="h-4 w-4 shrink-0" /> : <LogIn className="h-4 w-4 shrink-0" />}
                <span className="hidden md:inline">{user ? 'Account' : 'Login / Register'}</span>
              </Link>

              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation sidebar"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-ivory/25 bg-white/10 text-ivory transition hover:bg-white/20"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Search Bar directly below Navbar */}
        <div className="border-b border-rose/60 bg-sand/95 px-3 py-2 backdrop-blur-md sm:px-6 lg:px-8">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-3xl items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-espresso/45" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search earrings, scrunchies, rings, hair pins, gift sets..."
                className="w-full min-w-0 rounded-full border border-espresso/15 bg-white py-1.5 pl-9 pr-4 text-xs text-espresso placeholder:text-espresso/45 focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta sm:py-2 sm:text-sm"
              />
            </div>
            <button
              type="submit"
              className="shrink-0 rounded-full bg-espresso px-4 py-1.5 text-xs font-medium text-ivory transition hover:bg-terracotta sm:px-5 sm:py-2"
            >
              Search
            </button>
          </form>
        </div>
      </header>

      {/* Right Slide-Over Navigation Sidebar */}
      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-espresso/40 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col bg-ivory p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-espresso/10 pb-4">
              <Link
                to="/"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center rounded-lg bg-espresso px-3 py-1.5 shadow-sm"
              >
                <img
                  src="/images/rooproom-logo-gold.png"
                  alt="RoopRoom"
                  className="h-8 w-auto max-w-[165px] object-contain"
                />
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="rounded-full p-1.5 hover:bg-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-6 flex flex-1 flex-col gap-3 overflow-y-auto">
              {[
                ['Home', '/'],
                ['Shop All Accessories', '/shop'],
                ['Curated Collections', '/collections'],
                ['Customise Your Style', '/customise'],
                ['Our Story', '/our-story'],
                ['Creators & Affiliates', '/affiliate'],
                ['Wishlist', user ? '/account?tab=wishlist' : '/login'],
                ['Shopping Bag', '/cart'],
              ].map(([label, to]) => (
                <Link
                  key={to + label}
                  to={to}
                  onClick={() => setSidebarOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-espresso transition hover:bg-sand/70 hover:text-terracotta"
                >
                  {label}
                </Link>
              ))}

              <div className="my-2 border-t border-espresso/10 pt-3">
                {user ? (
                  <Link
                    to="/account"
                    onClick={() => setSidebarOpen(false)}
                    className="block rounded-xl bg-sand/70 px-3 py-2.5 text-sm font-medium text-espresso"
                  >
                    My Account ({user.name})
                  </Link>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/login"
                      onClick={() => setSidebarOpen(false)}
                      className="btn-primary py-2 px-3 text-center text-xs"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setSidebarOpen(false)}
                      className="btn-secondary py-2 px-3 text-center text-xs"
                    >
                      Register
                    </Link>
                  </div>
                )}
              </div>

              {user?.isAdmin ? (
                <Link
                  to="/admin"
                  onClick={() => setSidebarOpen(false)}
                  className="mt-1 rounded-xl bg-espresso px-4 py-2.5 text-center text-xs font-medium text-ivory"
                >
                  Open Admin Dashboard
                </Link>
              ) : null}
            </nav>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <main className="min-w-0 flex-1">{children}</main>

      {/* Footer */}
      <footer className="mt-16 border-t border-rose/60 bg-sand">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:gap-10 lg:px-8 lg:py-14">
          <div>
            <Link to="/" className="inline-flex rounded-xl bg-espresso px-4 py-2.5 shadow-sm ring-1 ring-gold/30">
              <img
                src="/images/rooproom-logo-gold.png"
                alt="RoopRoom — Make Room for Your Roop."
                className="h-10 w-auto max-w-[205px] object-contain"
              />
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-espresso/80">
              Contemporary women's hair & lifestyle accessories blending timeless Indian elegance, warm gold finishes, and everyday comfort.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso">Boutique</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-espresso/80">
              <li><Link to="/shop" className="hover:text-terracotta">Shop All Accessories</Link></li>
              <li><Link to="/collections" className="hover:text-terracotta">Curated Collections</Link></li>
              <li><Link to="/customise" className="hover:text-terracotta">Customise Your Style</Link></li>
              <li><Link to="/our-story" className="hover:text-terracotta">Our Story</Link></li>
              <li><Link to="/affiliate" className="hover:text-terracotta">Creator & Affiliate Program</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso">Customer Care</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-espresso/80">
              <li><Link to="/policies/shipping" className="hover:text-terracotta">Shipping Policy</Link></li>
              <li><Link to="/policies/returns" className="hover:text-terracotta">Return & Refund Policy</Link></li>
              <li><Link to="/policies/privacy" className="hover:text-terracotta">Privacy Policy</Link></li>
              <li><Link to="/policies/terms" className="hover:text-terracotta">Terms & Conditions</Link></li>
              <li><Link to="/policies/contact" className="hover:text-terracotta">Contact Support</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso">Connect</h4>
            <p className="mt-4 text-sm text-espresso/80">Jaipur Studio • Pan-India Delivery</p>
            <p className="mt-1 text-sm text-espresso/75">care@rooproom.com</p>
            <div className="mt-4 flex flex-wrap gap-3 text-xs font-medium">
              <a href="https://instagram.com" target="_blank" rel="noreferrer" className="rounded-full border border-espresso/15 bg-white px-4 py-1.5 text-espresso shadow-sm transition hover:bg-espresso hover:text-ivory">
                Instagram
              </a>
              <a href="https://facebook.com" target="_blank" rel="noreferrer" className="rounded-full border border-espresso/15 bg-white px-4 py-1.5 text-espresso shadow-sm transition hover:bg-espresso hover:text-ivory">
                Facebook
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-rose/50 bg-espresso px-4 py-4 text-center text-xs text-ivory/85">
          © {new Date().getFullYear()} ROOPROOM. Style that feels like you.
        </div>
      </footer>

      {/* Shopping Bag Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-espresso/40 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-ivory shadow-2xl">
            <div className="flex items-center justify-between border-b border-espresso/10 px-5 py-4 sm:px-6">
              <div>
                <h3 className="font-serif text-2xl font-medium">Your Shopping Bag</h3>
                <p className="text-xs text-espresso/60">
                  {cart?.summary.subtotal && cart.summary.subtotal >= 799
                    ? 'You unlocked complimentary Pan-India shipping!'
                    : `Add ${formatINR(Math.max(0, 799 - (cart?.summary.subtotal || 0)))} more for free shipping`}
                </p>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="rounded-full p-2 hover:bg-sand">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
              {!cart || cart.items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Sparkles className="h-10 w-10 text-gold" />
                  <p className="mt-3 font-serif text-2xl">Your bag is waiting</p>
                  <p className="mt-1 text-sm text-espresso/65">Explore scrunchies, pearl pins, and curated gift sets.</p>
                  <Link to="/shop" onClick={() => setDrawerOpen(false)} className="btn-primary mt-5">
                    Browse Boutique
                  </Link>
                </div>
              ) : (
                cart.items.map((item) => (
                  <div key={item.id} className="flex gap-3.5 rounded-2xl border border-espresso/10 bg-white/80 p-3">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-20 w-16 shrink-0 rounded-xl bg-sand/40 object-cover sm:h-24 sm:w-20"
                    />
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/products/${item.slug}`}
                            onClick={() => setDrawerOpen(false)}
                            className="truncate font-serif text-lg font-medium leading-tight hover:text-terracotta"
                          >
                            {item.name}
                          </Link>
                          <button
                            onClick={() => removeItem(item.id)}
                            aria-label="Remove item"
                            className="shrink-0 text-espresso/40 hover:text-terracotta"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {item.variantTitle ? (
                          <p className="text-xs text-espresso/60">{item.variantTitle}</p>
                        ) : null}
                        {item.customisation ? (
                          <p className="mt-0.5 text-[11px] text-terracotta">
                            Custom: {item.customisation.fabric} • {item.customisation.colour}
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-full border border-espresso/15 bg-ivory">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="p-1.5 text-espresso/75 hover:text-espresso"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-2.5 text-xs font-medium">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="p-1.5 text-espresso/75 hover:text-espresso"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold">{formatINR(item.lineTotal)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart && cart.items.length > 0 ? (
              <div className="border-t border-espresso/10 bg-white/90 px-5 py-5 sm:px-6">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-espresso/75">
                    <span>Subtotal</span>
                    <span>{formatINR(cart.summary.subtotal)}</span>
                  </div>
                  {cart.summary.discountAmount > 0 ? (
                    <div className="flex justify-between text-terracotta">
                      <span>Discount ({cart.couponCode})</span>
                      <span>-{formatINR(cart.summary.discountAmount)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-espresso/75">
                    <span>Shipping</span>
                    <span>{cart.summary.shippingCharge === 0 ? 'FREE' : formatINR(cart.summary.shippingCharge)}</span>
                  </div>
                  <div className="flex justify-between border-t border-espresso/10 pt-2 text-base font-semibold">
                    <span>Total</span>
                    <span>{formatINR(cart.summary.totalAmount)}</span>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Link
                    to="/cart"
                    onClick={() => setDrawerOpen(false)}
                    className="btn-secondary w-full py-2.5 text-center"
                  >
                    View Bag
                  </Link>
                  <Link
                    to="/checkout"
                    onClick={() => setDrawerOpen(false)}
                    className="btn-primary w-full py-2.5 text-center"
                  >
                    Checkout
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Consent Notice */}
      {!consentGiven ? (
        <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto flex max-w-3xl flex-col items-start justify-between gap-3 rounded-2xl border border-espresso/15 bg-espresso p-4 text-xs text-ivory shadow-xl sm:flex-row sm:items-center">
          <p className="leading-relaxed text-ivory/90">
            ROOPROOM uses essential cookies for your shopping bag and first-party referral attribution. Analytics scripts load only with your consent.
          </p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('rooproom_cookie_consent', 'essential');
                setConsentGiven(true);
              }}
              className="rounded-full border border-ivory/30 px-3.5 py-1.5 text-ivory hover:bg-ivory/10"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('rooproom_cookie_consent', 'all');
                setConsentGiven(true);
              }}
              className="rounded-full bg-gold px-4 py-1.5 font-medium text-espresso hover:bg-rose"
            >
              Accept All
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
