import React, { useState } from 'react';
import { CakeSlice, Check, ImagePlus, Send, X } from 'lucide-react';
import { deloshaApi } from '../lib/api.ts';
import { CUSTOM_CAKE_STATUS_META, formatToman, toPersianDigits } from '../lib/format.ts';
import type { CustomCakeRequest, Order } from '../types/delosha.ts';
import { SafeImage } from './DeloshaLogo.tsx';

interface CustomCakeViewProps {
  requests: CustomCakeRequest[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onRefresh: () => Promise<void>;
  onOrderCreatedFromQuote: (order: Order) => void;
}

const FLAVORS = [
  'کارامل نمکی و فندق',
  'پسته و زعفران کلاسیک',
  'شکلات تلخ بلژیکی و بری',
  'وانیل ماداگاسکار و توت‌فرنگی',
  'ردولوت و کرم پنیر',
];

export const CustomCakeView: React.FC<CustomCakeViewProps> = ({
  requests,
  isAuthenticated,
  onRequireAuth,
  onRefresh,
  onOrderCreatedFromQuote,
}) => {
  const [referenceImageUrl, setReferenceImageUrl] = useState('');
  const [approxWeightKg, setApproxWeightKg] = useState('2');
  const [flavorFa, setFlavorFa] = useState(FLAVORS[0]);
  const [inscriptionText, setInscriptionText] = useState('');
  const [desiredDate, setDesiredDate] = useState('۱۴۰۵/۱۰/۰۵');
  const [instructions, setInstructions] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const res = await deloshaApi.uploadImage(file, false);
      setReferenceImageUrl(res.imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در آپلود تصویر');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await deloshaApi.createCustomCake({
        referenceImageUrl,
        approxWeightKg: Number(approxWeightKg),
        flavorFa,
        inscriptionText,
        desiredDate,
        instructions,
      });
      setInscriptionText('');
      setInstructions('');
      setReferenceImageUrl('');
      setMessage('درخواست کیک اختصاصی شما ثبت شد. مدیر دلوشا پس از بررسی طرح، قیمت پیشنهادی را ارسال می‌کند.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت درخواست');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondQuote = async (id: string, decision: 'accept' | 'reject') => {
    setError(null);
    try {
      const res = await deloshaApi.respondToCustomCake(id, {
        decision,
        fulfillmentType: 'pickup',
      });
      await onRefresh();
      if (decision === 'accept' && res.order) {
        onOrderCreatedFromQuote(res.order);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت پاسخ');
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#42200E]">سفارش کیک اختصاصی دلوشا</h1>
        <p className="text-xs text-[#7A5741] mt-1">
          طرح دلخواه خود را ارسال کنید تا پس از برآورد هزینه و تأیید شما، فرآیند سفارش و پخت آغاز شود.
        </p>
      </div>

      {message && (
        <div className="p-4 rounded-2xl bg-[#EAF4EC] border border-[#C1DEC8] text-sm text-[#265D36]">
          {message}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-2xl bg-[#FDECEC] border border-[#F0C2C2] text-sm text-[#8F2424]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-4"
        >
          <h2 className="text-base font-extrabold text-[#42200E] flex items-center gap-2">
            <CakeSlice className="w-5 h-5 text-[#C8833D]" />
            <span>فرم ثبت طرح اختصاصی</span>
          </h2>

          <div>
            <label className="block text-xs font-bold text-[#42200E] mb-1.5">تصویر نمونه (اختیاری)</label>
            <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-[#C8833D] bg-[#FAF3E8]/60 cursor-pointer hover:bg-[#FAF3E8]">
              {referenceImageUrl ? (
                <div className="w-full h-40 rounded-xl overflow-hidden">
                  <SafeImage src={referenceImageUrl} alt="طرح نمونه" className="w-full h-full object-cover" />
                </div>
              ) : (
                <>
                  <ImagePlus className="w-6 h-6 text-[#C8833D]" />
                  <span className="text-xs font-medium text-[#63422E]">
                    {uploading ? 'در حال آپلود تصویر...' : 'انتخاب عکس از گالری (JPG / PNG)'}
                  </span>
                </>
              )}
              <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#42200E] mb-1.5">وزن تقریبی (کیلوگرم)</label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="20"
                required
                value={approxWeightKg}
                onChange={(e) => setApproxWeightKg(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#42200E] mb-1.5">تاریخ تحویل</label>
              <input
                type="text"
                required
                value={desiredDate}
                onChange={(e) => setDesiredDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#42200E] mb-1.5">طعم پایه کیک</label>
            <select
              value={flavorFa}
              onChange={(e) => setFlavorFa(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
            >
              {FLAVORS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#42200E] mb-1.5">متن نوشته روی کیک</label>
            <input
              type="text"
              value={inscriptionText}
              onChange={(e) => setInscriptionText(e.target.value)}
              placeholder="مثلاً تولدت مبارک یا سالگرد پیوندمان"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#42200E] mb-1.5">توضیحات طراحی و رنگ‌بندی</label>
            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="رنگ خامه، گل‌آرایی، تعداد طبقات یا نکات ویژه..."
              className="w-full p-3 rounded-xl border border-[#DFCBB3] bg-[#FAF3E8]/50 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full min-h-[48px] rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#A96928] disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'در حال ارسال...' : isAuthenticated ? 'ارسال درخواست برای استعلام قیمت' : 'ورود و ارسال درخواست'}</span>
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#42200E]">درخواست‌های کیک اختصاصی شما</h2>
          {!isAuthenticated ? (
            <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 text-sm text-[#7A5741]">
              برای مشاهده پیش‌فاکتورها و وضعیت درخواست‌های خود وارد حساب کاربری شوید.
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-6 text-sm text-[#7A5741]">
              هنوز درخواست کیک اختصاصی ثبت نکرده‌اید.
            </div>
          ) : (
            requests.map((req) => {
              const meta = CUSTOM_CAKE_STATUS_META[req.status];
              return (
                <div key={req.id} className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#42200E] text-sm">
                        کیک {toPersianDigits(req.approxWeightKg)} کیلویی · {req.flavorFa}
                      </div>
                      <div className="text-xs text-[#7A5741] mt-0.5">تاریخ تحویل: {req.desiredDate}</div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${meta.toneClass}`}>
                      {meta.labelFa}
                    </span>
                  </div>

                  {req.referenceImageUrl && (
                    <div className="h-32 w-full rounded-xl overflow-hidden bg-[#F5EBDD]">
                      <SafeImage src={req.referenceImageUrl} alt="طرح درخواستی" className="w-full h-full object-cover" />
                    </div>
                  )}

                  {req.inscriptionText && (
                    <p className="text-xs text-[#63422E]">
                      <strong>نوشته روی کیک: </strong>
                      {req.inscriptionText}
                    </p>
                  )}

                  {req.proposedPriceToman !== null && (
                    <div className="p-3.5 rounded-xl bg-[#FAF3E8] border border-[#EADBC8] space-y-2">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-[#7A5741]">قیمت پیشنهادی مدیر دلوشا:</span>
                        <strong className="text-[#42200E] text-base tabular-nums">
                          {formatToman(req.proposedPriceToman)}
                        </strong>
                      </div>
                      {req.adminNote && <p className="text-xs text-[#63422E]">{req.adminNote}</p>}

                      {req.status === 'quoted' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleRespondQuote(req.id, 'accept')}
                            className="flex-1 min-h-[42px] rounded-xl bg-[#265D36] text-[#FFFDF9] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <Check className="w-4 h-4" />
                            <span>پذیرش قیمت و ثبت سفارش</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRespondQuote(req.id, 'reject')}
                            className="min-h-[42px] px-4 rounded-xl border border-[#F0C2C2] text-[#8F2424] text-xs font-bold inline-flex items-center gap-1"
                          >
                            <X className="w-4 h-4" />
                            <span>انصراف</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
