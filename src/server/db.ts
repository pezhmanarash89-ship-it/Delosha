import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashSecret } from './auth.ts';
import type { OrderStatus } from '../types/delosha.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'delosha.sqlite');
export const UPLOADS_DIR = UPLOAD_DIR;

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_review: 'در انتظار بررسی',
  approved: 'تأیید شده',
  awaiting_payment: 'در انتظار پرداخت',
  paid: 'پرداخت شده',
  preparing: 'در حال آماده‌سازی',
  ready_for_delivery: 'آماده تحویل',
  delivered: 'تحویل داده شده',
  rejected: 'رد شده',
  cancelled: 'لغو شده',
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
      city TEXT NOT NULL DEFAULT 'زنجان',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'زنجان',
      address_line TEXT NOT NULL,
      postal_code TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name_fa TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      name_fa TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description_fa TEXT NOT NULL,
      base_price_toman INTEGER NOT NULL CHECK (base_price_toman >= 0),
      discount_price_toman INTEGER CHECK (discount_price_toman IS NULL OR discount_price_toman >= 0),
      ingredients_fa TEXT NOT NULL DEFAULT '',
      allergens_fa TEXT NOT NULL DEFAULT '',
      prep_time_hours INTEGER NOT NULL DEFAULT 24,
      daily_capacity INTEGER NOT NULL DEFAULT 5,
      stock_count INTEGER NOT NULL DEFAULT 5,
      is_available INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      is_new INTEGER NOT NULL DEFAULT 0,
      is_special_offer INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      rating REAL NOT NULL DEFAULT 5.0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS product_options (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      option_type TEXT NOT NULL CHECK (option_type IN ('weight', 'flavor', 'size')),
      label_fa TEXT NOT NULL,
      price_delta_toman INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS custom_cake_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reference_image_url TEXT NOT NULL DEFAULT '',
      approx_weight_kg REAL NOT NULL CHECK (approx_weight_kg > 0),
      flavor_fa TEXT NOT NULL,
      inscription_text TEXT NOT NULL DEFAULT '',
      desired_date TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending_quote' CHECK (status IN ('pending_quote', 'quoted', 'accepted', 'rejected_by_customer', 'rejected_by_admin')),
      proposed_price_toman INTEGER,
      admin_note TEXT NOT NULL DEFAULT '',
      linked_order_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      custom_cake_request_id TEXT REFERENCES custom_cake_requests(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('delivery', 'pickup')),
      delivery_address TEXT NOT NULL DEFAULT '',
      requested_date TEXT NOT NULL,
      requested_time_range TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      subtotal_toman INTEGER NOT NULL CHECK (subtotal_toman >= 0),
      delivery_fee_toman INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_toman >= 0),
      total_toman INTEGER NOT NULL CHECK (total_toman >= 0),
      status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
        status IN (
          'pending_review',
          'approved',
          'awaiting_payment',
          'paid',
          'preparing',
          'ready_for_delivery',
          'delivered',
          'rejected',
          'cancelled'
        )
      ),
      rejection_reason TEXT NOT NULL DEFAULT '',
      status_history TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name_fa TEXT NOT NULL,
      unit_price_toman INTEGER NOT NULL CHECK (unit_price_toman >= 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      selected_weight_fa TEXT NOT NULL DEFAULT '',
      selected_flavor_fa TEXT NOT NULL DEFAULT '',
      line_total_toman INTEGER NOT NULL CHECK (line_total_toman >= 0)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      amount_toman INTEGER NOT NULL CHECK (amount_toman > 0),
      gateway_name TEXT NOT NULL DEFAULT 'zarinpal_sandbox',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed', 'cancelled')),
      ref_id TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      authority TEXT NOT NULL UNIQUE,
      amount_toman INTEGER NOT NULL CHECK (amount_toman > 0),
      gateway_mode TEXT NOT NULL DEFAULT 'demo',
      status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'verified', 'failed', 'cancelled')),
      gateway_ref_id TEXT,
      raw_response TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title_fa TEXT NOT NULL,
      body_fa TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'order',
      related_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const existingCategories = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number };
  if (existingCategories.cnt > 0) return;

  const now = new Date().toISOString();

  // Seed Store Owner Record (passcode is NOT hardcoded; claimed via first-run setup or process.env.ADMIN_PASSCODE)
  const adminId = 'usr-admin-delosha';
  db.prepare(
    `INSERT INTO users (id, full_name, mobile, password_hash, role, city, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'admin', 'زنجان', ?, ?)`
  ).run(adminId, 'مدیریت قنادی دلوشا', '09140000000', '', now, now);

  // Seed Demo Customer Account for immediate sandbox testing
  const customerId = 'usr-customer-demo';
  const demoCustomerHash = hashSecret('delosha123');
  db.prepare(
    `INSERT INTO users (id, full_name, mobile, password_hash, role, city, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'customer', 'زنجان', ?, ?)`
  ).run(customerId, 'سارا محمدی', '09123456789', demoCustomerHash, now, now);

  db.prepare(
    `INSERT INTO addresses (id, user_id, title, city, address_line, postal_code, is_default)
     VALUES (?, ?, ?, 'زنجان', ?, ?, 1)`
  ).run(
    'addr-demo-1',
    customerId,
    'منزل',
    'زنجان، شهرک کارمندان، خیابان سوم غربی، پلاک ۱۴، واحد ۲',
    '4513812345'
  );

  // Seed 8 Required Categories
  const categories = [
    { id: 'cat-cake', slug: 'cake', nameFa: 'کیک', sort: 1 },
    { id: 'cat-cheesecake', slug: 'cheesecake', nameFa: 'چیزکیک', sort: 2 },
    { id: 'cat-dessert', slug: 'dessert', nameFa: 'دسر', sort: 3 },
    { id: 'cat-brownie', slug: 'brownie', nameFa: 'براونی', sort: 4 },
    { id: 'cat-pastry', slug: 'pastry', nameFa: 'شیرینی', sort: 5 },
    { id: 'cat-chocolate', slug: 'chocolate', nameFa: 'شکلات', sort: 6 },
    { id: 'cat-seasonal', slug: 'seasonal', nameFa: 'محصولات مناسبتی', sort: 7 },
    { id: 'cat-other', slug: 'other', nameFa: 'سایر محصولات', sort: 8 },
  ];

  const insertCat = db.prepare(
    'INSERT INTO categories (id, slug, name_fa, sort_order, is_active) VALUES (?, ?, ?, ?, 1)'
  );
  for (const c of categories) {
    insertCat.run(c.id, c.slug, c.nameFa, c.sort);
  }

  // Seed Artisanal Products using our generated studio photography
  const products = [
    {
      id: 'prod-pistachio-luxury',
      categoryId: 'cat-cake',
      nameFa: 'کیک پسته لاکچری دلوشا',
      slug: 'luxury-pistachio-cake',
      descriptionFa:
        'کیک اسفنجی کره‌ای با مغز پسته رفسنجان، کرم پنیری سبک زعفرانی و گاناش مخملی پسته، پخت تازه روزانه در کارگاه خانگی دلوشا زنجان.',
      basePrice: 1250000,
      discountPrice: null,
      ingredients: 'آرد سفید قنادی، کره حیوانی تازه، پسته رفسنجان، خامه قنادی، شکلات سفید بلژیکی، زعفران دم‌کرده',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ، مغز پسته',
      prepHours: 24,
      dailyCapacity: 4,
      stockCount: 4,
      isAvailable: 1,
      isFeatured: 1,
      isBestseller: 1,
      isNew: 1,
      isSpecialOffer: 0,
      salesCount: 48,
      rating: 4.9,
      images: [
        '/src/assets/images/product_pistachio_cake_1797191433335.jpg',
        '/src/assets/images/hero_delosha_cake_1797191432479.jpg',
      ],
      weights: [
        { label: '۱ کیلوگرم (۶ تا ۸ نفر)', delta: 0 },
        { label: '۱.۵ کیلوگرم (۱۰ تا ۱۲ نفر)', delta: 520000 },
        { label: '۲ کیلوگرم (۱۴ تا ۱۶ نفر)', delta: 1050000 },
      ],
      flavors: [
        { label: 'پسته و زعفران کلاسیک', delta: 0 },
        { label: 'پسته و رزگلاب (هل)', delta: 95000 },
        { label: 'پسته و شکلات سفید', delta: 120000 },
      ],
    },
    {
      id: 'prod-chocolate-berry',
      categoryId: 'cat-cake',
      nameFa: 'کیک شکلاتی ویژه با میوه‌های جنگلی',
      slug: 'special-chocolate-berry-cake',
      descriptionFa:
        'سه‌لایه کیک شکلات تلخ بلژیکی ۷۰٪ با فیلینگ گاناش غلیظ، تزیین‌شده با تمشک و بلوبری تازه و رول‌های دست‌ساز شکلات.',
      basePrice: 950000,
      discountPrice: 880000,
      ingredients: 'شکلات تلخ ۷۰٪، کاکائو هلندی، کره تازه، تمشک و شاتوت تازه، خامه تازه',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ',
      prepHours: 18,
      dailyCapacity: 6,
      stockCount: 5,
      isAvailable: 1,
      isFeatured: 1,
      isBestseller: 1,
      isNew: 0,
      isSpecialOffer: 1,
      salesCount: 64,
      rating: 4.9,
      images: [
        '/src/assets/images/product_chocolate_berry_cake_1797191433486.jpg',
        '/src/assets/images/hero_delosha_cake_1797191432479.jpg',
      ],
      weights: [
        { label: '۱ کیلوگرم (۶ تا ۸ نفر)', delta: 0 },
        { label: '۱.۵ کیلوگرم (۱۰ تا ۱۲ نفر)', delta: 420000 },
        { label: '۲ کیلوگرم (۱۴ تا ۱۶ نفر)', delta: 850000 },
      ],
      flavors: [
        { label: 'شکلات تلخ کلاسیک', delta: 0 },
        { label: 'موکا و اسپرسو', delta: 80000 },
        { label: 'شکلات و فندق کاراملی', delta: 140000 },
      ],
    },
    {
      id: 'prod-strawberry-cheesecake',
      categoryId: 'cat-cheesecake',
      nameFa: 'چیزکیک توت‌فرنگی و بری تازه',
      slug: 'strawberry-berry-cheesecake',
      descriptionFa:
        'چیزکیک پخته‌شده به سبک نیویورکی با پنیر ماسکارپونه تازه، کراست بیسکویت کره‌ای و سس خانگی توت‌فرنگی و بلوبری.',
      basePrice: 1100000,
      discountPrice: null,
      ingredients: 'پنیر ماسکارپونه، خامه تازه، بیسکویت داایجستیو کره‌ای، توت‌فرنگی تازه، بلوبری، وانیل ماداگاسکار',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ',
      prepHours: 24,
      dailyCapacity: 4,
      stockCount: 4,
      isAvailable: 1,
      isFeatured: 1,
      isBestseller: 1,
      isNew: 0,
      isSpecialOffer: 0,
      salesCount: 52,
      rating: 4.8,
      images: ['/src/assets/images/product_strawberry_cheesecake_1797191433233.jpg'],
      weights: [
        { label: 'قالب ۱۸ سانتی (۸ برش)', delta: 0 },
        { label: 'قالب ۲۲ سانتی (۱۲ برش)', delta: 460000 },
      ],
      flavors: [
        { label: 'سس توت‌فرنگی و بری', delta: 0 },
        { label: 'کارامل نمکی و گردو', delta: 90000 },
      ],
    },
    {
      id: 'prod-caramel-hazelnut',
      categoryId: 'cat-cake',
      nameFa: 'کیک کارامل نمکی و پرالین فندق',
      slug: 'caramel-hazelnut-praline-cake',
      descriptionFa:
        'امضای خاص دلوشا؛ کیک کره‌ای با سس کارامل دست‌ساز، کرم پرالین فندق برشته و تزیین ورق طلا و فندق کاراملی.',
      basePrice: 1180000,
      discountPrice: 1050000,
      ingredients: 'شکر کاراملی‌شده، کره تازه، فندق برشته، خامه، نمک دریا، شکلات شیری',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ، فندق',
      prepHours: 24,
      dailyCapacity: 5,
      stockCount: 5,
      isAvailable: 1,
      isFeatured: 1,
      isBestseller: 0,
      isNew: 1,
      isSpecialOffer: 1,
      salesCount: 39,
      rating: 5.0,
      images: [
        '/src/assets/images/product_caramel_hazelnut_cake_1797191433713.jpg',
        '/src/assets/images/hero_delosha_cake_1797191432479.jpg',
      ],
      weights: [
        { label: '۱ کیلوگرم (۶ تا ۸ نفر)', delta: 0 },
        { label: '۱.۵ کیلوگرم (۱۰ تا ۱۲ نفر)', delta: 480000 },
        { label: '۲ کیلوگرم (۱۴ تا ۱۶ نفر)', delta: 960000 },
      ],
      flavors: [
        { label: 'کارامل نمکی و فندق', delta: 0 },
        { label: 'کارامل و شکلات تلخ', delta: 110000 },
      ],
    },
    {
      id: 'prod-brownie-fudge-box',
      categoryId: 'cat-brownie',
      nameFa: 'باکس براونی فاج کاراملی (۶ عددی)',
      slug: 'caramel-fudge-brownie-box',
      descriptionFa:
        'براونی شکلاتی غلیظ با بافت فاجی و سس کارامل نمکی خانگی، مناسب دورهمی‌های عصرانه و هدیه.',
      basePrice: 540000,
      discountPrice: null,
      ingredients: 'شکلات تلخ، کره حیوانی، کاکائو، سس کارامل نمکی، تخم‌مرغ تازه',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ',
      prepHours: 12,
      dailyCapacity: 10,
      stockCount: 8,
      isAvailable: 1,
      isFeatured: 0,
      isBestseller: 1,
      isNew: 0,
      isSpecialOffer: 0,
      salesCount: 77,
      rating: 4.9,
      images: ['/src/assets/images/product_brownie_cookies_1797191434996.jpg'],
      weights: [
        { label: 'بسته ۶ عددی', delta: 0 },
        { label: 'بسته ۱۲ عددی مهمانی', delta: 490000 },
      ],
      flavors: [
        { label: 'فاج کلاسیک + کارامل', delta: 0 },
        { label: 'فاج و گردو برشته', delta: 75000 },
      ],
    },
    {
      id: 'prod-butter-cookies',
      categoryId: 'cat-pastry',
      nameFa: 'پک کوکی کره‌ای وانیل و پسته',
      slug: 'artisan-butter-cookies',
      descriptionFa:
        'کوکی‌های دست‌ساز با کره تازه، وانیل طبیعی و تکه‌های شکلات، ترد در لبه و نرم در مرکز.',
      basePrice: 420000,
      discountPrice: 380000,
      ingredients: 'کره طبیعی، شکر قهوه‌ای، وانیل، آرد قنادی، چیپس شکلات',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ',
      prepHours: 12,
      dailyCapacity: 12,
      stockCount: 10,
      isAvailable: 1,
      isFeatured: 0,
      isBestseller: 0,
      isNew: 1,
      isSpecialOffer: 1,
      salesCount: 31,
      rating: 4.7,
      images: ['/src/assets/images/product_brownie_cookies_1797191434996.jpg'],
      weights: [{ label: 'جعبه ۵۰۰ گرمی', delta: 0 }, { label: 'جعبه ۱ کیلوگرمی', delta: 360000 }],
      flavors: [{ label: 'وانیل و شکر قهوه‌ای', delta: 0 }, { label: 'دبل چاکلت', delta: 45000 }],
    },
    {
      id: 'prod-truffle-chocolate',
      categoryId: 'cat-chocolate',
      nameFa: 'جعبه ترافل شکلات تلخ و طلا (۱۲ عددی)',
      slug: 'artisan-chocolate-truffles',
      descriptionFa:
        'ترافل‌های دست‌ساز با گاناش شکلات بلژیکی و روکش پودر کاکائو و ورق طلای خوراکی.',
      basePrice: 480000,
      discountPrice: null,
      ingredients: 'شکلات بلژیکی ۵۵٪ و ۷۰٪، خامه تازه، پودر کاکائو، فندق',
      allergens: 'لبنیات، فندق',
      prepHours: 12,
      dailyCapacity: 8,
      stockCount: 6,
      isAvailable: 1,
      isFeatured: 0,
      isBestseller: 0,
      isNew: 1,
      isSpecialOffer: 0,
      salesCount: 25,
      rating: 4.9,
      images: ['/src/assets/images/product_brownie_cookies_1797191434996.jpg'],
      weights: [{ label: 'جعبه ۱۲ عددی', delta: 0 }, { label: 'جعبه ۲۴ عددی لوکس', delta: 440000 }],
      flavors: [{ label: 'میکس تلخ و فندقی', delta: 0 }],
    },
    {
      id: 'prod-seasonal-celebration',
      categoryId: 'cat-seasonal',
      nameFa: 'کیک مناسبتی شاهکار کارامل و پسته',
      slug: 'seasonal-delosha-signature-cake',
      descriptionFa:
        'کیک سه‌طبقه سبک بوتیک با ترکیب کارامل، شکلات تلخ و شکوفه‌های شکری دست‌ساز، ویژه جشن‌ها و سالگردها در زنجان.',
      basePrice: 1650000,
      discountPrice: null,
      ingredients: 'کره تازه، شکلات تلخ، کارامل خانگی، پسته و فندق برشته، خامه تازه',
      allergens: 'گلوتن، لبنیات، تخم‌مرغ، مغزها',
      prepHours: 36,
      dailyCapacity: 2,
      stockCount: 2,
      isAvailable: 1,
      isFeatured: 1,
      isBestseller: 0,
      isNew: 1,
      isSpecialOffer: 0,
      salesCount: 19,
      rating: 5.0,
      images: ['/src/assets/images/hero_delosha_cake_1797191432479.jpg'],
      weights: [
        { label: '۱.۵ کیلوگرم', delta: 0 },
        { label: '۲.۵ کیلوگرم ویژه مراسم', delta: 950000 },
      ],
      flavors: [{ label: 'کارامل، شکلات و پسته', delta: 0 }],
    },
  ];

  const insertProd = db.prepare(`
    INSERT INTO products (
      id, category_id, name_fa, slug, description_fa, base_price_toman, discount_price_toman,
      ingredients_fa, allergens_fa, prep_time_hours, daily_capacity, stock_count,
      is_available, is_featured, is_bestseller, is_new, is_special_offer, sales_count, rating
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertImg = db.prepare(
    'INSERT INTO product_images (id, product_id, image_url, sort_order) VALUES (?, ?, ?, ?)'
  );
  const insertOpt = db.prepare(
    'INSERT INTO product_options (id, product_id, option_type, label_fa, price_delta_toman, is_available) VALUES (?, ?, ?, ?, ?, 1)'
  );

  for (const p of products) {
    insertProd.run(
      p.id,
      p.categoryId,
      p.nameFa,
      p.slug,
      p.descriptionFa,
      p.basePrice,
      p.discountPrice,
      p.ingredients,
      p.allergens,
      p.prepHours,
      p.dailyCapacity,
      p.stockCount,
      p.isAvailable,
      p.isFeatured,
      p.isBestseller,
      p.isNew,
      p.isSpecialOffer,
      p.salesCount,
      p.rating
    );
    p.images.forEach((url, idx) => {
      insertImg.run(crypto.randomUUID(), p.id, url, idx);
    });
    p.weights.forEach((w) => {
      insertOpt.run(crypto.randomUUID(), p.id, 'weight', w.label, w.delta);
    });
    p.flavors.forEach((f) => {
      insertOpt.run(crypto.randomUUID(), p.id, 'flavor', f.label, f.delta);
    });
  }

  // Also add one Dessert & Other item for complete 8-category coverage
  insertProd.run(
    'prod-tiramisu-cup',
    'cat-dessert',
    'دسر تیرامیسوی اصیل ایتالیایی (۴ نفره)',
    'classic-tiramisu-tray',
    'دسر لطیف با پنیر ماسکارپونه تازه، لیدی‌فینگر آغشته به اسپرسوی تازه‌دم و پودر کاکائو.',
    640000,
    null,
    'پنیر ماسکارپونه، خامه، بیسکویت لیدی‌فینگر، قهوه اسپرسو، پودر کاکائو',
    'گلوتن، لبنیات، تخم‌مرغ',
    12,
    6,
    6,
    1,
    0,
    1,
    0,
    0,
    41,
    4.9
  );
  insertImg.run(crypto.randomUUID(), 'prod-tiramisu-cup', '/src/assets/images/product_strawberry_cheesecake_1797191433233.jpg', 0);
  insertOpt.run(crypto.randomUUID(), 'prod-tiramisu-cup', 'weight', 'ظرف ۴ نفره', 0);
  insertOpt.run(crypto.randomUUID(), 'prod-tiramisu-cup', 'flavor', 'اسپرسو کلاسیک', 0);

  insertProd.run(
    'prod-gift-candles-card',
    'cat-other',
    'پک شمع طلایی و کارت تبریک دست‌نویس دلوشا',
    'delosha-gift-package',
    'مجموعه شمع پیچ‌خورده طلایی بدون دود، چاقوی کیک‌بری و کارت تبریک کاغذ کتان با متن دلخواه شما.',
    135000,
    null,
    'موم طبیعی، کاغذ کتان ۳۰۰ گرمی',
    'ندارد',
    2,
    25,
    20,
    1,
    0,
    0,
    0,
    0,
    58,
    4.8
  );
  insertImg.run(crypto.randomUUID(), 'prod-gift-candles-card', '/src/assets/images/hero_delosha_cake_1797191432479.jpg', 0);
  insertOpt.run(crypto.randomUUID(), 'prod-gift-candles-card', 'size', 'پک استاندارد هدیه', 0);

  // Favorite demo product
  db.prepare('INSERT INTO favorites (user_id, product_id) VALUES (?, ?)').run(customerId, 'prod-pistachio-luxury');

  // Seed Demo Orders across workflow states so Customer & Admin can test every state immediately
  const order1Id = 'ord-demo-pending';
  db.prepare(`
    INSERT INTO orders (
      id, order_code, user_id, customer_name, customer_mobile, fulfillment_type, delivery_address,
      requested_date, requested_time_range, instructions, subtotal_toman, delivery_fee_toman, total_toman,
      status, rejection_reason, status_history, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'delivery', ?, ?, ?, ?, ?, ?, ?, 'pending_review', '', ?, ?, ?)
  `).run(
    order1Id,
    'DLS-140501',
    customerId,
    'سارا محمدی',
    '09123456789',
    'زنجان، شهرک کارمندان، خیابان سوم غربی، پلاک ۱۴، واحد ۲',
    '۱۴۰۵/۰۹/۲۸',
    '۱۶:۰۰ تا ۱۸:۰۰',
    'لطفاً روی جعبه روبان کرم بزنید.',
    1250000,
    85000,
    1335000,
    JSON.stringify([
      {
        status: 'pending_review',
        labelFa: 'در انتظار بررسی',
        timestamp: now,
        note: 'سفارش ثبت شد و در صف بررسی ظرفیت و موجودی توسط مدیر دلوشا قرار گرفت.',
        actor: 'مشتری',
      },
    ]),
    now,
    now
  );
  db.prepare(`
    INSERT INTO order_items (id, order_id, product_id, product_name_fa, unit_price_toman, quantity, selected_weight_fa, selected_flavor_fa, line_total_toman)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    order1Id,
    'prod-pistachio-luxury',
    'کیک پسته لاکچری دلوشا',
    1250000,
    '۱ کیلوگرم (۶ تا ۸ نفر)',
    'پسته و زعفران کلاسیک',
    1250000
  );

  // Order 2: Awaiting Payment (already approved by owner!)
  const order2Id = 'ord-demo-awaiting-pay';
  db.prepare(`
    INSERT INTO orders (
      id, order_code, user_id, customer_name, customer_mobile, fulfillment_type, delivery_address,
      requested_date, requested_time_range, instructions, subtotal_toman, delivery_fee_toman, total_toman,
      status, rejection_reason, status_history, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'pickup', ?, ?, ?, ?, ?, ?, ?, 'awaiting_payment', '', ?, ?, ?)
  `).run(
    order2Id,
    'DLS-140502',
    customerId,
    'سارا محمدی',
    '09123456789',
    'تحویل حضوری از کارگاه دلوشا (زنجان)',
    '۱۴۰۵/۰۹/۲۶',
    '۱۴:۰۰ تا ۱۶:۰۰',
    'تحویل حضوری ساعت ۱۵',
    1100000,
    0,
    1100000,
    JSON.stringify([
      {
        status: 'pending_review',
        labelFa: 'در انتظار بررسی',
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        note: 'سفارش توسط مشتری ثبت شد.',
        actor: 'مشتری',
      },
      {
        status: 'approved',
        labelFa: 'تأیید شده',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        note: 'ظرفیت تولید و تاریخ تحویل توسط مدیر تایید شد.',
        actor: 'مدیر دلوشا',
      },
      {
        status: 'awaiting_payment',
        labelFa: 'در انتظار پرداخت',
        timestamp: new Date(Date.now() - 3500000).toISOString(),
        note: 'درگاه پرداخت برای تکمیل سفارش فعال شد.',
        actor: 'سیستم',
      },
    ]),
    new Date(Date.now() - 7200000).toISOString(),
    now
  );
  db.prepare(`
    INSERT INTO order_items (id, order_id, product_id, product_name_fa, unit_price_toman, quantity, selected_weight_fa, selected_flavor_fa, line_total_toman)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    order2Id,
    'prod-strawberry-cheesecake',
    'چیزکیک توت‌فرنگی و بری تازه',
    1100000,
    'قالب ۱۸ سانتی (۸ برش)',
    'سس توت‌فرنگی و بری',
    1100000
  );

  // Order 3: Paid & Preparing (for dashboard revenue metrics)
  const order3Id = 'ord-demo-preparing';
  db.prepare(`
    INSERT INTO orders (
      id, order_code, user_id, customer_name, customer_mobile, fulfillment_type, delivery_address,
      requested_date, requested_time_range, instructions, subtotal_toman, delivery_fee_toman, total_toman,
      status, rejection_reason, status_history, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'delivery', ?, ?, ?, ?, ?, ?, ?, 'preparing', '', ?, ?, ?)
  `).run(
    order3Id,
    'DLS-140503',
    customerId,
    'سارا محمدی',
    '09123456789',
    'زنجان، بلوار آزادی، کوچه نسترن، پلاک ۸',
    '۱۴۰۵/۰۹/۲۵',
    '۱۸:۰۰ تا ۲۰:۰۰',
    '',
    1930000,
    0,
    1930000,
    JSON.stringify([
      { status: 'pending_review', labelFa: 'در انتظار بررسی', timestamp: new Date(Date.now() - 86400000).toISOString(), actor: 'مشتری' },
      { status: 'awaiting_payment', labelFa: 'در انتظار پرداخت', timestamp: new Date(Date.now() - 82800000).toISOString(), actor: 'مدیر دلوشا' },
      { status: 'paid', labelFa: 'پرداخت شده', timestamp: new Date(Date.now() - 79200000).toISOString(), note: 'کد پیگیری بانکی: 84920174', actor: 'درگاه پرداخت' },
      { status: 'preparing', labelFa: 'در حال آماده‌سازی', timestamp: new Date(Date.now() - 40000000).toISOString(), note: 'پخت کیک در کارگاه دلوشا آغاز شد.', actor: 'مدیر دلوشا' },
    ]),
    new Date(Date.now() - 86400000).toISOString(),
    now
  );
  db.prepare(`
    INSERT INTO order_items (id, order_id, product_id, product_name_fa, unit_price_toman, quantity, selected_weight_fa, selected_flavor_fa, line_total_toman)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?), (?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    order3Id,
    'prod-chocolate-berry',
    'کیک شکلاتی ویژه با میوه‌های جنگلی',
    880000,
    '۱ کیلوگرم (۶ تا ۸ نفر)',
    'شکلات تلخ کلاسیک',
    880000,
    crypto.randomUUID(),
    order3Id,
    'prod-caramel-hazelnut',
    'کیک کارامل نمکی و پرالین فندق',
    1050000,
    '۱ کیلوگرم (۶ تا ۸ نفر)',
    'کارامل نمکی و فندق',
    1050000
  );
  db.prepare(`
    INSERT INTO payments (id, order_id, user_id, amount_toman, gateway_name, status, ref_id, paid_at)
    VALUES (?, ?, ?, 1930000, 'zarinpal_sandbox', 'verified', '84920174', ?)
  `).run('pay-demo-3', order3Id, customerId, new Date(Date.now() - 79200000).toISOString());

  // Seed Sample Custom Cake Request
  db.prepare(`
    INSERT INTO custom_cake_requests (
      id, user_id, reference_image_url, approx_weight_kg, flavor_fa, inscription_text,
      desired_date, instructions, status, proposed_price_toman, admin_note
    ) VALUES (?, ?, ?, 2.5, ?, ?, ?, ?, 'pending_quote', NULL, '')
  `).run(
    'ccr-demo-1',
    customerId,
    '/src/assets/images/hero_delosha_cake_1797191432479.jpg',
    'کارامل نمکی و پسته',
    'تولدت مبارک مادر عزیزم',
    '۱۴۰۵/۱۰/۰۲',
    'تزیین مینیمال با گل‌های سفید طبیعی و حاشیه طلایی ملایم'
  );

  // Seed Notifications
  db.prepare(`
    INSERT INTO notifications (id, user_id, title_fa, body_fa, type, related_id)
    VALUES (?, ?, ?, ?, 'order', ?), (?, ?, ?, ?, 'order', ?)
  `).run(
    crypto.randomUUID(),
    customerId,
    'سفارش DLS-140502 تایید شد',
    'سفارش چیزکیک توت‌فرنگی شما توسط مدیریت دلوشا تایید شد و اکنون آماده پرداخت است.',
    order2Id,
    crypto.randomUUID(),
    adminId,
    'سفارش جدید DLS-140501 ثبت شد',
    'سفارش جدید کیک پسته لاکچری به مبلغ ۱,۳۳۵,۰۰۰ تومان منتظر بررسی ظرفیت و تایید شماست.',
    order1Id
  );
}
