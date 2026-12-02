import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [consentGiven, setConsentGiven] = useState(
    () => localStorage.getItem('rooproom_cookie_consent') !== null
  );
  const navigate = useNavigate();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    navigate(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm tracking-wide transition-colors ${
      isActive ? 'text-terracotta font-semibold' : 'text-espresso/80 hover:text-espresso'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-ivory text-espresso">
      {/* 1. Announcement Bar */}
      <div className="bg-espresso px-4 py-2 text-center text-xs tracking-[0.12em] text-ivory/95">
        <span>NEW Utsav Heritage Edit • Free Pan-India Shipping above ₹799 • Use </span>
        <span className="font-semibold text-gold">WELCOME10</span>
        <span> for 10% off</span>
      </div>

      {/* 2. Header */}
      <header className="sticky top-0 z-40 border-b border-espresso/10 bg-ivory/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-espresso lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="flex items-center gap-2">
              <span className="font-serif text-2xl font-semibold tracking-[0.18em] text-espresso sm:text-3xl">
                ROOPROOM
              </span>
            </Link>
          </div>

          <nav className="hidden items-center gap-7 lg:flex">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/shop" className={navLinkClass}>
              Shop
            </NavLink>
            <NavLink to="/collections" className={navLinkClass}>
              Collections
            </NavLink>
            <NavLink to="/customise" className={navLinkClass}>
              Customise
            </NavLink>
            <NavLink to="/our-story" className={navLinkClass}>
              Our Story
            </NavLink>
            <NavLink to="/affiliate" className={navLinkClass}>
              Creators
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {user?.isAdmin ? (
              <Link
                to="/admin"
                className="hidden items-center gap-1.5 rounded-full border border-terracotta/40 bg-sand/70 px-3 py-1.5 text-xs font-medium text-espresso transition hover:bg-terracotta hover:text-ivory sm:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin
              </Link>
            ) : null}

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search accessories"
              className="flex h-10 w-10 items-center justify-center rounded-full text-espresso/80 transition hover:bg-sand/70"
            >
              <Search className="h-4.5 w-4.5" />
            </button>

            <Link
              to={user ? '/account' : '/login'}
              aria-label="Account"
              className="flex h-10 w-10 items-center justify-center rounded-full text-espresso/80 transition hover:bg-sand/70"
            >
              <User className="h-4.5 w-4.5" />
            </Link>

            <Link
              to={user ? '/account?tab=wishlist' : '/login'}
              aria-label="Wishlist"
              className="hidden h-10 w-10 items-center justify-center rounded-full text-espresso/80 transition hover:bg-sand/70 sm:flex"
            >
              <Heart className="h-4.5 w-4.5" />
            </Link>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Shopping bag"
              className="relative flex h-10 items-center gap-1.5 rounded-full border border-espresso/15 bg-white px-3.5 text-sm font-medium text-espresso transition hover:border-terracotta"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Bag</span>
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-terracotta px-1.5 text-[11px] font-semibold text-ivory">
                {cart?.summary.itemCount || 0}
              </span>
            </button>
          </div>
        </div>

        {/* Inline Search Drawer */}
        {searchOpen ? (
          <div className="border-t border-espresso/10 bg-sand/40 px-4 py-3">
            <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scrunchies, pearl hair pins, claw clips, gift sets..."
                className="input-boutique"
                autoFocus
              />
              <button type="submit" className="btn-primary py-2">
                Search
              </button>
            </form>
          </div>
        ) : null}
      </header>

      {/* Mobile Menu */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-espresso/40 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative flex w-72 flex-col bg-ivory p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-espresso/10 pb-4">
              <span className="font-serif text-2xl font-semibold tracking-[0.15em]">ROOPROOM</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-6 flex flex-col gap-4">
              {[
                ['Home', '/'],
                ['Shop All', '/shop'],
                ['Collections', '/collections'],
                ['Customise Your Style', '/customise'],
                ['Our Story', '/our-story'],
                ['Creators & Affiliates', '/affiliate'],
                ['My Account', user ? '/account' : '/login'],
              ].map(([label, to]) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-base font-medium text-espresso hover:text-terracotta"
                >
                  {label}
                </Link>
              ))}
              {user?.isAdmin ? (
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="mt-2 rounded-xl bg-espresso px-4 py-2.5 text-center text-sm font-medium text-ivory"
                >
                  Open Admin Panel
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="mt-20 border-t border-espresso/10 bg-sand/70">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <p className="font-serif text-2xl font-semibold tracking-[0.16em] text-espresso">ROOPROOM</p>
            <p className="mt-2 text-xs uppercase tracking-[0.18em] text-terracotta">Make Room for Style.</p>
            <p className="mt-4 text-sm leading-relaxed text-espresso/75">
              Contemporary women's hair accessories woven with Indian heritage motifs, warm textures, and everyday comfort.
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
            <div className="mt-4 flex gap-3 text-xs font-medium">
              <a href="https://instagram.com" target="_blank" rel="noreferrer" className="rounded-full border border-espresso/20 px-3.5 py-1.5 hover:bg-espresso hover:text-ivory">
                Instagram
              </a>
              <a href="https://facebook.com" target="_blank" rel="noreferrer" className="rounded-full border border-espresso/20 px-3.5 py-1.5 hover:bg-espresso hover:text-ivory">
                Facebook
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-espresso/10 px-4 py-5 text-center text-xs text-espresso/60">
          © {new Date().getFullYear()} ROOPROOM. Style that feels like you. All catalogue seed entries are clearly labelled sample data until updated in Admin.
        </div>
      </footer>

      {/* Shopping Bag Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-espresso/40 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-ivory shadow-2xl">
            <div className="flex items-center justify-between border-b border-espresso/10 px-6 py-4">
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

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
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
                  <div key={item.id} className="flex gap-4 rounded-2xl border border-espresso/10 bg-white/80 p-3">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-24 w-20 rounded-xl object-cover bg-sand/40"
                    />
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/products/${item.slug}`}
                            onClick={() => setDrawerOpen(false)}
                            className="font-serif text-lg font-medium leading-tight hover:text-terracotta"
                          >
                            {item.name}
                          </Link>
                          <button
                            onClick={() => removeItem(item.id)}
                            aria-label="Remove item"
                            className="text-espresso/40 hover:text-terracotta"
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
              <div className="border-t border-espresso/10 bg-white/90 px-6 py-5">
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
