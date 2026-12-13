import React, { useEffect, useState } from 'react';
import { Clock, Heart, Minus, Plus, ShieldAlert, ShoppingBag, Star, X } from 'lucide-react';
import { formatToman, toPersianDigits } from '../lib/format.ts';
import type { CartItem, Product, ProductOption } from '../types/delosha.ts';
import { SafeImage } from './DeloshaLogo.tsx';

interface ProductDetailModalProps {
  product: Product | null;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (item: CartItem) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  isFavorite,
  onClose,
  onToggleFavorite,
  onAddToCart,
}) => {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedWeight, setSelectedWeight] = useState<ProductOption | null>(null);
  const [selectedFlavor, setSelectedFlavor] = useState<ProductOption | null>(null);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!product) return;
    setSelectedImageIdx(0);
    setQuantity(1);
    const weights = product.options.filter((o) => (o.optionType === 'weight' || o.optionType === 'size') && o.isAvailable);
    const flavors = product.options.filter((o) => o.optionType === 'flavor' && o.isAvailable);
    setSelectedWeight(weights[0] ?? null);
    setSelectedFlavor(flavors[0] ?? null);
  }, [product]);

  if (!product) return null;

  const weightOptions = product.options.filter((o) => (o.optionType === 'weight' || o.optionType === 'size') && o.isAvailable);
  const flavorOptions = product.options.filter((o) => o.optionType === 'flavor' && o.isAvailable);
  const basePrice = product.discountPriceToman ?? product.basePriceToman;
  const unitPrice = basePrice + (selectedWeight?.priceDeltaToman ?? 0) + (selectedFlavor?.priceDeltaToman ?? 0);
  const available = product.isAvailable && product.stockCount > 0;
  const currentImage = product.images[selectedImageIdx]?.imageUrl ?? product.images[0]?.imageUrl;

  const handleAdd = () => {
    if (!available) return;
    const cartItemId = `${product.id}__${selectedWeight?.id ?? 'default'}__${selectedFlavor?.id ?? 'default'}`;
    onAddToCart({
      cartItemId,
      productId: product.id,
      productNameFa: product.nameFa,
      imageUrl: product.images[0]?.imageUrl ?? '',
      unitPriceToman: unitPrice,
      quantity,
      selectedWeightFa: selectedWeight?.labelFa ?? '',
      selectedFlavorFa: selectedFlavor?.labelFa ?? '',
      weightOptionId: selectedWeight?.id,
      flavorOptionId: selectedFlavor?.id,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#2A1307]/55 backdrop-blur-sm p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.nameFa}
    >
      <div className="bg-[#FFFDF9] w-full max-w-4xl max-h-[92vh] rounded-t-3xl md:rounded-3xl border border-[#EADBC8] shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0E3D3]">
          <div className="flex items-center gap-2 text-xs text-[#7A5741]">
            <span>{product.categoryNameFa ?? 'دلوشا'}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#42200E] font-medium">
              <Star className="w-3.5 h-3.5 fill-[#D4A153] text-[#D4A153]" />
              {toPersianDigits(product.rating.toFixed(1))}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(product.id)}
              aria-label="علاقه‌مندی"
              className="min-w-[44px] min-h-[44px] rounded-full border border-[#EADBC8] flex items-center justify-center hover:bg-[#FAF3E8]"
            >
              <Heart
                className={`w-5 h-5 ${isFavorite ? 'fill-[#B43B3B] text-[#B43B3B]' : 'text-[#7A5741]'}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن جزئیات محصول"
              className="min-w-[44px] min-h-[44px] rounded-full border border-[#EADBC8] flex items-center justify-center text-[#42200E] hover:bg-[#FAF3E8]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 md:p-7 grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6 flex flex-col gap-3">
            <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F5EBDD] border border-[#EADBC8]">
              <SafeImage src={currentImage} alt={product.nameFa} className="w-full h-full object-cover" />
            </div>
            {product.images.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                      idx === selectedImageIdx ? 'border-[#C8833D]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SafeImage src={img.imageUrl} alt={`${product.nameFa} تصویر ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF3E8] border border-[#EADBC8]">
                <div className="flex items-center gap-1.5 text-[#7A5741] mb-1">
                  <Clock className="w-3.5 h-3.5 text-[#C8833D]" />
                  <span>زمان آماده‌سازی</span>
                </div>
                <p className="font-bold text-[#42200E]">{toPersianDigits(product.prepTimeHours)} ساعت کاری</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF3E8] border border-[#EADBC8]">
                <div className="text-[#7A5741] mb-1">وضعیت موجودی کارگاه</div>
                <p className={`font-bold ${available ? 'text-[#265D36]' : 'text-[#8F2424]'}`}>
                  {available ? `موجود (${toPersianDigits(product.stockCount)} عدد امروز)` : 'اتمام ظرفیت امروز'}
                </p>
              </div>
            </div>
          </div>

          <div className="md:col-span-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <h2 className="text-xl md:text-2xl font-extrabold text-[#42200E] leading-snug">
                  {product.nameFa}
                </h2>
                <p className="text-sm text-[#63422E] leading-7 mt-2">{product.descriptionFa}</p>
              </div>

              {weightOptions.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-2">انتخاب وزن / ابعاد</label>
                  <div className="flex flex-wrap gap-2">
                    {weightOptions.map((opt) => {
                      const active = selectedWeight?.id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedWeight(opt)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#42200E] text-[#FAF3E8] border-[#42200E]'
                              : 'bg-[#FAF3E8] text-[#42200E] border-[#E2D0BA] hover:border-[#C8833D]'
                          }`}
                        >
                          {opt.labelFa}
                          {opt.priceDeltaToman > 0 ? ` (+${formatToman(opt.priceDeltaToman)})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {flavorOptions.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#42200E] mb-2">انتخاب طعم</label>
                  <div className="flex flex-wrap gap-2">
                    {flavorOptions.map((opt) => {
                      const active = selectedFlavor?.id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedFlavor(opt)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#C8833D] text-[#FFFDF9] border-[#C8833D]'
                              : 'bg-[#FAF3E8] text-[#42200E] border-[#E2D0BA] hover:border-[#C8833D]'
                          }`}
                        >
                          {opt.labelFa}
                          {opt.priceDeltaToman > 0 ? ` (+${formatToman(opt.priceDeltaToman)})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2 text-xs text-[#63422E] pt-2 border-t border-[#F0E3D3]">
                {product.ingredientsFa && (
                  <p>
                    <strong className="text-[#42200E]">مواد تشکیل‌دهنده: </strong>
                    {product.ingredientsFa}
                  </p>
                )}
                {product.allergensFa && (
                  <p className="flex items-start gap-1.5 text-[#8E5310]">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>حساسیت‌زاها: </strong>
                      {product.allergensFa}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[#EADBC8] flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="block text-xs text-[#7A5741]">قیمت نهایی هر عدد</span>
                <span className="text-xl font-extrabold text-[#42200E] tabular-nums">
                  {formatToman(unitPrice)}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center border border-[#DFCBB3] rounded-xl bg-[#FAF3E8]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="کاهش تعداد"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#42200E]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center font-bold text-sm tabular-nums">
                    {toPersianDigits(quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(product.stockCount || 10, q + 1))}
                    aria-label="افزایش تعداد"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#42200E]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!available}
                  onClick={handleAdd}
                  className={`min-h-[48px] px-6 py-3 rounded-xl font-bold text-sm inline-flex items-center gap-2 transition-colors ${
                    available
                      ? 'bg-[#C8833D] text-[#FFFDF9] hover:bg-[#A96928] shadow-sm'
                      : 'bg-[#EDE3D6] text-[#8C7564] cursor-not-allowed'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{available ? 'افزودن به سبد خرید' : 'ناموجود'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
