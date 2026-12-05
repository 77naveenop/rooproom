import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Warehouse,
  ShoppingCart,
  CreditCard,
  Users,
  Sparkles,
  Share2,
  Megaphone,
  Globe,
  Truck,
  Star,
  BarChart3,
  Bell,
  Settings,
  Shield,
  ArrowLeft,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/custom-requests', label: 'Customisation Requests', icon: Sparkles },
  { to: '/admin/affiliates', label: 'Affiliates & Creators', icon: Share2 },
  { to: '/admin/marketing', label: 'Marketing & Coupons', icon: Megaphone },
  { to: '/admin/channels', label: 'Sales Channels', icon: Globe },
  { to: '/admin/shipping', label: 'Shipping', icon: Truck },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/staff', label: 'User & Staff Management', icon: Shield },
];

export function AdminLayout() {
  const { user, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-ivory">Verifying admin access...</div>;
  }

  if (!user || !user.isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ivory px-4 text-center">
        <h1 className="font-serif text-4xl font-medium">Admin Access Required</h1>
        <p className="mt-2 text-sm text-espresso/75">Please sign in with an authorised ROOPROOM business account.</p>
        <div className="mt-6 flex gap-3">
          <Link to="/login" className="btn-primary">Sign In</Link>
          <Link to="/" className="btn-secondary">Back to Storefront</Link>
        </div>
      </div>
    );
  }

  const SidebarContent = (
    <div className="flex h-full flex-col bg-espresso text-ivory">
      <div className="flex items-center justify-between border-b border-ivory/10 px-5 py-4">
        <div>
          <img
            src="/images/rooproom-logo-badge.png"
            alt="RoopRoom — Make Room for Your Roop."
            className="h-11 w-auto rounded-lg object-contain shadow-sm ring-1 ring-gold/30"
          />
          <p className="mt-1.5 text-[10px] uppercase tracking-widest text-gold">Business Control</p>
        </div>
        <button onClick={() => setSidebarOpen(false)} className="lg:hidden">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'bg-terracotta text-ivory shadow-sm'
                    : 'text-ivory/75 hover:bg-white/10 hover:text-ivory'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-ivory/10 p-4">
        <p className="truncate text-xs font-medium">{user.name}</p>
        <p className="truncate text-[11px] text-ivory/60">{user.roles.join(', ')}</p>
        <Link
          to="/"
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-ivory/20 py-1.5 text-xs hover:bg-white/10"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> View Storefront
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-ivory text-espresso">
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-64">{SidebarContent}</div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="flex items-center justify-between border-b border-espresso/10 bg-white/80 px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="rounded-lg p-1.5 hover:bg-sand lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs uppercase tracking-[0.18em] text-terracotta font-semibold">
              ROOPROOM Omnichannel Admin
            </span>
          </div>
          <Link to="/" className="text-xs font-medium text-espresso/70 hover:text-terracotta">
            Storefront ↗
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
