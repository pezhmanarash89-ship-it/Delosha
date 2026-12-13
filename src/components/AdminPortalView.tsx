import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  ChefHat,
  Edit3,
  ImagePlus,
  KeyRound,
  LogOut,
  Package,
  Plus,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { deloshaApi, getAdminToken, setAdminToken, type AdminAuthStatus } from '../lib/api.ts';
import {
  CUSTOM_CAKE_STATUS_META,
  formatIsoDateFa,
  formatToman,
  ORDER_STATUS_META,
  toPersianDigits,
} from '../lib/format.ts';
import type {
  AdminActivityLog,
  AdminDashboardStats,
  Category,
  CustomCakeRequest,
  Order,
  OrderStatus,
  Product,
} from '../types/delosha.ts';
import { SafeImage } from './DeloshaLogo.tsx';

interface AdminPortalViewProps {
  onExitAdmin: () => void;
  onCatalogChanged: () => Promise<void>;
}

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  onExitAdmin,
  onCatalogChanged,
}) => {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [isAuthed, setIsAuthed] = useState(Boolean(getAdminToken()));
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'dashboard' | 'orders' | 'custom_cakes' | 'products' | 'android'>('dashboard');
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customCakes, setCustomCakes] = useState<CustomCakeRequest[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Reject Modal
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Custom Cake Quote Modal
  const [quoteTarget, setQuoteTarget] = useState<CustomCakeRequest | null>(null);
  const [quotePrice, setQuotePrice] = useState('');
  const [quoteNote, setQuoteNote] = useState('');

  // Product Form Modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodDiscount, setProdDiscount] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodIngredients, setProdIngredients] = useState('');
  const [prodAllergens, setProdAllergens] = useState('');
  const [prodPrepHours, setProdPrepHours] = useState('24');
  const [prodCapacity, setProdCapacity] = useState('5');
  const [prodStock, setProdStock] = useState('5');
  const [prodImage, setProdImage] = useState('');
  const [prodAvailable, setProdAvailable] = useState(true);
  const [prodWeightLabel, setProdWeightLabel] = useState('۱ کیلوگرم');
  const [prodFlavorLabel, setProdFlavorLabel] = useState('کلاسیک دلوشا');

  // New Category Form
  const [newCatName, setNewCatName] = useState('');

  const loadAdminStatus = useCallback(async () => {
    const st = await deloshaApi.getAdminStatus();
    setAuthStatus(st);
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!getAdminToken()) return;
    const [d, o, c, p, cats, l] = await Promise.all([
      deloshaApi.getAdminDashboard(),
      deloshaApi.getAdminOrders(orderStatusFilter),
      deloshaApi.getAdminCustomCakes(),
      deloshaApi.getProducts({ includeInactive: '1' }, true),
      deloshaApi.getCategories(true, true),
      deloshaApi.getAdminLogs(),
    ]);
    setStats(d);
    setOrders(o);
    setCustomCakes(c);
    setProducts(p);
    setCategories(cats);
    setLogs(l);
  }, [orderStatusFilter]);

  useEffect(() => {
    void loadAdminStatus();
  }, [loadAdminStatus]);

  useEffect(() => {
    if (isAuthed) {
      void loadAdminData();
    }
  }, [isAuthed, loadAdminData]);

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 6) {
      setAuthError('رمز مدیریت باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('تکرار رمز عبور یکسان نیست.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await deloshaApi.setupAdminPasscode(passcode);
      setAdminToken(res.token);
      setIsAuthed(true);
      setPasscode('');
      setConfirmPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ثبت رمز مدیریت');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await deloshaApi.loginAdmin(passcode);
      setAdminToken(res.token);
      setIsAuthed(true);
      setPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'رمز مدیریت نادرست است');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleApproveOrder = async (orderId: string) => {
    await deloshaApi.approveOrder(orderId, 'ظرفیت تولید و مواد اولیه تایید شد.');
    setActionMsg('سفارش تایید شد و درگاه پرداخت برای مشتری فعال گردید.');
    await loadAdminData();
  };

  const handleRejectOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectOrderId) return;
    await deloshaApi.rejectOrder(rejectOrderId, rejectReason);
    setRejectOrderId(null);
    setRejectReason('');
    setActionMsg('سفارش رد شد و دلیل آن به مشتری اطلاع‌رسانی گردید.');
    await loadAdminData();
  };

  const handleStepOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    await deloshaApi.updateOrderStatus(orderId, nextStatus);
    setActionMsg('وضعیت سفارش به‌روزرسانی شد.');
    await loadAdminData();
  };

  const handleSendQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteTarget) return;
    await deloshaApi.quoteCustomCake(quoteTarget.id, {
      proposedPriceToman: Number(quotePrice),
      adminNote: quoteNote,
    });
    setQuoteTarget(null);
    setQuotePrice('');
    setQuoteNote('');
    setActionMsg('قیمت پیشنهادی برای مشتری ارسال شد.');
    await loadAdminData();
  };

  const openProductEditor = (prod?: Product) => {
    if (prod) {
      setEditingProduct(prod);
      setProdName(prod.nameFa);
      setProdCategoryId(prod.categoryId);
      setProdPrice(String(prod.basePriceToman));
      setProdDiscount(prod.discountPriceToman ? String(prod.discountPriceToman) : '');
      setProdDesc(prod.descriptionFa);
      setProdIngredients(prod.ingredientsFa);
      setProdAllergens(prod.allergensFa);
      setProdPrepHours(String(prod.prepTimeHours));
      setProdCapacity(String(prod.dailyCapacity));
      setProdStock(String(prod.stockCount));
      setProdImage(prod.images[0]?.imageUrl ?? '');
      setProdAvailable(prod.isAvailable);
      setProdWeightLabel(prod.options.find((o) => o.optionType === 'weight')?.labelFa ?? '۱ کیلوگرم');
      setProdFlavorLabel(prod.options.find((o) => o.optionType === 'flavor')?.labelFa ?? 'کلاسیک دلوشا');
    } else {
      setEditingProduct({});
      setProdName('');
      setProdCategoryId(categories[0]?.id ?? 'cat-cake');
      setProdPrice('950000');
      setProdDiscount('');
      setProdDesc('');
      setProdIngredients('');
      setProdAllergens('');
      setProdPrepHours('24');
      setProdCapacity('5');
      setProdStock('5');
      setProdImage('/src/assets/images/product_pistachio_cake_1797191433335.jpg');
      setProdAvailable(true);
      setProdWeightLabel('۱ کیلوگرم');
      setProdFlavorLabel('کلاسیک دلوشا');
    }
  };

  const handleAdminImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await deloshaApi.uploadImage(file, true);
    setProdImage(res.imageUrl);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      categoryId: prodCategoryId,
      nameFa: prodName,
      descriptionFa: prodDesc,
      basePriceToman: Number(prodPrice),
      discountPriceToman: prodDiscount ? Number(prodDiscount) : null,
      ingredientsFa: prodIngredients,
      allergensFa: prodAllergens,
      prepTimeHours: Number(prodPrepHours),
      dailyCapacity: Number(prodCapacity),
      stockCount: Number(prodStock),
      isAvailable: prodAvailable,
      images: prodImage ? [prodImage] : [],
      options: [
        { optionType: 'weight', labelFa: prodWeightLabel, priceDeltaToman: 0 },
        { optionType: 'flavor', labelFa: prodFlavorLabel, priceDeltaToman: 0 },
      ],
    };

    if (editingProduct?.id) {
      await deloshaApi.updateProduct(editingProduct.id, payload);
      setActionMsg('محصول با موفقیت ویرایش شد.');
    } else {
      await deloshaApi.createProduct(payload);
      setActionMsg('محصول جدید در فروشگاه ثبت شد.');
    }
    setEditingProduct(null);
    await loadAdminData();
    await onCatalogChanged();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await deloshaApi.createCategory({ nameFa: newCatName.trim(), sortOrder: categories.length + 1 });
    setNewCatName('');
    await loadAdminData();
    await onCatalogChanged();
  };

  const handleToggleCategory = async (cat: Category) => {
    await deloshaApi.updateCategory(cat.id, { isActive: !cat.isActive });
    await loadAdminData();
    await onCatalogChanged();
  };

  if (!isAuthed) {
    return (
      <section className="max-w-lg mx-auto px-4 py-12">
        <div className="bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-7 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF3E8] border border-[#EADBC8] flex items-center justify-center text-[#C8833D]">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[#42200E]">
                {authStatus?.needsSetup
                  ? 'راه‌اندازی اولیه رمز مدیریت دلوشا'
                  : 'ورود امن مدیر فروشگاه دلوشا'}
              </h1>
              <p className="text-xs text-[#7A5741]">
                احراز هویت مدیر به صورت کامل در سرور بررسی می‌شود.
              </p>
            </div>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-[#FDECEC] border border-[#F0C2C2] text-xs text-[#8F2424]">
              {authError}
            </div>
          )}

          {authStatus?.needsSetup ? (
            <form onSubmit={handleSetupAdmin} className="space-y-4">
              <p className="text-xs text-[#63422E] leading-6 bg-[#FAF3E8] p-3 rounded-xl border border-[#EADBC8]">
                هنوز رمز عبوری برای مدیر فروشگاه تنظیم نشده است. لطفاً یک رمز عبور اختصاصی انتخاب کنید تا حساب مدیریت قفل و فعال شود.
              </p>
              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-1">رمز عبور مدیریت جدید (حداقل ۶ کاراکتر)</label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-1">تکرار رمز عبور مدیریت</label>
                <input
                  type="password"
                  required
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] rounded-xl bg-[#42200E] text-[#FAF3E8] text-sm font-extrabold"
              >
                {authBusy ? 'در حال ثبت...' : 'ثبت رمز مدیریت و ورود به داشبورد'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginAdmin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-1">رمز عبور مدیر فروشگاه</label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="رمز مدیریت را وارد کنید"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] rounded-xl bg-[#42200E] text-[#FAF3E8] text-sm font-extrabold"
              >
                {authBusy ? 'در حال بررسی...' : 'ورود به پنل مدیریت'}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full min-h-[42px] rounded-xl border border-[#DFCBB3] text-xs font-bold text-[#7A5741]"
          >
            بازگشت به نمای مشتری
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="bg-[#42200E] text-[#FAF3E8] rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-[#D4A153]" />
          <div>
            <h1 className="text-lg md:text-xl font-extrabold">پنل مدیریت قنادی دلوشا (زنجان)</h1>
            <p className="text-xs text-[#DFC29B]">کنترل ظرفیت، بررسی و تایید سفارش‌ها، محصولات و گزارش فروش</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExitAdmin}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAF3E8]/15 text-[#FAF3E8] text-xs font-bold hover:bg-[#FAF3E8]/25"
          >
            نمای فروشگاه مشتری
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              setIsAuthed(false);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#8F2424] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج مدیر</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3.5 rounded-2xl bg-[#EAF4EC] border border-[#C1DEC8] text-xs font-bold text-[#265D36] flex items-center justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="text-[#265D36]">
            بستن
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'dashboard', label: 'داشبورد و گزارش‌ها', icon: BarChart3 },
          { id: 'orders', label: `مدیریت سفارش‌ها (${toPersianDigits(orders.length)})`, icon: Package },
          { id: 'custom_cakes', label: `کیک اختصاصی (${toPersianDigits(customCakes.length)})`, icon: ChefHat },
          { id: 'products', label: 'محصولات و دسته‌بندی‌ها', icon: Edit3 },
          { id: 'android', label: 'کد اندروید و زیرساخت', icon: Smartphone },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 border ${
                tab === t.id
                  ? 'bg-[#C8833D] text-[#FFFDF9] border-[#C8833D]'
                  : 'bg-[#FFFDF9] text-[#42200E] border-[#EADBC8]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'dashboard' && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'در انتظار تایید', value: toPersianDigits(stats.awaitingApprovalCount), accent: 'text-[#8E5310]' },
              { label: 'در انتظار پرداخت', value: toPersianDigits(stats.awaitingPaymentCount), accent: 'text-[#8E5310]' },
              { label: 'در حال آماده‌سازی', value: toPersianDigits(stats.inPreparationCount), accent: 'text-[#42200E]' },
              { label: 'تحویل‌شده', value: toPersianDigits(stats.completedCount), accent: 'text-[#265D36]' },
              { label: 'فروش امروز', value: formatToman(stats.dailySalesToman), accent: 'text-[#42200E]' },
              { label: 'درآمد کل تاییدشده', value: formatToman(stats.totalRevenueToman), accent: 'text-[#265D36]' },
            ].map((kpi, i) => (
              <div key={i} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-4 space-y-1">
                <div className="text-xs text-[#7A5741]">{kpi.label}</div>
                <div className={`text-base md:text-lg font-extrabold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-4">
              <h2 className="text-base font-extrabold text-[#42200E]">پرفروش‌ترین محصولات دلوشا</h2>
              <div className="space-y-2.5">
                {stats.bestSellingProducts.map((bp, idx) => (
                  <div key={bp.id} className="flex items-center justify-between text-sm py-2 border-b border-[#F2E6D7]">
                    <span className="font-bold text-[#42200E]">
                      {toPersianDigits(idx + 1)}. {bp.nameFa}
                    </span>
                    <span className="text-xs text-[#7A5741] tabular-nums">
                      {toPersianDigits(bp.salesCount)} فروش · {formatToman(bp.revenueToman)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-4">
              <h2 className="text-base font-extrabold text-[#42200E]">گزارش فروش ماهانه و وضعیت سفارش‌ها</h2>
              <div className="space-y-2.5">
                {stats.monthlySales.map((m) => (
                  <div key={m.monthFa} className="flex items-center justify-between text-sm py-2 border-b border-[#F2E6D7]">
                    <span className="font-bold text-[#42200E]">{m.monthFa}</span>
                    <span className="text-xs text-[#7A5741] tabular-nums">
                      {toPersianDigits(m.ordersCount)} سفارش · {formatToman(m.revenueToman)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 text-xs text-[#8F2424]">
                  <span>سفارش‌های لغو یا رد شده</span>
                  <strong className="tabular-nums">{toPersianDigits(stats.rejectedOrCancelledCount)} سفارش</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#42200E]">آخرین فعالیت‌های ثبت‌شده مدیر</h3>
            <div className="space-y-1.5 text-xs text-[#63422E]">
              {logs.slice(0, 6).map((l) => (
                <div key={l.id} className="flex justify-between py-1 border-b border-[#F5EBDD]">
                  <span>{l.action} ({l.targetType})</span>
                  <span className="text-[#8C6D58]">{formatIsoDateFa(l.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'همه سفارش‌ها' },
              { id: 'pending_review', label: 'در انتظار بررسی' },
              { id: 'awaiting_payment', label: 'در انتظار پرداخت' },
              { id: 'paid', label: 'پرداخت شده' },
              { id: 'preparing', label: 'در حال آماده‌سازی' },
              { id: 'ready_for_delivery', label: 'آماده تحویل' },
              { id: 'delivered', label: 'تحویل شده' },
              { id: 'rejected', label: 'رد شده' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderStatusFilter(f.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border ${
                  orderStatusFilter === f.id
                    ? 'bg-[#42200E] text-[#FAF3E8] border-[#42200E]'
                    : 'bg-[#FFFDF9] text-[#42200E] border-[#EADBC8]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-3.5">
            {orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              return (
                <div key={order.id} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-base text-[#42200E] tabular-nums">{toPersianDigits(order.orderCode)}</strong>
                        <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${meta.toneClass}`}>
                          {meta.labelFa}
                        </span>
                      </div>
                      <p className="text-xs text-[#63422E] mt-1">
                        مشتری: {order.customerName} ({toPersianDigits(order.customerMobile)}) ·{' '}
                        {order.fulfillmentType === 'delivery' ? `پیک: ${order.deliveryAddress}` : 'تحویل حضوری'}
                      </p>
                      <p className="text-xs text-[#7A5741]">
                        تاریخ و ساعت درخواستی: {order.requestedDate} · {order.requestedTimeRange}
                      </p>
                    </div>

                    <div className="text-left">
                      <div className="text-base font-extrabold text-[#42200E] tabular-nums">
                        {formatToman(order.totalToman)}
                      </div>
                      <div className="text-xs text-[#7A5741]">
                        پرداخت: {order.payment?.status === 'verified' ? 'تاییدشده' : 'در انتظار'}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs bg-[#FAF3E8] rounded-xl p-3 border border-[#EADBC8] space-y-1">
                    {order.items.map((it) => (
                      <div key={it.id} className="flex justify-between">
                        <span>
                          {it.productNameFa} × {toPersianDigits(it.quantity)} ({[it.selectedWeightFa, it.selectedFlavorFa].filter(Boolean).join(' · ')})
                        </span>
                        <span className="font-bold tabular-nums">{formatToman(it.lineTotalToman)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {order.status === 'pending_review' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleApproveOrder(order.id)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#265D36] text-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Check className="w-4 h-4" />
                          <span>تایید سفارش و باز کردن درگاه پرداخت</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectOrderId(order.id)}
                          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#F0C2C2] bg-[#FDECEC] text-[#8F2424] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <X className="w-4 h-4" />
                          <span>رد سفارش با ذکر دلیل</span>
                        </button>
                      </>
                    )}
                    {order.status === 'paid' && (
                      <button
                        type="button"
                        onClick={() => void handleStepOrderStatus(order.id, 'preparing')}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-xs font-bold"
                      >
                        شروع آماده‌سازی و پخت
                      </button>
                    )}
                    {order.status === 'preparing' && (
                      <button
                        type="button"
                        onClick={() => void handleStepOrderStatus(order.id, 'ready_for_delivery')}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#42200E] text-[#FAF3E8] text-xs font-bold"
                      >
                        تغییر به آماده تحویل
                      </button>
                    )}
                    {order.status === 'ready_for_delivery' && (
                      <button
                        type="button"
                        onClick={() => void handleStepOrderStatus(order.id, 'delivered')}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#265D36] text-[#FFFDF9] text-xs font-bold"
                      >
                        ثبت تحویل نهایی به مشتری
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'custom_cakes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {customCakes.map((c) => {
            const meta = CUSTOM_CAKE_STATUS_META[c.status];
            return (
              <div key={c.id} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-bold text-[#42200E]">
                      {c.customerName} · {toPersianDigits(c.customerMobile ?? '')}
                    </div>
                    <div className="text-xs text-[#7A5741]">
                      وزن: {toPersianDigits(c.approxWeightKg)} کیلوگرم · طعم: {c.flavorFa} · تاریخ: {c.desiredDate}
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${meta.toneClass}`}>
                    {meta.labelFa}
                  </span>
                </div>

                {c.referenceImageUrl && (
                  <div className="h-36 rounded-xl overflow-hidden bg-[#F5EBDD]">
                    <SafeImage src={c.referenceImageUrl} alt="طرح مشتری" className="w-full h-full object-cover" />
                  </div>
                )}

                {c.inscriptionText && <p className="text-xs text-[#63422E]">نوشته: {c.inscriptionText}</p>}
                {c.instructions && <p className="text-xs text-[#63422E]">توضیحات: {c.instructions}</p>}

                {c.status === 'pending_quote' && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuoteTarget(c);
                      setQuotePrice('1850000');
                      setQuoteNote('');
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-xs font-bold"
                  >
                    ارسال قیمت پیشنهادی برای مشتری
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-6">
          <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-[#42200E]">مدیریت دسته‌بندی‌ها</h2>
              <form onSubmit={handleCreateCategory} className="flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="نام دسته جدید..."
                  className="min-h-[40px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#42200E] text-[#FAF3E8] text-xs font-bold"
                >
                  افزودن دسته
                </button>
              </form>
            </div>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => void handleToggleCategory(cat)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold ${
                    cat.isActive
                      ? 'bg-[#FAF3E8] border-[#C8833D] text-[#42200E]'
                      : 'bg-[#F3ECE4] border-[#DDD0C3] text-[#8C7564] line-through'
                  }`}
                >
                  {cat.nameFa} ({cat.isActive ? 'فعال' : 'غیرفعال'})
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#42200E]">لیست محصولات قنادی دلوشا</h2>
            <button
              type="button"
              onClick={() => openProductEditor()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن محصول جدید</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p) => (
              <div key={p.id} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-4 space-y-3">
                <div className="flex gap-3">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F5EBDD] shrink-0">
                    <SafeImage src={p.images[0]?.imageUrl} alt={p.nameFa} className="w-full h-full object-cover" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-[#42200E]">{p.nameFa}</div>
                    <div className="text-xs text-[#7A5741] tabular-nums">{formatToman(p.basePriceToman)}</div>
                    <div className="text-xs text-[#63422E]">
                      موجودی: {toPersianDigits(p.stockCount)} · ظرفیت روزانه: {toPersianDigits(p.dailyCapacity)}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openProductEditor(p)}
                    className="flex-1 min-h-[40px] rounded-xl border border-[#DFCBB3] text-xs font-bold text-[#42200E]"
                  >
                    ویرایش
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deloshaApi.deactivateProduct(p.id);
                      await loadAdminData();
                      await onCatalogChanged();
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-[#F0C2C2] text-xs font-bold text-[#8F2424]"
                  >
                    توقف فروش
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'android' && (
        <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 space-y-4 text-sm text-[#42200E]">
          <h2 className="text-lg font-extrabold">کد منبع بومی اندروید (Kotlin / Jetpack Compose) و زیرساخت تولید</h2>
          <p className="text-xs text-[#63422E] leading-7">
            ساختار کامل اپلیکیشن اندروید بومی با معماری MVVM + Retrofit + Navigation Compose + تم RTL کرم، کاراملی و شکلاتی در پوشه <code className="bg-[#FAF3E8] px-1.5 py-0.5 rounded">/android</code> و اسکریپت کامل دیتابیس PostgreSQL در <code className="bg-[#FAF3E8] px-1.5 py-0.5 rounded">/db/migrations/001_initial_schema.sql</code> آماده شده است. همچنین ورک‌فلو گیت‌هاب اکشنز (<code className="bg-[#FAF3E8] px-1.5 py-0.5 rounded">.github/workflows/android-apk.yml</code>) فایل <code className="bg-[#FAF3E8] px-1.5 py-0.5 rounded">app-debug.apk</code> را به‌صورت خودکار می‌سازد.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#FAF3E8] border border-[#EADBC8] space-y-1.5">
              <strong>ماژول‌های اندروید تحویل‌شده:</strong>
              <ul className="list-disc pr-4 space-y-1 text-[#63422E]">
                <li>DeloshaTheme.kt (رنگ‌بندی کرم، کاراملی، شکلاتی + RTL)</li>
                <li>DeloshaApiService.kt (ارتباط Retrofit با همین REST API)</li>
                <li>CustomerScreens.kt (خانه، کاتالوگ، سبد خرید، سفارش‌ها، کیک اختصاصی)</li>
                <li>AdminScreens.kt (تایید/رد سفارش، مدیریت محصولات و گزارش‌ها)</li>
              </ul>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF3E8] border border-[#EADBC8] space-y-1.5">
              <strong>نیازمندی‌های فعال‌سازی محیط Production:</strong>
              <ul className="list-disc pr-4 space-y-1 text-[#63422E]">
                <li>تنظیم <code className="font-mono">DATABASE_URL</code> برای اتصال به PostgreSQL</li>
                <li>تنظیم <code className="font-mono">PAYMENT_GATEWAY_MERCHANT_ID</code> (زرین‌پال)</li>
                <li>تنظیم <code className="font-mono">DELOSHA_MODE=production</code> و <code className="font-mono">ADMIN_PASSCODE</code></li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleRejectOrder} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 max-w-md w-full space-y-4">
            <h3 className="font-extrabold text-[#42200E]">رد سفارش و ثبت دلیل برای مشتری</h3>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="مثلاً تکمیل ظرفیت پخت در تاریخ انتخاب‌شده..."
              className="w-full p-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectOrderId(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                انصراف
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#8F2424] text-white text-xs font-bold">
                ثبت رد سفارش
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quote Custom Cake Modal */}
      {quoteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSendQuote} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 max-w-md w-full space-y-4">
            <h3 className="font-extrabold text-[#42200E]">ارسال قیمت پیشنهادی کیک اختصاصی</h3>
            <div>
              <label className="block text-xs font-bold mb-1">قیمت پیشنهادی (تومان)</label>
              <input
                type="number"
                required
                value={quotePrice}
                onChange={(e) => setQuotePrice(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">توضیحات برای مشتری</label>
              <textarea
                rows={2}
                value={quoteNote}
                onChange={(e) => setQuoteNote(e.target.value)}
                placeholder="جزئیات اجرا و زمان تحویل..."
                className="w-full p-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setQuoteTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                بستن
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#C8833D] text-white text-xs font-bold">
                ارسال پیش‌فاکتور
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Create/Edit Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 max-w-xl w-full space-y-3 my-8"
          >
            <h3 className="font-extrabold text-[#42200E]">
              {editingProduct.id ? 'ویرایش محصول' : 'افزودن محصول جدید'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="نام محصول"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
              <select
                value={prodCategoryId}
                onChange={(e) => setProdCategoryId(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameFa}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder="قیمت پایه (تومان)"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
              <input
                type="number"
                value={prodDiscount}
                onChange={(e) => setProdDiscount(e.target.value)}
                placeholder="قیمت با تخفیف (اختیاری)"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
              <input
                type="number"
                value={prodPrepHours}
                onChange={(e) => setProdPrepHours(e.target.value)}
                placeholder="ساعت آماده‌سازی"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
              <input
                type="number"
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                placeholder="موجودی فعلی"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
              <input
                type="text"
                value={prodWeightLabel}
                onChange={(e) => setProdWeightLabel(e.target.value)}
                placeholder="گزینه وزن (مثلاً ۱ کیلوگرم)"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
              <input
                type="text"
                value={prodFlavorLabel}
                onChange={(e) => setProdFlavorLabel(e.target.value)}
                placeholder="گزینه طعم"
                className="min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
              />
            </div>

            <textarea
              rows={2}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="توضیحات محصول"
              className="w-full p-3 rounded-xl border border-[#DFCBB3] text-sm"
            />
            <input
              type="text"
              value={prodIngredients}
              onChange={(e) => setProdIngredients(e.target.value)}
              placeholder="مواد تشکیل‌دهنده"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
            />
            <input
              type="text"
              value={prodAllergens}
              onChange={(e) => setProdAllergens(e.target.value)}
              placeholder="حساسیت‌زاها"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFCBB3] text-sm"
            />

            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer px-3 py-2 rounded-xl bg-[#FAF3E8] border border-[#DFCBB3]">
                <ImagePlus className="w-4 h-4 text-[#C8833D]" />
                <span>آپلود تصویر محصول</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleAdminImageUpload} />
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={prodAvailable}
                  onChange={(e) => setProdAvailable(e.target.checked)}
                />
                <span>موجود برای سفارش</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingProduct(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                انصراف
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#C8833D] text-white text-xs font-bold">
                ذخیره محصول
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
