export type UserRole = 'customer' | 'admin';

export type OrderStatus =
  | 'pending_review'
  | 'approved'
  | 'awaiting_payment'
  | 'paid'
  | 'preparing'
  | 'ready_for_delivery'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export type FulfillmentType = 'delivery' | 'pickup';

export type CustomCakeStatus =
  | 'pending_quote'
  | 'quoted'
  | 'accepted'
  | 'rejected_by_customer'
  | 'rejected_by_admin';

export interface User {
  id: string;
  fullName: string;
  mobile: string;
  role: UserRole;
  city: string;
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  title: string;
  city: string;
  addressLine: string;
  postalCode: string;
  isDefault: boolean;
}

export interface Category {
  id: string;
  slug: string;
  nameFa: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductOption {
  id: string;
  productId: string;
  optionType: 'weight' | 'flavor' | 'size';
  labelFa: string;
  priceDeltaToman: number;
  isAvailable: boolean;
}

export interface ProductImage {
  id: string;
  productId: string;
  imageUrl: string;
  sortOrder: number;
}

export interface Product {
  id: string;
  categoryId: string;
  categoryNameFa?: string;
  nameFa: string;
  slug: string;
  descriptionFa: string;
  basePriceToman: number;
  discountPriceToman: number | null;
  ingredientsFa: string;
  allergensFa: string;
  prepTimeHours: number;
  dailyCapacity: number;
  stockCount: number;
  isAvailable: boolean;
  isFeatured: boolean;
  isBestseller: boolean;
  isNew: boolean;
  isSpecialOffer: boolean;
  salesCount: number;
  rating: number;
  images: ProductImage[];
  options: ProductOption[];
}

export interface CartItem {
  cartItemId: string;
  productId: string;
  productNameFa: string;
  imageUrl: string;
  unitPriceToman: number;
  quantity: number;
  selectedWeightFa: string;
  selectedFlavorFa: string;
  weightOptionId?: string;
  flavorOptionId?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  labelFa: string;
  timestamp: string;
  note?: string;
  actor?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string | null;
  productNameFa: string;
  unitPriceToman: number;
  quantity: number;
  selectedWeightFa: string;
  selectedFlavorFa: string;
  lineTotalToman: number;
}

export interface Order {
  id: string;
  orderCode: string;
  userId: string;
  customCakeRequestId: string | null;
  customerName: string;
  customerMobile: string;
  fulfillmentType: FulfillmentType;
  deliveryAddress: string;
  requestedDate: string;
  requestedTimeRange: string;
  instructions: string;
  subtotalToman: number;
  deliveryFeeToman: number;
  totalToman: number;
  status: OrderStatus;
  rejectionReason: string;
  statusHistory: OrderStatusHistoryEntry[];
  items: OrderItem[];
  payment?: {
    id: string;
    status: 'pending' | 'verified' | 'failed' | 'cancelled';
    gatewayName: string;
    refId: string | null;
    paidAt: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomCakeRequest {
  id: string;
  userId: string;
  customerName?: string;
  customerMobile?: string;
  referenceImageUrl: string;
  approxWeightKg: number;
  flavorFa: string;
  inscriptionText: string;
  desiredDate: string;
  instructions: string;
  status: CustomCakeStatus;
  proposedPriceToman: number | null;
  adminNote: string;
  linkedOrderId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  titleFa: string;
  bodyFa: string;
  type: string;
  relatedId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AdminDashboardStats {
  newOrdersCount: number;
  awaitingApprovalCount: number;
  awaitingPaymentCount: number;
  inPreparationCount: number;
  completedCount: number;
  rejectedOrCancelledCount: number;
  dailySalesToman: number;
  totalRevenueToman: number;
  totalOrdersCount: number;
  pendingCustomCakesCount: number;
  bestSellingProducts: Array<{
    id: string;
    nameFa: string;
    salesCount: number;
    revenueToman: number;
  }>;
  monthlySales: Array<{
    monthFa: string;
    ordersCount: number;
    revenueToman: number;
  }>;
}

export interface AdminActivityLog {
  id: string;
  adminUserId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string;
  createdAt: string;
}
