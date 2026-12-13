import type {
  Address,
  AdminActivityLog,
  AdminDashboardStats,
  Category,
  CustomCakeRequest,
  NotificationItem,
  Order,
  OrderStatus,
  Product,
  User,
} from '../types/delosha.ts';

// Held strictly in JS memory (never stored in localStorage/sessionStorage)
let customerToken: string | null = null;
let adminToken: string | null = null;

export function setCustomerToken(token: string | null): void {
  customerToken = token;
}

export function setAdminToken(token: string | null): void {
  adminToken = token;
}

export function getCustomerToken(): string | null {
  return customerToken;
}

export function getAdminToken(): string | null {
  return adminToken;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  tokenMode: 'none' | 'customer' | 'admin' = 'none'
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const activeToken =
    tokenMode === 'admin' ? adminToken : tokenMode === 'customer' ? customerToken : null;
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'خطا در برقراری ارتباط با سرور دلوشا';
    throw new Error(errMsg);
  }
  return data as T;
}

export interface HealthInfo {
  status: string;
  brand: string;
  persianName: string;
  city: string;
  mode: 'demo' | 'production';
  postgresConfigured: boolean;
  paymentGatewayConfigured: boolean;
}

export interface AdminAuthStatus {
  mode: 'demo' | 'production';
  envPasscodeConfigured: boolean;
  isClaimed: boolean;
  needsSetup: boolean;
}

