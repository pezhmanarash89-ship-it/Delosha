import React, { useState } from 'react';
import {
  Bell,
  Download,
  Heart,
  Info,
  LogOut,
  MapPin,
  PhoneCall,
  Plus,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { deloshaApi } from '../lib/api.ts';
import { formatIsoDateFa, toPersianDigits } from '../lib/format.ts';
import type { Address, NotificationItem, Product, User } from '../types/delosha.ts';
import { ProductCard } from './ProductCard.tsx';

interface ProfileAccountViewProps {
  user: User | null;
  demoMode: boolean;
  addresses: Address[];
  favorites: string[];
  products: Product[];
  notifications: NotificationItem[];
  onAuthSuccess: (token: string, user: User) => Promise<void>;
  onLogout: () => void;
  onRefreshAccount: () => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onToggleFavorite: (productId: string) => void;
  onOpenAdminPortal: () => void;
}

export const ProfileAccountView: React.FC<ProfileAccountViewProps> = ({
  user,
  demoMode,
  addresses,
  favorites,
  products,
  notifications,
  onAuthSuccess,
  onLogout,
  onRefreshAccount,
  onSelectProduct,
  onQuickAdd,
  onToggleFavorite,
  onOpenAdminPortal,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [subTab, setSubTab] = useState<'profile' | 'addresses' | 'favorites' | 'notifications' | 'about'>('profile');
  const [newTitle, setNewTitle] = useState('');
  const [newAddressLine, setNewAddressLine] = useState('');
  const [newPostalCode, setNewPostalCode] = useState('');
  const [addrError, setAddrError] = useState<string | null>(null);

  const favoriteProducts = products.filter((p) => favorites.includes(p.id));
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res =
        authTab === 'login'
          ? await deloshaApi.login({ mobile, password })
          : await deloshaApi.register({ fullName, mobile, password, city: 'زنجان' });
      await onAuthSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ورود به حساب');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDemoLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await deloshaApi.demoCustomerLogin();
      await onAuthSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ورود دمو');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    try {
      await deloshaApi.createAddress({
        title: newTitle,
        city: 'زنجان',
        addressLine: newAddressLine,
        postalCode: newPostalCode,
        isDefault: addresses.length === 0,
      });
      setNewTitle('');
      setNewAddressLine('');
      setNewPostalCode('');
      await onRefreshAccount();
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'خطا در ثبت نشانی');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    await deloshaApi.deleteAddress(id);
    await onRefreshAccount();
  };

  const handleReadNotification = async (id: string) => {
    await deloshaApi.markNotificationRead(id, false);
    await onRefreshAccount();
  };

  return (
    <section className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {!user ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-extrabold text-[#42200E]">حساب کاربری مشتریان دلوشا</h1>
              <div className="flex gap-1 p-1 bg-[#FAF3E8] rounded-xl border border-[#EADBC8]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    authTab === 'login' ? 'bg-[#42200E] text-[#FAF3E8]' : 'text-[#7A5741]'
                  }`}
                >
                  ورود
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    authTab === 'register' ? 'bg-[#42200E] text-[#FAF3E8]' : 'text-[#7A5741]'
                  }`}
                >
                  ثبت‌نام
                </button>
              </div>
            </div>

            {authError && (
              <div className="p-3.5 rounded-xl bg-[#FDECEC] border border-[#F0C2C2] text-xs text-[#8F2424]">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authTab === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-1.5">نام و نام خانوادگی</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثلاً سارا محمدی"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-1.5">شماره موبایل</label>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="09123456789"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#42200E] mb-1.5">رمز عبور</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="حداقل ۶ کاراکتر"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-extrabold hover:bg-[#A96928]"
              >
                {authBusy ? 'لطفاً صبر کنید...' : authTab === 'login' ? 'ورود به حساب' : 'ایجاد حساب کاربری'}
              </button>
            </form>

            {demoMode && (
              <div className="pt-4 border-t border-[#F0E3D3] space-y-2">
                <p className="text-xs text-[#7A5741]">حالت آزمایشی (Demo Mode) فعال است:</p>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleDemoLogin()}
                  className="w-full min-h-[44px] rounded-xl border border-[#C8833D] bg-[#FAF3E8] text-[#42200E] text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-[#F3E4CE]"
                >
                  <UserCheck className="w-4 h-4 text-[#C8833D]" />
                  <span>ورود سریع با حساب مشتری نمونه (سارا محمدی · ۰۹۱۲۳۴۵۶۷۸۹)</span>
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-6 space-y-3">
              <h2 className="text-base font-extrabold text-[#42200E] flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#C8833D]" />
                <span>پنل مدیریت فروشگاه دلوشا</span>
              </h2>
              <p className="text-xs text-[#63422E] leading-6">
                مدیر قنادی می‌تواند از همین اپلیکیشن برای بررسی و تأیید سفارش‌ها، مدیریت محصولات، قیمت‌گذاری کیک‌های اختصاصی و مشاهده گزارش فروش استفاده کند.
              </p>
              <button
                type="button"
                onClick={onOpenAdminPortal}
                className="w-full min-h-[44px] rounded-xl bg-[#42200E] text-[#FAF3E8] text-xs font-bold hover:bg-[#5B2E16]"
              >
                ورود به بخش مدیریت فروشگاه
              </button>
            </div>

            {!isInstalled && (isInstallable || isIOS) && (
              <div className="bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#42200E]">نصب اپلیکیشن دلوشا روی گوشی</h3>
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="w-full min-h-[44px] rounded-xl bg-[#C8833D] text-[#FFFDF9] text-xs font-bold inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>نصب مستقیم نسخه وب‌اپلیکیشن</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(true)}
                    className="w-full min-h-[44px] rounded-xl border border-[#DFCBB3] text-xs font-bold text-[#42200E]"
                  >
                    راهنمای افزودن به صفحه اصلی آیفون
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-extrabold text-[#42200E]">{user.fullName}</h1>
              <p className="text-xs text-[#7A5741] mt-1">
                {toPersianDigits(user.mobile)} · {user.city}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF3E8] border border-[#DFCBB3] text-xs font-bold text-[#42200E] inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-[#C8833D]" />
                  <span>نصب اپلیکیشن</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAdminPortal}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#42200E] text-[#FAF3E8] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Shield className="w-4 h-4" />
                <span>پنل مدیر فروشگاه</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#F0C2C2] text-[#8F2424] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'profile', label: 'اطلاعات حساب' },
              { id: 'addresses', label: `آدرس‌های من (${toPersianDigits(addresses.length)})` },
              { id: 'favorites', label: `علاقه‌مندی‌ها (${toPersianDigits(favoriteProducts.length)})` },
              { id: 'notifications', label: `اعلان‌ها (${toPersianDigits(unreadCount)})` },
              { id: 'about', label: 'پشتیبانی و درباره دلوشا' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as typeof subTab)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                  subTab === tab.id
                    ? 'bg-[#C8833D] text-[#FFFDF9] border-[#C8833D]'
                    : 'bg-[#FFFDF9] text-[#42200E] border-[#EADBC8]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {subTab === 'profile' && (
            <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 space-y-3 text-sm">
              <div className="flex justify-between py-2 border-b border-[#F2E6D7]">
                <span className="text-[#7A5741]">نام کامل</span>
                <strong className="text-[#42200E]">{user.fullName}</strong>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F2E6D7]">
                <span className="text-[#7A5741]">شماره موبایل</span>
                <strong className="text-[#42200E] tabular-nums">{toPersianDigits(user.mobile)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#7A5741]">شهر سرویس‌دهی</span>
                <strong className="text-[#42200E]">{user.city}</strong>
              </div>
            </div>
          )}

          {subTab === 'addresses' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAddAddress}
                className="lg:col-span-5 bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-3"
              >
                <h3 className="text-sm font-extrabold text-[#42200E]">افزودن نشانی جدید در زنجان</h3>
                {addrError && <p className="text-xs text-[#8F2424]">{addrError}</p>}
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="عنوان (مثلاً منزل یا محل کار)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
                <textarea
                  rows={2}
                  required
                  value={newAddressLine}
                  onChange={(e) => setNewAddressLine(e.target.value)}
                  placeholder="نشانی کامل در زنجان..."
                  className="w-full p-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
                <input
                  type="text"
                  value={newPostalCode}
                  onChange={(e) => setNewPostalCode(e.target.value)}
                  placeholder="کد پستی (اختیاری)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-[#C8833D] text-[#FFFDF9] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>ذخیره نشانی</span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-4 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#C8833D] shrink-0 mt-1" />
                      <div>
                        <div className="font-bold text-sm text-[#42200E]">{a.title} ({a.city})</div>
                        <p className="text-xs text-[#63422E] mt-1">{a.addressLine}</p>
                        {a.postalCode && (
                          <span className="text-[11px] text-[#8C6D58]">کد پستی: {toPersianDigits(a.postalCode)}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(a.id)}
                      aria-label="حذف نشانی"
                      className="min-w-[40px] min-h-[40px] rounded-xl text-[#8F2424] hover:bg-[#FDECEC] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === 'favorites' && (
            <div>
              {favoriteProducts.length === 0 ? (
                <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-8 text-center text-sm text-[#7A5741]">
                  <Heart className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  هنوز محصولی به لیست علاقه‌مندی‌ها اضافه نکرده‌اید.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {favoriteProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      isFavorite={true}
                      onSelect={onSelectProduct}
                      onQuickAdd={onQuickAdd}
                      onToggleFavorite={onToggleFavorite}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {subTab === 'notifications' && (
            <div className="space-y-3">
              {notifications.length === 0 ? (
                <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-8 text-center text-sm text-[#7A5741]">
                  اعلان جدیدی وجود ندارد.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-4 flex items-start justify-between gap-3 ${
                      n.isRead ? 'bg-[#FFFDF9] border-[#EADBC8]' : 'bg-[#FDF3E3] border-[#DFB985]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <Bell className="w-4 h-4 text-[#C8833D] shrink-0 mt-1" />
                      <div>
                        <div className="font-bold text-sm text-[#42200E]">{n.titleFa}</div>
                        <p className="text-xs text-[#63422E] mt-1">{n.bodyFa}</p>
                        <span className="text-[11px] text-[#8C6D58]">{formatIsoDateFa(n.createdAt)}</span>
                      </div>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => void handleReadNotification(n.id)}
                        className="text-xs font-bold text-[#A96928] whitespace-nowrap"
                      >
                        خوانده شد
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === 'about' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-3">
                <h3 className="font-extrabold text-[#42200E] flex items-center gap-2">
                  <Info className="w-5 h-5 text-[#C8833D]" />
                  <span>درباره دلوشا؛ هنر شیرین لحظه‌ها</span>
                </h3>
                <p className="text-sm text-[#63422E] leading-7">
                  قنادی بوتیک و خانگی دلوشا در شهر زنجان، با تمرکز بر پخت روزانه کیک‌ها، چیزکیک‌ها و دسرهای دست‌ساز با کره حیوانی تازه، شکلات بلژیکی و مغزهای اصیل ایرانی فعالیت می‌کند.
                </p>
              </div>
              <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-3">
                <h3 className="font-extrabold text-[#42200E] flex items-center gap-2">
                  <PhoneCall className="w-5 h-5 text-[#C8833D]" />
                  <span>پشتیبانی و ارتباط مستقیم</span>
                </h3>
                <p className="text-sm text-[#63422E]">شماره تماس کارگاه زنجان: ۰۹۱۴-۰۰۰-۰۰۰۰</p>
                <p className="text-sm text-[#63422E]">ساعات پاسخ‌گویی: همه‌روزه ۹:۰۰ تا ۲۱:۰۰</p>
                <p className="text-xs text-[#7A5741]">نشانی: زنجان، شهرک کارمندان، کارگاه خانگی دلوشا</p>
              </div>
            </div>
          )}
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#FFFDF9] rounded-2xl p-6 max-w-sm w-full space-y-3 border border-[#EADBC8]">
            <h3 className="font-bold text-[#42200E]">نصب دلوشا روی آیفون و آیپد</h3>
            <p className="text-xs text-[#63422E] leading-6">
              ۱. دکمه Share در نوار پایین مرورگر سافاری را لمس کنید.<br />
              ۲. گزینه Add to Home Screen را انتخاب کنید.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-[#42200E] text-[#FAF3E8] text-xs font-bold"
            >
              بستن
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
