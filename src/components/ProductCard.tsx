import React from 'react';
import { Heart, Plus, ShoppingBag } from 'lucide-react';
import { formatToman, toPersianDigits } from '../lib/format.ts';
import type { Product } from '../types/delosha.ts';
import { SafeImage } from './DeloshaLogo.tsx';

interface ProductCardProps {
  product: Product;
  isFavorite: boolean;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onToggleFavorite: (productId: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isFavorite,
  onSelect,
  onQuickAdd,
  onToggleFavorite,
}) => {
  const effectivePrice = product.discountPriceToman ?? product.basePriceToman;
  const available = product.isAvailable && product.stockCount > 0;
  const primaryImage = product.images[0]?.imageUrl;

  let cornerLabel: string | null = null;
  if (!available) cornerLabel = 'ناموجود';
  else if (product.isSpecialOffer && product.discountPriceToman) cornerLabel = 'پیشنهاد ویژه';
  else if (product.isBestseller) cornerLabel = 'پرفروش';
  else if (product.isNew) cornerLabel = 'جدید';

  return (
    <article className="group flex flex-col bg-[#FFFDF9] rounded-2xl border border-[#EADBC8] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(66,32,14,0.16)]">
      <div className="relative aspect-[4/3] w-full bg-[#F5EBDD] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="w-full h-full block text-right focus-visible:outline-2 focus-visible:outline-[#C8833D]"
          aria-label={`مشاهده جزئیات ${product.nameFa}`}
        >
          <SafeImage
            src={primaryImage}
            alt={product.nameFa}
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              !available ? 'opacity-65 grayscale-[25%]' : ''
            }`}
          />
        </button>

        {cornerLabel && (
          <span
            className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg text-xs font-semibold tracking-tight shadow-sm ${
              !available
                ? 'bg-[#42200E]/85 text-[#FAF3E8]'
                : product.isSpecialOffer
                ? 'bg-[#8F2424] text-[#FFFDF9]'
                : 'bg-[#FFFDF9]/95 text-[#42200E] border border-[#EADBC8]'
            }`}
          >
            {cornerLabel}
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(product.id);
          }}
          aria-label={isFavorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
          className="absolute top-2.5 left-2.5 min-w-[44px] min-h-[44px] rounded-full bg-[#FFFDF9]/90 backdrop-blur-sm border border-[#EADBC8] flex items-center justify-center text-[#42200E] hover:bg-[#FFFDF9] transition-colors focus-visible:outline-2 focus-visible:outline-[#C8833D]"
        >
          <Heart
            className={`w-4 h-4 ${
              isFavorite ? 'fill-[#B43B3B] text-[#B43B3B]' : 'text-[#7A5741]'
            }`}
          />
        </button>
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#7A5741] mb-1">
            <span>{product.categoryNameFa ?? 'محصولات دلوشا'}</span>
            <span aria-hidden="true">·</span>
            <span>آماده‌سازی {toPersianDigits(product.prepTimeHours)} ساعته</span>
          </div>
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-right w-full focus-visible:outline-2 focus-visible:outline-[#C8833D] rounded"
          >
            <h3 className="text-[15px] md:text-base font-bold text-[#42200E] leading-snug line-clamp-2 group-hover:text-[#A96928] transition-colors">
              {product.nameFa}
            </h3>
          </button>
        </div>

        <div className="flex items-end justify-between gap-3 pt-2 border-t border-[#F2E6D7]">
          <div className="flex flex-col">
            {product.discountPriceToman && (
              <span className="text-xs text-[#8C6D58] line-through tabular-nums">
                {formatToman(product.basePriceToman)}
              </span>
            )}
            <span className="text-[15px] font-extrabold text-[#42200E] tabular-nums">
              {formatToman(effectivePrice)}
            </span>
          </div>

          <button
            type="button"
            disabled={!available}
            onClick={() => onQuickAdd(product)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#C8833D] ${
              available
                ? 'bg-[#C8833D] text-[#FFFDF9] hover:bg-[#A96928] active:scale-[0.98]'
                : 'bg-[#EDE3D6] text-[#8C7564] cursor-not-allowed'
            }`}
          >
            {available ? (
              <>
                <Plus className="w-4 h-4" />
                <span>افزودن</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>ناموجود</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
