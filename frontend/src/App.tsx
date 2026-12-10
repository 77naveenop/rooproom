import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { Layout } from './components/Layout';
import { captureRefFromUrl } from './lib/api';
import { HomePage } from './pages/HomePage';

function lazyNamed<T extends Record<string, any>>(
  loader: () => Promise<T>,
  exportName: keyof T
) {
  return lazy(() => loader().then((m) => ({ default: m[exportName] as ComponentType<any> })));
}

// Route-level code splitting keeps the initial storefront bundle fast
const ShopPage = lazyNamed(() => import('./pages/ShopPage'), 'ShopPage');
const ProductDetailPage = lazyNamed(() => import('./pages/ProductDetailPage'), 'ProductDetailPage');
const CustomisePage = lazyNamed(() => import('./pages/CustomisePage'), 'CustomisePage');
const CartPage = lazyNamed(() => import('./pages/CartPage'), 'CartPage');
const CheckoutPage = lazyNamed(() => import('./pages/CheckoutPage'), 'CheckoutPage');
const PaymentGatewayPage = lazyNamed(() => import('./pages/PaymentGatewayPage'), 'PaymentGatewayPage');
const OrderConfirmedPage = lazyNamed(() => import('./pages/OrderConfirmedPage'), 'OrderConfirmedPage');
const AccountPage = lazyNamed(() => import('./pages/AccountPage'), 'AccountPage');
const LoginPage = lazyNamed(() => import('./pages/AuthPages'), 'LoginPage');
const RegisterPage = lazyNamed(() => import('./pages/AuthPages'), 'RegisterPage');
const AffiliatePage = lazyNamed(() => import('./pages/AffiliatePage'), 'AffiliatePage');
const CollectionsPage = lazyNamed(() => import('./pages/StaticPages'), 'CollectionsPage');
const OurStoryPage = lazyNamed(() => import('./pages/StaticPages'), 'OurStoryPage');
const PolicyPage = lazyNamed(() => import('./pages/StaticPages'), 'PolicyPage');

// Admin bundle split completely away from storefront shoppers
const AdminLayout = lazyNamed(() => import('./pages/admin/AdminLayout'), 'AdminLayout');
const AdminDashboardPage = lazyNamed(() => import('./pages/admin/AdminDashboardPage'), 'AdminDashboardPage');
const AdminProductsPage = lazyNamed(() => import('./pages/admin/AdminCataloguePages'), 'AdminProductsPage');
const AdminCategoriesPage = lazyNamed(() => import('./pages/admin/AdminCataloguePages'), 'AdminCategoriesPage');
const AdminInventoryPage = lazyNamed(() => import('./pages/admin/AdminCataloguePages'), 'AdminInventoryPage');
const AdminOrdersPage = lazyNamed(() => import('./pages/admin/AdminOperationsPages'), 'AdminOrdersPage');
const AdminPaymentsPage = lazyNamed(() => import('./pages/admin/AdminOperationsPages'), 'AdminPaymentsPage');
const AdminCustomersPage = lazyNamed(() => import('./pages/admin/AdminOperationsPages'), 'AdminCustomersPage');
const AdminCustomRequestsPage = lazyNamed(() => import('./pages/admin/AdminOperationsPages'), 'AdminCustomRequestsPage');
const AdminReviewsPage = lazyNamed(() => import('./pages/admin/AdminOperationsPages'), 'AdminReviewsPage');
const AdminReportsPage = lazyNamed(() => import('./pages/admin/AdminOperationsPages'), 'AdminReportsPage');
const AdminAffiliatesPage = lazyNamed(() => import('./pages/admin/AdminGrowthPages'), 'AdminAffiliatesPage');
const AdminMarketingPage = lazyNamed(() => import('./pages/admin/AdminGrowthPages'), 'AdminMarketingPage');
const AdminChannelsPage = lazyNamed(() => import('./pages/admin/AdminGrowthPages'), 'AdminChannelsPage');
const AdminNotificationsPage = lazyNamed(() => import('./pages/admin/AdminGrowthPages'), 'AdminNotificationsPage');
const AdminSettingsPage = lazyNamed(() => import('./pages/admin/AdminGrowthPages'), 'AdminSettingsPage');
const AdminStaffPage = lazyNamed(() => import('./pages/admin/AdminGrowthPages'), 'AdminStaffPage');

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

function PageLoader() {
  return (
    <div className="mx-auto flex min-h-[45vh] max-w-7xl items-center justify-center px-4 text-sm text-espresso/65">
      Loading...
    </div>
  );
}

function RouteListener() {
  const { search, pathname } = useLocation();
  useEffect(() => {
    captureRefFromUrl();
    window.scrollTo(0, 0);
  }, [search, pathname]);
  return null;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <BrowserRouter>
            <RouteListener />
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* Admin Panel */}
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="products" element={<AdminProductsPage />} />
                  <Route path="categories" element={<AdminCategoriesPage />} />
                  <Route path="inventory" element={<AdminInventoryPage />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                  <Route path="shipping" element={<AdminOrdersPage />} />
                  <Route path="payments" element={<AdminPaymentsPage />} />
                  <Route path="customers" element={<AdminCustomersPage />} />
                  <Route path="custom-requests" element={<AdminCustomRequestsPage />} />
                  <Route path="affiliates" element={<AdminAffiliatesPage />} />
                  <Route path="marketing" element={<AdminMarketingPage />} />
                  <Route path="channels" element={<AdminChannelsPage />} />
                  <Route path="reviews" element={<AdminReviewsPage />} />
                  <Route path="reports" element={<AdminReportsPage />} />
                  <Route path="notifications" element={<AdminNotificationsPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                  <Route path="staff" element={<AdminStaffPage />} />
                </Route>

                {/* Customer Storefront */}
                <Route
                  path="*"
                  element={
                    <Layout>
                      <Suspense fallback={<PageLoader />}>
                        <Routes>
                          <Route path="/" element={<HomePage />} />
                          <Route path="/shop" element={<ShopPage />} />
                          <Route path="/collections" element={<CollectionsPage />} />
                          <Route path="/collections/:slug" element={<ShopPage />} />
                          <Route path="/products/:slug" element={<ProductDetailPage />} />
                          <Route path="/customise" element={<CustomisePage />} />
                          <Route path="/our-story" element={<OurStoryPage />} />
                          <Route path="/cart" element={<CartPage />} />
                          <Route path="/checkout" element={<CheckoutPage />} />
                          <Route path="/pay/:orderNumber" element={<PaymentGatewayPage />} />
                          <Route path="/order-confirmed/:orderNumber" element={<OrderConfirmedPage />} />
                          <Route path="/account" element={<AccountPage />} />
                          <Route path="/login" element={<LoginPage />} />
                          <Route path="/register" element={<RegisterPage />} />
                          <Route path="/affiliate" element={<AffiliatePage />} />
                          <Route path="/affiliate/dashboard" element={<AffiliatePage />} />
                          <Route path="/policies/:type" element={<PolicyPage />} />
                        </Routes>
                      </Suspense>
                    </Layout>
                  }
                />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
