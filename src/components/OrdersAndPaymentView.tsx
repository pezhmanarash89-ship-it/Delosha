import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { deloshaApi } from '../lib/api.ts';
import { formatIsoDateFa, formatToman, ORDER_STATUS_META, toPersianDigits } from '../lib/format.ts';
import type { Order } from '../types/delosha.ts';

interface OrdersAndPaymentViewProps {
  orders: Order[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onRefreshOrders: () => Promise<void>;
}

export const OrdersAndPaymentView: React.FC<OrdersAndPaymentViewProps> = ({
  orders,
  isAuthenticated,
  onRequireAuth,
  onRefreshOrders,
}) => {
  const [gatewaySession, setGatewaySession] = useState<{
    authority: string;
    orderId: string;
    orderCode: string;
    amountToman: number;
    isSimulated: boolean;
  } | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!isAuthenticated) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-12 text-center">
        <div className="bg-[#FFFDF9] rounded-3xl border border-[#EADBC8] p-8 space-y-4">
          <h2 className="text-xl font-extrabold text-[#42200E]">پیگیری سفارش‌ها</h2>
          <p className="text-sm text-[#7A5741]">
            برای مشاهده وضعیت بررسی مدیر، تاریخچه سفارش‌ها و پرداخت سفارش‌های تأییدشده وارد حساب کاربری خود شوید.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#C8833D] text-[#FFFDF9] text-sm font-bold hover:bg-[#A96928]"
          >
            ورود یا ثبت‌نام مشتری
          </button>
        </div>
      </section>
    );
  }

  const handleStartPayment = async (orderId: string) => {
    setBusyOrderId(orderId);
    setFeedback(null);
    try {
      const session = await deloshaApi.initiatePayment(orderId);
      setGatewaySession(session);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'امکان شروع پرداخت وجود ندارد.',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleVerifySandboxPayment = async (outcome: 'verified' | 'failed' | 'cancelled') => {
    if (!gatewaySession) return;
    setBusyOrderId(gatewaySession.orderId);
    try {
      const result = await deloshaApi.verifyPayment(gatewaySession.authority, outcome);
      setGatewaySession(null);
      await onRefreshOrders();
      if (result.verified) {
        setFeedback({
          type: 'success',
          text: `پرداخت آزمایشی سفارش ${gatewaySession.orderCode} با موفقیت در سرور تایید شد (کد رهگیری: ${toPersianDigits(
            result.refId ?? ''
          )}).`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: result.message ?? 'تراکنش تکمیل نشد.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در تایید پرداخت',
      });
      setGatewaySession(null);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    setFeedback(null);
    try {
      await deloshaApi.cancelOrder(orderId);
      await onRefreshOrders();
      setFeedback({ type: 'success', text: 'سفارش با موفقیت لغو شد.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در لغو سفارش',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#42200E]">سفارش‌های من</h1>
          <p className="text-xs text-[#7A5741] mt-1">
            روند سفارش: ثبت سفارش ← بررسی و تأیید مدیر ← باز شدن درگاه پرداخت ← پخت و تحویل
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefreshOrders()}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFCBB3] bg-[#FFFDF9] text-xs font-bold text-[#42200E] hover:bg-[#FAF3E8]"
        >
          به‌روزرسانی وضعیت‌ها
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-[#EAF4EC] border-[#C1DEC8] text-[#265D36]'
              : 'bg-[#FDECEC] border-[#F0C2C2] text-[#8F2424]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-8 text-center text-sm text-[#7A5741]">
          هنوز سفارشی ثبت نکرده‌اید.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const canPay = order.status === 'awaiting_payment' || order.status === 'approved';
            const canCancel = ['pending_review', 'approved', 'awaiting_payment'].includes(order.status);

            return (
              <article
                key={order.id}
                className="bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#F2E6D7]">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-extrabold text-[#42200E] tabular-nums">
                        سفارش {toPersianDigits(order.orderCode)}
                      </h3>
                      <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${meta.toneClass}`}>
                        {meta.labelFa}
                      </span>
                    </div>
                    <p className="text-xs text-[#7A5741] mt-1">{meta.hintFa}</p>
                  </div>

                  <div className="text-left">
                    <div className="text-base font-extrabold text-[#42200E] tabular-nums">
                      {formatToman(order.totalToman)}
                    </div>
                    <div className="text-xs text-[#7A5741]">
                      تحویل: {order.requestedDate} · {order.requestedTimeRange}
                    </div>
                  </div>
                </div>

                {order.status === 'rejected' && order.rejectionReason && (
                  <div className="p-3.5 rounded-xl bg-[#FDECEC] border border-[#F0C2C2] text-xs text-[#8F2424] flex items-start gap-2">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>دلیل عدم تأیید مدیر: </strong>
                      {order.rejectionReason}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 text-sm">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-[#42200E]">
                      <span>
                        {item.productNameFa} × {toPersianDigits(item.quantity)}
                        {(item.selectedWeightFa || item.selectedFlavorFa) && (
                          <span className="text-xs text-[#7A5741] mr-1.5">
                            ({[item.selectedWeightFa, item.selectedFlavorFa].filter(Boolean).join(' · ')})
                          </span>
                        )}
                      </span>
                      <span className="font-semibold tabular-nums">{formatToman(item.lineTotalToman)}</span>
                    </div>
                  ))}
                </div>

                <div className="bg-[#FAF3E8] rounded-xl p-3.5 border border-[#EADBC8] space-y-2">
                  <div className="text-xs font-bold text-[#42200E] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#C8833D]" />
                    <span>تاریخچه وضعیت سفارش</span>
                  </div>
                  <div className="space-y-1.5">
                    {order.statusHistory.map((h, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#63422E]">
                        <span>
                          <strong className="text-[#42200E]">{h.labelFa}</strong>
                          {h.note ? ` — ${h.note}` : ''}
                        </span>
                        <span className="text-[11px] text-[#8C6D58]">{formatIsoDateFa(h.timestamp)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-[#7A5741]">
                    {order.payment?.status === 'verified' && order.payment.refId ? (
                      <span className="inline-flex items-center gap-1.5 text-[#265D36] font-bold">
                        <ShieldCheck className="w-4 h-4" />
                        تراکنش تاییدشده · کد رهگیری: {toPersianDigits(order.payment.refId)}
                      </span>
                    ) : order.status === 'pending_review' ? (
                      <span>درگاه پرداخت پس از تایید سفارش توسط مدیر فعال می‌شود.</span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void handleCancelOrder(order.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFCBB3] text-xs font-bold text-[#6E3C12] hover:bg-[#FAF3E8]"
                      >
                        لغو سفارش
                      </button>
                    )}

                    {canPay && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void handleStartPayment(order.id)}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#265D36] text-[#FFFDF9] text-xs font-extrabold inline-flex items-center gap-2 hover:bg-[#1E4B2B] shadow-sm"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>پرداخت آنلاین سفارش (تاییدشده)</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Simulated Iranian Payment Gateway Sandbox Modal */}
      {gatewaySession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1307]/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="درگاه پرداخت آزمایشی"
        >
          <div className="bg-[#FFFDF9] w-full max-w-md rounded-3xl border border-[#EADBC8] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E3D3]">
              <div>
                <h3 className="text-lg font-extrabold text-[#42200E]">درگاه پرداخت امن زرین‌پال</h3>
                <p className="text-xs text-[#8E5310] font-semibold mt-0.5">
                  {gatewaySession.isSimulated
                    ? 'محیط آزمایشی (Sandbox) — بدون کسر وجه واقعی'
                    : 'اتصال به درگاه بانکی'}
                </p>
              </div>
              <ShieldCheck className="w-7 h-7 text-[#265D36]" />
            </div>

            <div className="bg-[#FAF3E8] rounded-2xl p-4 space-y-2 text-sm border border-[#EADBC8]">
              <div className="flex justify-between">
                <span className="text-[#7A5741]">پذیرنده:</span>
                <strong className="text-[#42200E]">قنادی دلوشا (زنجان)</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7A5741]">کد سفارش:</span>
                <strong className="text-[#42200E] tabular-nums">{toPersianDigits(gatewaySession.orderCode)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7A5741]">شناسه مرجع:</span>
                <span className="font-mono text-xs text-[#42200E]">{gatewaySession.authority}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#DFCBB3] text-base font-extrabold text-[#42200E]">
                <span>مبلغ قابل پرداخت:</span>
                <span className="tabular-nums">{formatToman(gatewaySession.amountToman)}</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busyOrderId === gatewaySession.orderId}
                onClick={() => void handleVerifySandboxPayment('verified')}
                className="w-full min-h-[48px] rounded-xl bg-[#265D36] text-[#FFFDF9] text-sm font-extrabold hover:bg-[#1E4B2B]"
              >
                شبیه‌سازی پرداخت موفق و تایید سرور
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busyOrderId === gatewaySession.orderId}
                  onClick={() => void handleVerifySandboxPayment('failed')}
                  className="min-h-[44px] rounded-xl border border-[#F0C2C2] bg-[#FDECEC] text-[#8F2424] text-xs font-bold"
                >
                  تست تراکنش ناموفق
                </button>
                <button
                  type="button"
                  disabled={busyOrderId === gatewaySession.orderId}
                  onClick={() => void handleVerifySandboxPayment('cancelled')}
                  className="min-h-[44px] rounded-xl border border-[#DFCBB3] bg-[#FAF3E8] text-[#42200E] text-xs font-bold"
                >
                  انصراف از پرداخت
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
