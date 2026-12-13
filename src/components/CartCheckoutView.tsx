import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import { deloshaApi } from '../lib/api.ts';
import { formatToman, toPersianDigits } from '../lib/format.ts';
import type { Address, CartItem, Order, Product, User } from '../types/delosha.ts';
import { SafeImage } from './DeloshaLogo.tsx';

interface CartCheckoutViewProps {
  cart: CartItem[];
  products: Product[];
  user: User | null;
  addresses: Address[];
  onUpdateQty: (cartItemId: string, delta: number) => void;
  onUpdateOptions: (cartItemId: string, product: Product, weightId?: string, flavorId?: string) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  onOrderCreated: (order: Order) => void;
  onRequireAuth: () => void;
  onBrowseProducts: () => void;
}

const TIME_SLOTS = [
  '۱۰:۰۰ تا ۱۲:۰۰',
  '۱۲:۰۰ تا ۱۴:۰۰',
  '۱۶:۰۰ تا ۱۸:۰۰',
  '۱۸:۰۰ تا ۲۰:۰۰',
];

export const CartCheckoutView: React.FC<CartCheckoutViewProps> = ({
  cart,
  products,
  user,
  addresses,
  onUpdateQty,
  onUpdateOptions,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
  onRequireAuth,
  onBrowseProducts,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'review'>('cart');
  const [customerName, setCustomerName] = useState(user?.fullName ?? '');
  const [customerMobile, setCustomerMobile] = useState(user?.mobile ?? '');
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [requestedDate, setRequestedDate] = useState('۱۴۰۵/۰۹/۲۹');
  const [requestedTimeRange, setRequestedTimeRange] = useState(TIME_SLOTS[2]);
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.fullName);
      setCustomerMobile((prev) => prev || user.mobile);
    }
  }, [user]);

  useEffect(() => {
    const def = addresses.find((a) => a.isDefault) ?? addresses[0];
    if (def && !deliveryAddress) {
      setDeliveryAddress(`${def.city}، ${def.addressLine}`);
    }
  }, [addresses, deliveryAddress]);

  const subtotal = cart.reduce((sum, item) => sum + item.unitPriceToman * item.quantity, 0);
  const deliveryFee = fulfillmentType === 'pickup' || subtotal >= 1500000 || subtotal === 0 ? 0 : 85000;
  const total = subtotal + deliveryFee;

  if (cart.length === 0) {
    return (
      <section className="max-w-3xl mx-auto py-12 px-4 text-center">
        <div className="bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-10 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FAF3E8] flex items-center justify-center text-[#C8833D]">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-[#42200E]">سبد خرید شما هنوز خالی است</h2>
          <p className="text-sm text-[#7A5741] max-w-md mx-auto leading-7">
            کیک‌ها، چیزکیک‌ها و شیرینی‌های خانگی دلوشا هر روز به صورت تازه در زنجان آماده می‌شوند.
          </p>
          <button
            type="button"
            onClick={onBrowseProducts}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-bold hover:bg-[#A96928] transition-colors"
          >
            مشاهده محصولات دلوشا
          </button>
        </div>
      </section>
    );
  }

  const handleProceedToCheckout = () => {
    setError(null);
    if (!user) {
      onRequireAuth();
      return;
    }
    setStep('checkout');
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (customerName.trim().length < 2) {
      setError('لطفاً نام و نام خانوادگی تحویل‌گیرنده را وارد کنید.');
      return;
    }
    if (!/^09\d{9}$/.test(customerMobile.trim())) {
      setError('شماره موبایل معتبر نیست (مثال: 09123456789).');
      return;
    }
    if (fulfillmentType === 'delivery' && deliveryAddress.trim().length < 6) {
      setError('لطفاً نشانی دقیق تحویل در شهر زنجان را وارد کنید.');
      return;
    }
    if (!requestedDate.trim()) {
      setError('تاریخ تحویل مورد نظر را مشخص کنید.');
      return;
    }
    setStep('review');
  };

  const handleSubmitOrder = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const order = await deloshaApi.createOrder({
        idempotencyKey,
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim(),
        fulfillmentType,
        deliveryAddress:
          fulfillmentType === 'delivery'
            ? deliveryAddress.trim()
            : 'تحویل حضوری از کارگاه دلوشا (زنجان)',
        requestedDate: requestedDate.trim(),
        requestedTimeRange,
        instructions: instructions.trim(),
        items: cart.map((c) => ({
          productId: c.productId,
          quantity: c.quantity,
          weightOptionId: c.weightOptionId,
          flavorOptionId: c.flavorOptionId,
          selectedWeightFa: c.selectedWeightFa,
          selectedFlavorFa: c.selectedFlavorFa,
        })),
      });
      onClearCart();
      onOrderCreated(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت سفارش');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#42200E]">
            {step === 'cart' ? 'سبد خرید' : step === 'checkout' ? 'اطلاعات ارسال و زمان تحویل' : 'بازبینی نهایی و ثبت سفارش'}
          </h1>
          <p className="text-xs text-[#7A5741] mt-1">
            تمامی سفارش‌ها پس از بررسی ظرفیت تولید توسط مدیریت دلوشا تأیید و سپس پرداخت می‌شوند.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          {(['cart', 'checkout', 'review'] as const).map((s, idx) => (
            <button
              key={s}
              type="button"
              disabled={s === 'review' && step === 'cart'}
              onClick={() => {
                if (s === 'cart') setStep('cart');
                else if (s === 'checkout' && user) setStep('checkout');
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg border transition-colors ${
                step === s
                  ? 'bg-[#42200E] text-[#FAF3E8] border-[#42200E]'
                  : 'bg-[#FFFDF9] text-[#7A5741] border-[#EADBC8]'
              }`}
            >
              {toPersianDigits(idx + 1)}. {s === 'cart' ? 'سبد خرید' : s === 'checkout' ? 'نشانی و زمان' : 'تایید نهایی'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#FDECEC] border border-[#F0C2C2] text-[#8F2424] text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          {step === 'cart' && (
            <div className="space-y-3">
              {cart.map((item) => {
                const product = products.find((p) => p.id === item.productId);
                const weightOpts = product?.options.filter((o) => o.optionType === 'weight' || o.optionType === 'size') ?? [];
                const flavorOpts = product?.options.filter((o) => o.optionType === 'flavor') ?? [];

                return (
                  <div
                    key={item.cartItemId}
                    className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-4 flex flex-col sm:flex-row gap-4 justify-between"
                  >
                    <div className="flex gap-4">
                      <div className="w-24 h-24 rounded-xl overflow-hidden bg-[#F5EBDD] shrink-0 border border-[#EADBC8]">
                        <SafeImage src={item.imageUrl} alt={item.productNameFa} className="w-full h-full object-cover" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="font-bold text-[#42200E] text-base">{item.productNameFa}</h3>
                        {product && (weightOpts.length > 0 || flavorOpts.length > 0) ? (
                          <div className="flex flex-wrap gap-2">
                            {weightOpts.length > 0 && (
                              <select
                                aria-label="تغییر وزن"
                                value={item.weightOptionId ?? ''}
                                onChange={(e) =>
                                  onUpdateOptions(item.cartItemId, product, e.target.value, item.flavorOptionId)
                                }
                                className="text-xs bg-[#FAF3E8] border border-[#DFCBB3] rounded-lg px-2.5 py-1.5 text-[#42200E]"
                              >
                                {weightOpts.map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.labelFa}
                                  </option>
                                ))}
                              </select>
                            )}
                            {flavorOpts.length > 0 && (
                              <select
                                aria-label="تغییر طعم"
                                value={item.flavorOptionId ?? ''}
                                onChange={(e) =>
                                  onUpdateOptions(item.cartItemId, product, item.weightOptionId, e.target.value)
                                }
                                className="text-xs bg-[#FAF3E8] border border-[#DFCBB3] rounded-lg px-2.5 py-1.5 text-[#42200E]"
                              >
                                {flavorOpts.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.labelFa}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-[#7A5741]">
                            {[item.selectedWeightFa, item.selectedFlavorFa].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        <p className="text-sm font-bold text-[#A96928] tabular-nums">
                          {formatToman(item.unitPriceToman)}
                        </p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3">
                      <div className="flex items-center border border-[#DFCBB3] rounded-xl bg-[#FAF3E8]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.cartItemId, -1)}
                          aria-label="کاهش تعداد"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#42200E]"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center font-bold text-sm tabular-nums">
                          {toPersianDigits(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.cartItemId, 1)}
                          aria-label="افزایش تعداد"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#42200E]"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-extrabold text-[#42200E] tabular-nums">
                          {formatToman(item.unitPriceToman * item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartItemId)}
                          aria-label="حذف از سبد"
                          className="min-w-[40px] min-h-[40px] rounded-xl text-[#8F2424] hover:bg-[#FDECEC] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {step === 'checkout' && (
            <form onSubmit={handleProceedToReview} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-1.5">نام و نام خانوادگی تحویل‌گیرنده</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="مثلاً سارا محمدی"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-[#42200E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-1.5">شماره موبایل جهت هماهنگی</label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={customerMobile}
                    onChange={(e) => setCustomerMobile(e.target.value)}
                    placeholder="09123456789"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-[#42200E] text-left"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-2">روش دریافت سفارش (محدوده زنجان)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFulfillmentType('delivery')}
                    className={`min-h-[52px] p-3.5 rounded-xl border text-right flex items-center gap-3 transition-colors ${
                      fulfillmentType === 'delivery'
                        ? 'bg-[#F7E8D4] border-[#C8833D] text-[#42200E]'
                        : 'bg-[#FAF3E8]/50 border-[#EADBC8] text-[#7A5741]'
                    }`}
                  >
                    <Truck className="w-5 h-5 text-[#C8833D] shrink-0" />
                    <div>
                      <div className="text-sm font-bold">ارسال با پیک اختصاصی در زنجان</div>
                      <div className="text-xs opacity-80">بالای ۱.۵ میلیون تومان رایگان · عادی ۸۵,۰۰۰ تومان</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentType('pickup')}
                    className={`min-h-[52px] p-3.5 rounded-xl border text-right flex items-center gap-3 transition-colors ${
                      fulfillmentType === 'pickup'
                        ? 'bg-[#F7E8D4] border-[#C8833D] text-[#42200E]'
                        : 'bg-[#FAF3E8]/50 border-[#EADBC8] text-[#7A5741]'
                    }`}
                  >
                    <Store className="w-5 h-5 text-[#C8833D] shrink-0" />
                    <div>
                      <div className="text-sm font-bold">تحویل حضوری از کارگاه دلوشا</div>
                      <div className="text-xs opacity-80">بدون هزینه ارسال · شهرک کارمندان زنجان</div>
                    </div>
                  </button>
                </div>
              </div>

              {fulfillmentType === 'delivery' && (
                <div className="space-y-2.5">
                  <label className="block text-xs font-bold text-[#42200E]">نشانی تحویل در شهر زنجان</label>
                  {addresses.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {addresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => setDeliveryAddress(`${addr.city}، ${addr.addressLine}`)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8] text-xs font-medium text-[#42200E] inline-flex items-center gap-1.5 hover:border-[#C8833D]"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#C8833D]" />
                          <span>{addr.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="زنجان، خیابان، کوچه، پلاک و واحد"
                    className="w-full p-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-[#42200E]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-1.5">تاریخ تحویل درخواستی</label>
                  <input
                    type="text"
                    required
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    placeholder="۱۴۰۵/۰۹/۲۹"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-[#42200E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-1.5">بازه زمانی تحویل</label>
                  <select
                    value={requestedTimeRange}
                    onChange={(e) => setRequestedTimeRange(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-[#42200E]"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-1.5">توضیحات تکمیلی (متن روی کارت تبریک، حساسیت‌ها و ...)</label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="مثلاً متن تبریک یا درخواست شمع اضافه..."
                  className="w-full p-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-[#42200E]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="min-h-[44px] px-5 py-2 rounded-xl border border-[#DFCBB3] text-sm font-bold text-[#42200E]"
                >
                  بازگشت به سبد
                </button>
                <button
                  type="submit"
                  className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#42200E] text-[#FAF3E8] text-sm font-bold hover:bg-[#5B2E16]"
                >
                  ادامه و بازبینی سفارش
                </button>
              </div>
            </form>
          )}

          {step === 'review' && (
            <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 space-y-5">
              <h2 className="text-lg font-extrabold text-[#42200E]">پیش‌نمایش سفارش پیش از ثبت</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm bg-[#FAF3E8] rounded-2xl p-4 border border-[#EADBC8]">
                <div>
                  <span className="text-xs text-[#7A5741] block">تحویل‌گیرنده</span>
                  <strong className="text-[#42200E]">{customerName} · {toPersianDigits(customerMobile)}</strong>
                </div>
                <div>
                  <span className="text-xs text-[#7A5741] block">زمان درخواستی</span>
                  <strong className="text-[#42200E]">{requestedDate} · ساعت {requestedTimeRange}</strong>
                </div>
                <div className="md:col-span-2">
                  <span className="text-xs text-[#7A5741] block">نحوه تحویل و نشانی</span>
                  <strong className="text-[#42200E]">
                    {fulfillmentType === 'pickup' ? 'تحویل حضوری از کارگاه دلوشا (زنجان)' : deliveryAddress}
                  </strong>
                </div>
                {instructions && (
                  <div className="md:col-span-2">
                    <span className="text-xs text-[#7A5741] block">توضیحات شما</span>
                    <span className="text-[#42200E]">{instructions}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {cart.map((it) => (
                  <div key={it.cartItemId} className="flex items-center justify-between text-sm py-2 border-b border-[#F2E6D7]">
                    <div>
                      <span className="font-bold text-[#42200E]">{it.productNameFa}</span>
                      <span className="text-xs text-[#7A5741] mr-2">
                        ({toPersianDigits(it.quantity)} عدد {[it.selectedWeightFa, it.selectedFlavorFa].filter(Boolean).join(' · ')})
                      </span>
                    </div>
                    <span className="font-bold tabular-nums">{formatToman(it.unitPriceToman * it.quantity)}</span>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-[#FDF3E3] border border-[#E8CFA8] text-xs text-[#6E3C12] leading-6 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#C8833D] shrink-0 mt-0.5" />
                <div>
                  <strong>نکته مهم فرآیند سفارش دلوشا:</strong> در این مرحله هیچ وجهی از شما کسر نمی‌شود. پس از ثبت سفارش، مدیر قنادی ظرفیت تولید و تاریخ انتخابی را بررسی و تأیید می‌کند؛ سپس دکمه پرداخت اینترنتی برای شما فعال خواهد شد.
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="min-h-[44px] px-5 py-2 rounded-xl border border-[#DFCBB3] text-sm font-bold text-[#42200E]"
                >
                  ویرایش اطلاعات
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitOrder}
                  className="min-h-[48px] px-7 py-3 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-extrabold hover:bg-[#A96928] disabled:opacity-60"
                >
                  {submitting ? 'در حال ثبت سفارش...' : 'ثبت نهایی سفارش برای بررسی مدیر'}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-4 sticky top-24">
          <h3 className="text-base font-extrabold text-[#42200E] pb-3 border-b border-[#F0E3D3]">خلاصه فاکتور</h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-[#63422E]">
              <span>جمع اقلام ({toPersianDigits(cart.reduce((s, c) => s + c.quantity, 0))} عدد)</span>
              <span className="font-semibold tabular-nums">{formatToman(subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#63422E]">
              <span>هزینه ارسال در زنجان</span>
              <span className="font-semibold tabular-nums">
                {deliveryFee === 0 ? 'رایگان' : formatToman(deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#EADBC8] text-base font-extrabold text-[#42200E]">
              <span>مبلغ کل قابل بررسی</span>
              <span className="tabular-nums">{formatToman(total)}</span>
            </div>
          </div>

          {step === 'cart' && (
            <button
              type="button"
              onClick={handleProceedToCheckout}
              className="w-full min-h-[48px] rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-extrabold hover:bg-[#A96928] transition-colors"
            >
              {user ? 'ادامه فرآیند ثبت سفارش' : 'ورود و ادامه ثبت سفارش'}
            </button>
          )}
        </aside>
      </div>
    </section>
  );
};
