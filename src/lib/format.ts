import type { CustomCakeStatus, OrderStatus } from '../types/delosha.ts';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatToman(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString('en-US');
  return `${toPersianDigits(formatted)} تومان`;
}

export function formatNumberFa(value: number): string {
  return toPersianDigits(value.toLocaleString('en-US'));
}

export function formatIsoDateFa(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return toPersianDigits(iso);
  }
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { labelFa: string; toneClass: string; hintFa: string }
> = {
  pending_review: {
    labelFa: 'در انتظار بررسی',
    toneClass: 'bg-[#FDF3E3] text-[#8E5310] border-[#E8CFA8]',
    hintFa: 'سفارش شما در حال بررسی ظرفیت و موجودی توسط مدیر دلوشا است.',
  },
  approved: {
    labelFa: 'تأیید شده',
    toneClass: 'bg-[#EAF4EC] text-[#265D36] border-[#C1DEC8]',
    hintFa: 'سفارش تأیید شد و در حال آماده‌سازی درگاه پرداخت است.',
  },
  awaiting_payment: {
    labelFa: 'در انتظار پرداخت',
    toneClass: 'bg-[#FDF3E3] text-[#8E5310] border-[#E8CFA8]',
    hintFa: 'سفارش تأیید شده است. لطفاً پرداخت را تکمیل کنید.',
  },
  paid: {
    labelFa: 'پرداخت شده',
    toneClass: 'bg-[#EAF4EC] text-[#265D36] border-[#C1DEC8]',
    hintFa: 'پرداخت با موفقیت تأیید شد و به‌زودی پخت آغاز می‌شود.',
  },
  preparing: {
    labelFa: 'در حال آماده‌سازی',
    toneClass: 'bg-[#F5E9D6] text-[#6E3C12] border-[#DFC29B]',
    hintFa: 'شیرینی‌پزهای دلوشا با مواد تازه در حال آماده‌سازی سفارش شما هستند.',
  },
  ready_for_delivery: {
    labelFa: 'آماده تحویل',
    toneClass: 'bg-[#EAF4EC] text-[#265D36] border-[#C1DEC8]',
    hintFa: 'سفارش شما آماده بسته‌بندی و ارسال یا تحویل حضوری است.',
  },
  delivered: {
    labelFa: 'تحویل داده شده',
    toneClass: 'bg-[#EAF4EC] text-[#265D36] border-[#C1DEC8]',
    hintFa: 'سفارش با موفقیت تحویل داده شد. نوش جان!',
  },
  rejected: {
    labelFa: 'رد شده',
    toneClass: 'bg-[#FDECEC] text-[#8F2424] border-[#F0C2C2]',
    hintFa: 'این سفارش توسط مدیر قابل تأیید نبوده است.',
  },
  cancelled: {
    labelFa: 'لغو شده',
    toneClass: 'bg-[#F3ECE4] text-[#6D5547] border-[#DDD0C3]',
    hintFa: 'این سفارش لغو شده است.',
  },
};

export const CUSTOM_CAKE_STATUS_META: Record<
  CustomCakeStatus,
  { labelFa: string; toneClass: string }
> = {
  pending_quote: {
    labelFa: 'در انتظار قیمت‌گذاری مدیر',
    toneClass: 'bg-[#FDF3E3] text-[#8E5310] border-[#E8CFA8]',
  },
  quoted: {
    labelFa: 'قیمت پیشنهادی ارسال شد',
    toneClass: 'bg-[#EAF4EC] text-[#265D36] border-[#C1DEC8]',
  },
  accepted: {
    labelFa: 'تایید مشتری · تبدیل به سفارش',
    toneClass: 'bg-[#EAF4EC] text-[#265D36] border-[#C1DEC8]',
  },
  rejected_by_customer: {
    labelFa: 'رد شده توسط مشتری',
    toneClass: 'bg-[#F3ECE4] text-[#6D5547] border-[#DDD0C3]',
  },
  rejected_by_admin: {
    labelFa: 'غیرقابل اجرا در تاریخ انتخابی',
    toneClass: 'bg-[#FDECEC] text-[#8F2424] border-[#F0C2C2]',
  },
};