export const deloshaApi = {
  health: () => apiFetch<HealthInfo>('/api/health'),

  // Catalog
  getCategories: (includeInactive = false, asAdmin = false) =>
    apiFetch<Category[]>(
      `/api/categories${includeInactive ? '?includeInactive=1' : ''}`,
      {},
      asAdmin ? 'admin' : 'none'
    ),

  getProducts: (params: Record<string, string> = {}, asAdmin = false) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch<Product[]>(
      `/api/products${qs ? `?${qs}` : ''}`,
      {},
      asAdmin ? 'admin' : 'none'
    );
  },

  getProduct: (id: string) => apiFetch<Product>(`/api/products/${encodeURIComponent(id)}`),

  // Customer Auth
  register: (payload: { fullName: string; mobile: string; password: string; city?: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { mobile: string; password: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  demoCustomerLogin: () =>
    apiFetch<{ token: string; user: User }>('/api/auth/demo-customer', {
      method: 'POST',
    }),

  // Customer Account
  getMe: () => apiFetch<User>('/api/me', {}, 'customer'),
  updateMe: (payload: { fullName: string; city: string }) =>
    apiFetch<{ ok: boolean }>('/api/me', { method: 'PUT', body: JSON.stringify(payload) }, 'customer'),

  getAddresses: () => apiFetch<Address[]>('/api/addresses', {}, 'customer'),
  createAddress: (payload: {
    title: string;
    city: string;
    addressLine: string;
    postalCode?: string;
    isDefault?: boolean;
  }) => apiFetch<Address>('/api/addresses', { method: 'POST', body: JSON.stringify(payload) }, 'customer'),
  deleteAddress: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'customer'),

  getFavorites: () => apiFetch<string[]>('/api/favorites', {}, 'customer'),
  toggleFavorite: (productId: string) =>
    apiFetch<{ isFavorite: boolean }>(
      `/api/favorites/${encodeURIComponent(productId)}`,
      { method: 'POST' },
      'customer'
    ),

  getNotifications: (asAdmin = false) =>
    apiFetch<NotificationItem[]>('/api/notifications', {}, asAdmin ? 'admin' : 'customer'),
  markNotificationRead: (id: string, asAdmin = false) =>
    apiFetch<{ ok: boolean }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST' },
      asAdmin ? 'admin' : 'customer'
    ),

  // Upload
  uploadImage: (file: File, asAdmin = false) => {
    const formData = new FormData();
    formData.append('image', file);
    return apiFetch<{ imageUrl: string }>(
      '/api/upload',
      { method: 'POST', body: formData },
      asAdmin ? 'admin' : 'customer'
    );
  },

  // Orders & Payment
  createOrder: (payload: {
    idempotencyKey: string;
    customerName: string;
    customerMobile: string;
    fulfillmentType: 'delivery' | 'pickup';
    deliveryAddress: string;
    requestedDate: string;
    requestedTimeRange: string;
    instructions: string;
    items: Array<{
      productId: string;
      quantity: number;
      weightOptionId?: string;
      flavorOptionId?: string;
      selectedWeightFa: string;
      selectedFlavorFa: string;
    }>;
  }) => apiFetch<Order>('/api/orders', { method: 'POST', body: JSON.stringify(payload) }, 'customer'),

  getOrders: () => apiFetch<Order[]>('/api/orders', {}, 'customer'),
  cancelOrder: (id: string) =>
    apiFetch<Order>(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' }, 'customer'),

  initiatePayment: (orderId: string) =>
    apiFetch<{
      authority: string;
      orderId: string;
      orderCode: string;
      amountToman: number;
      gatewayMode: string;
      isSimulated: boolean;
    }>(`/api/orders/${encodeURIComponent(orderId)}/payment/initiate`, { method: 'POST' }, 'customer'),

  verifyPayment: (authority: string, outcome: 'verified' | 'failed' | 'cancelled') =>
    apiFetch<{
      verified: boolean;
      status: string;
      refId?: string;
      message?: string;
      order?: Order;
    }>('/api/payments/verify', { method: 'POST', body: JSON.stringify({ authority, outcome }) }, 'customer'),

  // Custom Cakes
  getCustomCakes: () => apiFetch<CustomCakeRequest[]>('/api/custom-cakes', {}, 'customer'),
  createCustomCake: (payload: {
    referenceImageUrl: string;
    approxWeightKg: number;
    flavorFa: string;
    inscriptionText: string;
    desiredDate: string;
    instructions: string;
  }) => apiFetch<CustomCakeRequest>('/api/custom-cakes', { method: 'POST', body: JSON.stringify(payload) }, 'customer'),

  respondToCustomCake: (
    id: string,
    payload: {
      decision: 'accept' | 'reject';
      fulfillmentType?: 'delivery' | 'pickup';
      deliveryAddress?: string;
      requestedTimeRange?: string;
    }
  ) =>
    apiFetch<{ ok: boolean; status: string; order: Order | null }>(
      `/api/custom-cakes/${encodeURIComponent(id)}/respond`,
      { method: 'POST', body: JSON.stringify(payload) },
      'customer'
    ),

  // Admin Auth & Endpoints
  getAdminStatus: () => apiFetch<AdminAuthStatus>('/api/auth/admin/status'),
  setupAdminPasscode: (passcode: string) =>
    apiFetch<{ token: string; user: User }>('/api/auth/admin/setup', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  loginAdmin: (passcode: string) =>
    apiFetch<{ token: string; user: User }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getAdminDashboard: () => apiFetch<AdminDashboardStats>('/api/admin/dashboard', {}, 'admin'),
  getAdminOrders: (status = 'all') =>
    apiFetch<Order[]>(`/api/admin/orders?status=${encodeURIComponent(status)}`, {}, 'admin'),
  approveOrder: (id: string, note?: string) =>
    apiFetch<Order>(
      `/api/admin/orders/${encodeURIComponent(id)}/approve`,
      { method: 'POST', body: JSON.stringify({ note }) },
      'admin'
    ),
  rejectOrder: (id: string, reason: string) =>
    apiFetch<Order>(
      `/api/admin/orders/${encodeURIComponent(id)}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      'admin'
    ),
  updateOrderStatus: (id: string, status: OrderStatus, note?: string) =>
    apiFetch<Order>(
      `/api/admin/orders/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status, note }) },
      'admin'
    ),

  createProduct: (payload: Record<string, unknown>) =>
    apiFetch<Product>('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) }, 'admin'),
  updateProduct: (id: string, payload: Record<string, unknown>) =>
    apiFetch<Product>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'admin'
    ),
  deactivateProduct: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'admin'),

  createCategory: (payload: { nameFa: string; sortOrder?: number }) =>
    apiFetch<Category>('/api/admin/categories', { method: 'POST', body: JSON.stringify(payload) }, 'admin'),
  updateCategory: (id: string, payload: { nameFa?: string; sortOrder?: number; isActive?: boolean }) =>
    apiFetch<{ ok: boolean }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'admin'
    ),

  getAdminCustomCakes: () => apiFetch<CustomCakeRequest[]>('/api/admin/custom-cakes', {}, 'admin'),
  quoteCustomCake: (id: string, payload: { proposedPriceToman: number; adminNote: string }) =>
    apiFetch<{ ok: boolean }>(
      `/api/admin/custom-cakes/${encodeURIComponent(id)}/quote`,
      { method: 'POST', body: JSON.stringify(payload) },
      'admin'
    ),
  getAdminLogs: () => apiFetch<AdminActivityLog[]>('/api/admin/logs', {}, 'admin'),
};
