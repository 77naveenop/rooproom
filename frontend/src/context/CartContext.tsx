import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getAccessToken, getActiveAffiliateCode } from '../lib/api';

export interface CartItem {
  id: string;
  productId: string;
  variantId: string | null;
  slug: string;
  name: string;
  sku: string;
  variantTitle: string | null;
  colorName: string | null;
  imageUrl: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  availableStock: number;
  customisation?: Record<string, any> | null;
}

export interface CartState {
  id: string;
  couponCode: string | null;
  couponDescription: string | null;
  items: CartItem[];
  summary: {
    itemCount: number;
    subtotal: number;
    discountAmount: number;
    shippingCharge: number;
    freeShippingThreshold: number;
    taxIncludedEstimate: number;
    totalAmount: number;
  };
}

interface CartContextValue {
  cart: CartState | null;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshCart: () => Promise<void>;
  addToCart: (payload: {
    productId: string;
    variantId?: string | null;
    quantity?: number;
    customisation?: Record<string, any>;
  }) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  applyCoupon: (code: string | null) => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refreshCart = async () => {
    try {
      const data = await apiFetch<{ cart: CartState }>('/cart');
      setCart(data.cart);
    } catch {
      // ignore initial offline error
    }
  };

  useEffect(() => {
    // Skip redundant empty-cart DB roundtrip on first visit when no cart session or login exists yet
    const hasCartSession = Boolean(localStorage.getItem('rooproom_cart_session'));
    const isLoggedIn = Boolean(getAccessToken());
    if (hasCartSession || isLoggedIn) {
      refreshCart();
    }
  }, []);

  const addToCart = async (payload: {
    productId: string;
    variantId?: string | null;
    quantity?: number;
    customisation?: Record<string, any>;
  }) => {
    const data = await apiFetch<{ cart: CartState }>('/cart/items', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        affiliateCode: getActiveAffiliateCode(),
      }),
    });
    setCart(data.cart);
    setDrawerOpen(true);
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    const data = await apiFetch<{ cart: CartState }>(`/cart/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
    setCart(data.cart);
  };

  const removeItem = async (itemId: string) => {
    const data = await apiFetch<{ cart: CartState }>(`/cart/items/${itemId}`, {
      method: 'DELETE',
    });
    setCart(data.cart);
  };

  const applyCoupon = async (code: string | null) => {
    const data = await apiFetch<{ cart: CartState }>('/cart/apply-coupon', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    setCart(data.cart);
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        drawerOpen,
        setDrawerOpen,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
        applyCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
