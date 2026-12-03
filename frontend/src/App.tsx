import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { Layout } from './components/Layout';
import { captureRefFromUrl } from './lib/api';

import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CustomisePage } from './pages/CustomisePage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { PaymentGatewayPage } from './pages/PaymentGatewayPage';
import { OrderConfirmedPage } from './pages/OrderConfirmedPage';
import { AccountPage } from './pages/AccountPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { AffiliatePage } from './pages/AffiliatePage';
import { CollectionsPage, OurStoryPage, PolicyPage } from './pages/StaticPages';

import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import {
  AdminCategoriesPage,
  AdminInventoryPage,
  AdminProductsPage,
} from './pages/admin/AdminCataloguePages';
import {
  AdminCustomersPage,
  AdminCustomRequestsPage,
  AdminOrdersPage,
  AdminPaymentsPage,
  AdminReportsPage,
  AdminReviewsPage,
} from './pages/admin/AdminOperationsPages';
import {
  AdminAffiliatesPage,
  AdminChannelsPage,
  AdminMarketingPage,
  AdminNotificationsPage,
  AdminSettingsPage,
  AdminStaffPage,
} from './pages/admin/AdminGrowthPages';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 20_000,
    },
  },
});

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
                  </Layout>
                }
              />
            </Routes>
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
