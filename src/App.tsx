import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CakeSlice,
  Grid2x2,
  Home,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  User as UserIcon,
  ClipboardList,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView.tsx';
import { CartCheckoutView } from './components/CartCheckoutView.tsx';
import { CustomCakeView } from './components/CustomCakeView.tsx';
import { DeloshaWordmark, SafeImage } from './components/DeloshaLogo.tsx';
import { OrdersAndPaymentView } from './components/OrdersAndPaymentView.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { ProfileAccountView } from './components/ProfileAccountView.tsx';
import { useOnlineStatus } from './hooks/usePWAInstall.ts';
import { deloshaApi, setCustomerToken, type HealthInfo } from './lib/api.ts';
import { toPersianDigits } from './lib/format.ts';
import type {
  Address,
  CartItem,
  Category,
  CustomCakeRequest,
  NotificationItem,
  Order,
  Product,
  User,
} from './types/delosha.ts';

type ActiveTab = 'home' | 'products' | 'cart' | 'orders' | 'profile' | 'custom_cake' | 'admin';
type HomeShowcaseTab = 'featured' | 'bestseller' | 'newest' | 'offers';

const CART_STORAGE_KEY = 'delosha_cart_v1';

function loadSavedCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'bestseller' | 'newest'>('default');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [homeShowcaseTab, setHomeShowcaseTab] = useState<HomeShowcaseTab>('featured');

  // Product Detail Modal
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Cart State (persisted in localStorage)
  const [cart, setCart] = useState<CartItem[]>(loadSavedCart);
  const [toast, setToast] = useState<string | null>(null);

  // Authenticated Customer State
  const [user, setUser] = useState<User | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customCakes, setCustomCakes] = useState<CustomCakeRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [h, cats, prods] = await Promise.all([
        deloshaApi.health(),
        deloshaApi.getCategories(),
        deloshaApi.getProducts(),
      ]);
      setHealth(h);
      setCategories(cats);
      setProducts(prods);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات فروشگاه');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const refreshCustomerData = useCallback(async () => {
    try {
      const [addrs, favs, ords, ccrs, notifs] = await Promise.all([
        deloshaApi.getAddresses(),
        deloshaApi.getFavorites(),
        deloshaApi.getOrders(),
        deloshaApi.getCustomCakes(),
        deloshaApi.getNotifications(false),
      ]);
      setAddresses(addrs);
      setFavorites(favs);
      setOrders(ords);
      setCustomCakes(ccrs);
      setNotifications(notifs);
    } catch {
      // handled gracefully
    }
  }, []);

  const handleCustomerAuthSuccess = async (token: string, authedUser: User) => {
    setCustomerToken(token);
    setUser(authedUser);
    await refreshCustomerData();
    setToast(`خوش آمدید، ${authedUser.fullName}`);
  };

  const handleLogout = () => {
    setCustomerToken(null);
    setUser(null);
    setAddresses([]);
    setFavorites([]);
    setOrders([]);
    setCustomCakes([]);
    setNotifications([]);
    setToast('از حساب کاربری خارج شدید.');
  };

  const addItemToCart = (item: CartItem) => {
    const product = products.find((p) => p.id === item.productId);
    if (product && (!product.isAvailable || product.stockCount <= 0)) {
      setToast('این محصول در حال حاضر موجود نیست.');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.cartItemId === item.cartItemId);
      if (existing) {
        return prev.map((c) =>
          c.cartItemId === item.cartItemId ? { ...c, quantity: c.quantity + item.quantity } : c
        );
      }
      return [...prev, item];
    });
    setToast(`«${item.productNameFa}» به سبد خرید اضافه شد.`);
  };

  const handleQuickAdd = (product: Product) => {
    const wOpt = product.options.find((o) => (o.optionType === 'weight' || o.optionType === 'size') && o.isAvailable);
    const fOpt = product.options.find((o) => o.optionType === 'flavor' && o.isAvailable);
    const basePrice = product.discountPriceToman ?? product.basePriceToman;
    const unitPrice = basePrice + (wOpt?.priceDeltaToman ?? 0) + (fOpt?.priceDeltaToman ?? 0);
    addItemToCart({
      cartItemId: `${product.id}__${wOpt?.id ?? 'default'}__${fOpt?.id ?? 'default'}`,
      productId: product.id,
      productNameFa: product.nameFa,
      imageUrl: product.images[0]?.imageUrl ?? '',
      unitPriceToman: unitPrice,
      quantity: 1,
      selectedWeightFa: wOpt?.labelFa ?? '',
      selectedFlavorFa: fOpt?.labelFa ?? '',
      weightOptionId: wOpt?.id,
      flavorOptionId: fOpt?.id,
    });
  };

  const handleUpdateCartQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartItemId === cartItemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const handleUpdateCartOptions = (
    cartItemId: string,
    product: Product,
    weightId?: string,
    flavorId?: string
  ) => {
    const wOpt = product.options.find((o) => o.id === weightId);
    const fOpt = product.options.find((o) => o.id === flavorId);
    const basePrice = product.discountPriceToman ?? product.basePriceToman;
    const unitPrice = basePrice + (wOpt?.priceDeltaToman ?? 0) + (fOpt?.priceDeltaToman ?? 0);

    setCart((prev) =>
      prev.map((c) =>
        c.cartItemId === cartItemId
          ? {
              ...c,
              weightOptionId: wOpt?.id,
              flavorOptionId: fOpt?.id,
              selectedWeightFa: wOpt?.labelFa ?? '',
              selectedFlavorFa: fOpt?.labelFa ?? '',
              unitPriceToman: unitPrice,
            }
          : c
      )
    );
  };

  const handleToggleFavorite = async (productId: string) => {
    if (!user) {
      setActiveTab('profile');
      setToast('برای ذخیره علاقه‌مندی‌ها وارد حساب کاربری شوید.');
      return;
    }
    const res = await deloshaApi.toggleFavorite(productId);
    setFavorites((prev) =>
      res.isFavorite ? [...prev, productId] : prev.filter((id) => id !== productId)
    );
  };

  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categoryId === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.nameFa.toLowerCase().includes(q) ||
          p.descriptionFa.toLowerCase().includes(q) ||
          p.ingredientsFa.toLowerCase().includes(q)
      );
    }
    if (availableOnly) {
      list = list.filter((p) => p.isAvailable && p.stockCount > 0);
    }
    if (sortBy === 'price_asc') {
      list.sort((a, b) => (a.discountPriceToman ?? a.basePriceToman) - (b.discountPriceToman ?? b.basePriceToman));
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => (b.discountPriceToman ?? b.basePriceToman) - (a.discountPriceToman ?? a.basePriceToman));
    } else if (sortBy === 'bestseller') {
      list.sort((a, b) => b.salesCount - a.salesCount);
    } else if (sortBy === 'newest') {
      list.sort((a, b) => Number(b.isNew) - Number(a.isNew));
    }
    return list;
  }, [products, selectedCategory, searchQuery, availableOnly, sortBy]);

  const showcaseProducts = useMemo(() => {
    if (homeShowcaseTab === 'featured') return products.filter((p) => p.isFeatured).slice(0, 6);
    if (homeShowcaseTab === 'bestseller') return products.filter((p) => p.isBestseller).slice(0, 6);
    if (homeShowcaseTab === 'newest') return products.filter((p) => p.isNew).slice(0, 6);
    return products.filter((p) => p.isSpecialOffer).slice(0, 6);
  }, [products, homeShowcaseTab]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF3E8] text-[#42200E] pb-20 md:pb-0">
      {/* Offline Warning */}
      {!isOnline && (
        <div className="bg-[#8E5310] text-[#FFFDF9] text-xs font-bold py-2 px-4 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>حالت آفلاین فعال است — برخی قابلیت‌های آنلاین پس از اتصال مجدد همگام‌سازی می‌شوند.</span>
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF3E8]/95 backdrop-blur-md border-b border-[#EADBC8]">
        <div className="max-w-7xl mx-auto px-4 h-14 md:h-[72px] flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="focus-visible:outline-2 focus-visible:outline-[#C8833D] rounded-lg"
            aria-label="صفحه اصلی دلوشا"
          >
            <DeloshaWordmark compact />
          </button>

          {/* Zone 2: 5 concise single-line nav links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#63422E]" aria-label="منوی اصلی">
            {[
              { id: 'home', label: 'خانه' },
              { id: 'products', label: 'محصولات' },
              { id: 'custom_cake', label: 'کیک اختصاصی' },
              { id: 'orders', label: 'سفارش‌ها' },
              { id: 'profile', label: user ? user.fullName : 'حساب کاربری' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as ActiveTab)}
                className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                  activeTab === item.id
                    ? 'border-[#C8833D] text-[#42200E]'
                    : 'border-transparent hover:text-[#42200E]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action (Cart CTA) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('cart')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#42200E] text-[#FAF3E8] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#5B2E16] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4 text-[#D4A153]" />
              <span>سبد خرید</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#C8833D] text-[#FFFDF9] text-[11px] tabular-nums">
                  {toPersianDigits(cartCount)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {catalogError && (
          <div className="max-w-4xl mx-auto px-4 pt-6">
            <div className="p-4 rounded-2xl bg-[#FDECEC] border border-[#F0C2C2] text-sm text-[#8F2424] flex items-center justify-between gap-3">
              <span>{catalogError}</span>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="px-3.5 py-1.5 rounded-xl bg-[#8F2424] text-white text-xs font-bold"
              >
                تلاش مجدد
              </button>
            </div>
          </div>
        )}

        {activeTab === 'home' && (
          <div className="max-w-7xl mx-auto px-4 py-6 space-y-10">
            {/* Hero Banner */}
            <section className="relative rounded-3xl overflow-hidden border border-[#E2D0BA] bg-[#3A1C0D] min-h-[340px] md:min-h-[440px] flex items-end">
              <SafeImage
                src="/src/assets/images/hero_delosha_cake_1797191432479.jpg"
                alt="کیک خانگی کارامل و پسته دلوشا"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#241006]/90 via-[#241006]/45 to-transparent md:bg-gradient-to-l md:from-[#241006]/85 md:via-[#241006]/45 md:to-transparent" />

              <div className="relative z-10 p-6 md:p-10 max-w-2xl space-y-4 text-[#FAF3E8]">
                <div className="text-xs font-semibold text-[#E8C287]">
                  قنادی خانگی دلوشا · زنجان · پخت روزانه با مواد اصیل
                </div>
                <h1 className="text-2xl md:text-4xl font-extrabold leading-tight [text-wrap:balance]">
                  دلوشا؛ هنر شیرین لحظه‌ها
                </h1>
                <p className="text-sm md:text-base text-[#F2E2CE] leading-7 max-w-xl">
                  کیک‌های لایه‌ای پسته، کارامل نمکی، چیزکیک‌های بری و دسرهای دست‌ساز خانگی؛ هر سفارش پیش از پرداخت از نظر ظرفیت و تازگی توسط مدیر دلوشا بررسی و تأیید می‌شود.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-extrabold hover:bg-[#B5712E] transition-colors"
                  >
                    مشاهده منوی کیک و دسر
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('custom_cake')}
                    className="min-h-[48px] px-5 py-3 rounded-xl bg-[#FFFDF9]/15 backdrop-blur-sm border border-[#FAF3E8]/30 text-[#FAF3E8] text-sm font-bold hover:bg-[#FFFDF9]/25 transition-colors inline-flex items-center gap-2"
                  >
                    <CakeSlice className="w-4 h-4 text-[#D4A153]" />
                    <span>سفارش کیک اختصاصی</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Search & 8-Category Quick Strip */}
            <section className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1 max-w-xl">
                  <Search className="w-4 h-4 text-[#7A5741] absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (e.target.value.trim()) setActiveTab('products');
                    }}
                    placeholder="جستجوی کیک پسته، چیزکیک، براونی، شکلات..."
                    className="w-full min-h-[46px] pr-10 pl-4 rounded-xl bg-[#FFFDF9] border border-[#DFCBB3] text-sm text-[#42200E] focus:outline-2 focus:outline-[#C8833D]"
                  />
                </div>
                <div className="flex items-center gap-2 text-xs text-[#7A5741]">
                  <span>سرویس‌دهی فعلی:</span>
                  <strong className="text-[#42200E]">شهر زنجان (پیک یا تحویل حضوری)</strong>
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setActiveTab('products');
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 bg-[#42200E] text-[#FAF3E8]"
                >
                  همه دسته‌ها
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setActiveTab('products');
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 bg-[#FFFDF9] border border-[#EADBC8] text-[#42200E] hover:border-[#C8833D]"
                  >
                    {cat.nameFa}
                  </button>
                ))}
              </div>
            </section>

            {/* Curated Showcase Collection */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl md:text-2xl font-extrabold text-[#42200E]">ویترین شیرینی‌سازی دلوشا</h2>
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#EFE4D4] border border-[#E2D0BA] overflow-x-auto no-scrollbar">
                  {[
                    { id: 'featured', label: 'محصولات ویژه' },
                    { id: 'bestseller', label: 'پرفروش‌ها' },
                    { id: 'newest', label: 'جدیدترین‌ها' },
                    { id: 'offers', label: 'تخفیف‌های ویژه' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setHomeShowcaseTab(t.id as HomeShowcaseTab)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                        homeShowcaseTab === t.id
                          ? 'bg-[#FFFDF9] text-[#42200E] shadow-sm'
                          : 'text-[#6E4D38] hover:text-[#42200E]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingCatalog ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-80 rounded-2xl bg-[#EFE4D4] animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {showcaseProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      isFavorite={favorites.includes(p.id)}
                      onSelect={setSelectedProduct}
                      onQuickAdd={handleQuickAdd}
                      onToggleFavorite={(id) => void handleToggleFavorite(id)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Craftsmanship & Approval Workflow Summary */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5 bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-6">
              <div className="space-y-1.5">
                <h3 className="text-sm font-extrabold text-[#42200E]">۰۱. پخت تازه با سفارش شما</h3>
                <p className="text-xs text-[#63422E] leading-6">
                  تمامی کیک‌ها و چیزکیک‌ها بدون نگهدارنده و دقیقاً بر اساس تاریخ تحویل درخواستی شما آماده می‌شوند.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-extrabold text-[#42200E]">۰۲. تایید مدیر پیش از پرداخت</h3>
                <p className="text-xs text-[#63422E] leading-6">
                  ابتدا سفارش ثبت می‌شود؛ پس از تایید ظرفیت تولید توسط مدیر دلوشا، درگاه پرداخت برای شما فعال خواهد شد.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-extrabold text-[#42200E]">۰۳. تحویل مطمئن در زنجان</h3>
                <p className="text-xs text-[#63422E] leading-6">
                  ارسال با پیک اختصاصی کیک در سراسر شهر زنجان یا امکان تحویل حضوری از کارگاه خانگی دلوشا.
                </p>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'products' && (
          <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#42200E]">فهرست محصولات دلوشا</h1>
                <p className="text-xs text-[#7A5741] mt-1">
                  نمایش {toPersianDigits(filteredProducts.length)} محصول خانگی تازه
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[220px] flex-1 md:flex-none">
                  <Search className="w-4 h-4 text-[#7A5741] absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجوی محصول..."
                    className="w-full min-h-[42px] pr-9 pl-3 rounded-xl bg-[#FFFDF9] border border-[#DFCBB3] text-xs"
                  />
                </div>

                <div className="inline-flex items-center gap-1.5 bg-[#FFFDF9] border border-[#DFCBB3] rounded-xl px-3 min-h-[42px]">
                  <SlidersHorizontal className="w-4 h-4 text-[#C8833D]" />
                  <select
                    aria-label="مرتب‌سازی"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="bg-transparent text-xs font-bold text-[#42200E] focus:outline-none"
                  >
                    <option value="default">مرتب‌سازی: پیش‌فرض</option>
                    <option value="price_asc">ارزان‌ترین</option>
                    <option value="price_desc">گران‌ترین</option>
                    <option value="bestseller">پرفروش‌ترین</option>
                    <option value="newest">جدیدترین</option>
                  </select>
                </div>

                <label className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFDF9] border border-[#DFCBB3] inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                  />
                  <span>فقط موجودها</span>
                </label>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border ${
                  selectedCategory === 'all'
                    ? 'bg-[#42200E] text-[#FAF3E8] border-[#42200E]'
                    : 'bg-[#FFFDF9] text-[#42200E] border-[#EADBC8]'
                }`}
              >
                همه دسته‌ها
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border ${
                    selectedCategory === cat.id
                      ? 'bg-[#C8833D] text-[#FFFDF9] border-[#C8833D]'
                      : 'bg-[#FFFDF9] text-[#42200E] border-[#EADBC8]'
                  }`}
                >
                  {cat.nameFa}
                </button>
              ))}
            </div>

            {filteredProducts.length === 0 ? (
              <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-10 text-center space-y-3">
                <p className="text-sm font-bold text-[#42200E]">محصولی با فیلترهای انتخاب‌شده یافت نشد.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSearchQuery('');
                    setAvailableOnly(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-xs font-bold"
                >
                  پاک کردن فیلترها
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    isFavorite={favorites.includes(p.id)}
                    onSelect={setSelectedProduct}
                    onQuickAdd={handleQuickAdd}
                    onToggleFavorite={(id) => void handleToggleFavorite(id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'cart' && (
          <CartCheckoutView
            cart={cart}
            products={products}
            user={user}
            addresses={addresses}
            onUpdateQty={handleUpdateCartQty}
            onUpdateOptions={handleUpdateCartOptions}
            onRemoveItem={(id) => setCart((prev) => prev.filter((c) => c.cartItemId !== id))}
            onClearCart={() => setCart([])}
            onOrderCreated={async (order) => {
              await refreshCustomerData();
              setToast(`سفارش ${toPersianDigits(order.orderCode)} ثبت شد و در صف بررسی مدیر قرار گرفت.`);
              setActiveTab('orders');
            }}
            onRequireAuth={() => {
              setToast('لطفاً برای تکمیل ثبت سفارش وارد حساب کاربری شوید.');
              setActiveTab('profile');
            }}
            onBrowseProducts={() => setActiveTab('products')}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersAndPaymentView
            orders={orders}
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => setActiveTab('profile')}
            onRefreshOrders={refreshCustomerData}
          />
        )}

        {activeTab === 'custom_cake' && (
          <CustomCakeView
            requests={customCakes}
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => setActiveTab('profile')}
            onRefresh={refreshCustomerData}
            onOrderCreatedFromQuote={async (order) => {
              await refreshCustomerData();
              setToast(`سفارش کیک اختصاصی ${toPersianDigits(order.orderCode)} ثبت شد.`);
              setActiveTab('orders');
            }}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileAccountView
            user={user}
            demoMode={health?.mode !== 'production'}
            addresses={addresses}
            favorites={favorites}
            products={products}
            notifications={notifications}
            onAuthSuccess={handleCustomerAuthSuccess}
            onLogout={handleLogout}
            onRefreshAccount={refreshCustomerData}
            onSelectProduct={setSelectedProduct}
            onQuickAdd={handleQuickAdd}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onOpenAdminPortal={() => setActiveTab('admin')}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPortalView
            onExitAdmin={() => setActiveTab('home')}
            onCatalogChanged={loadCatalog}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="hidden md:block border-t border-[#EADBC8] bg-[#FFFDF9] mt-12">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between text-xs text-[#7A5741]">
          <span>DELOSHA Patisserie · دلوشا؛ هنر شیرین لحظه‌ها · زنجان</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => setActiveTab('custom_cake')} className="hover:text-[#42200E]">
              سفارش کیک اختصاصی
            </button>
            <button type="button" onClick={() => setActiveTab('admin')} className="hover:text-[#42200E]">
              پنل مدیریت فروشگاه
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (5 required items: خانه، محصولات، سبد خرید، سفارش‌ها، حساب کاربری) */}
      {activeTab !== 'admin' && (
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#EADBC8] grid grid-cols-5 items-center"
          aria-label="ناوبری پایین"
        >
          {[
            { id: 'home', label: 'خانه', icon: Home },
            { id: 'products', label: 'محصولات', icon: Grid2x2 },
            { id: 'cart', label: 'سبد خرید', icon: ShoppingBag, badge: cartCount },
            { id: 'orders', label: 'سفارش‌ها', icon: ClipboardList },
            { id: 'profile', label: 'حساب کاربری', icon: UserIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as ActiveTab)}
                className={`relative h-full flex flex-col items-center justify-center gap-1 ${
                  active ? 'text-[#C8833D]' : 'text-[#7A5741]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold whitespace-nowrap">{item.label}</span>
                {item.badge ? (
                  <span className="absolute top-1.5 left-1/2 -translate-x-5 px-1.5 rounded-full bg-[#42200E] text-[#FAF3E8] text-[10px] font-bold tabular-nums">
                    {toPersianDigits(item.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      )}

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        isFavorite={selectedProduct ? favorites.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onToggleFavorite={(id) => void handleToggleFavorite(id)}
        onAddToCart={addItemToCart}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-50 max-w-sm bg-[#42200E] text-[#FAF3E8] px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2.5 border border-[#C8833D]/40">
          <CheckCircle2 className="w-4 h-4 text-[#D4A153] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
