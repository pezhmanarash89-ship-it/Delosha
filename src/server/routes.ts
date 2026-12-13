import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import {
  constantTimeEqualString,
  extractBearerToken,
  hashSecret,
  requireAdmin,
  requireAuth,
  signToken,
  verifySecret,
  verifyToken,
  type AuthenticatedRequest,
} from './auth.ts';
import { db, ORDER_STATUS_LABELS, UPLOADS_DIR } from './db.ts';
import type { OrderStatus, OrderStatusHistoryEntry } from '../types/delosha.ts';

export const apiRouter = express.Router();

const DELOSHA_MODE = process.env.DELOSHA_MODE === 'production' ? 'production' : 'demo';

const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      cb(null, UPLOADS_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_IMAGE_EXT.has(ext) ? ext : '.jpg';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_IMAGE_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error('فرمت تصویر مجاز نیست. فقط JPG، PNG یا WebP پشتیبانی می‌شود.'));
      return;
    }
    cb(null, true);
  },
});

function isValidIranianMobile(mobile: string): boolean {
  return /^09\d{9}$/.test(mobile.trim());
}

function getAdminPasscodeHash(): string | null {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'").get() as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

function logAdminAction(
  adminUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown>
): void {
  db.prepare(
    `INSERT INTO admin_activity_logs (id, admin_user_id, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), adminUserId, action, targetType, targetId, JSON.stringify(details));
}

function createNotification(
  userId: string,
  titleFa: string,
  bodyFa: string,
  type: string,
  relatedId: string | null = null
): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, title_fa, body_fa, type, related_id)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, titleFa, bodyFa, type, relatedId);
}

function hydrateProducts(rows: Array<Record<string, unknown>>) {
  const imgsStmt = db.prepare('SELECT id, product_id, image_url, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC');
  const optsStmt = db.prepare('SELECT id, product_id, option_type, label_fa, price_delta_toman, is_available FROM product_options WHERE product_id = ?');

  return rows.map((r) => {
    const id = String(r.id);
    const images = (imgsStmt.all(id) as Array<Record<string, unknown>>).map((img) => ({
      id: String(img.id),
      productId: String(img.product_id),
      imageUrl: String(img.image_url),
      sortOrder: Number(img.sort_order),
    }));
    const options = (optsStmt.all(id) as Array<Record<string, unknown>>).map((opt) => ({
      id: String(opt.id),
      productId: String(opt.product_id),
      optionType: String(opt.option_type) as 'weight' | 'flavor' | 'size',
      labelFa: String(opt.label_fa),
      priceDeltaToman: Number(opt.price_delta_toman),
      isAvailable: Number(opt.is_available) === 1,
    }));

    return {
      id,
      categoryId: String(r.category_id),
      categoryNameFa: r.category_name_fa ? String(r.category_name_fa) : undefined,
      nameFa: String(r.name_fa),
      slug: String(r.slug),
      descriptionFa: String(r.description_fa),
      basePriceToman: Number(r.base_price_toman),
      discountPriceToman: r.discount_price_toman !== null ? Number(r.discount_price_toman) : null,
      ingredientsFa: String(r.ingredients_fa ?? ''),
      allergensFa: String(r.allergens_fa ?? ''),
      prepTimeHours: Number(r.prep_time_hours),
      dailyCapacity: Number(r.daily_capacity),
      stockCount: Number(r.stock_count),
      isAvailable: Number(r.is_available) === 1,
      isFeatured: Number(r.is_featured) === 1,
      isBestseller: Number(r.is_bestseller) === 1,
      isNew: Number(r.is_new) === 1,
      isSpecialOffer: Number(r.is_special_offer) === 1,
      salesCount: Number(r.sales_count),
      rating: Number(r.rating),
      images,
      options,
    };
  });
}

function hydrateOrders(rows: Array<Record<string, unknown>>) {
  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const payStmt = db.prepare('SELECT id, status, gateway_name, ref_id, paid_at FROM payments WHERE order_id = ?');

  return rows.map((r) => {
    const id = String(r.id);
    const items = (itemsStmt.all(id) as Array<Record<string, unknown>>).map((it) => ({
      id: String(it.id),
      orderId: String(it.order_id),
      productId: it.product_id ? String(it.product_id) : null,
      productNameFa: String(it.product_name_fa),
      unitPriceToman: Number(it.unit_price_toman),
      quantity: Number(it.quantity),
      selectedWeightFa: String(it.selected_weight_fa ?? ''),
      selectedFlavorFa: String(it.selected_flavor_fa ?? ''),
      lineTotalToman: Number(it.line_total_toman),
    }));
    const payRow = payStmt.get(id) as Record<string, unknown> | undefined;
    let history: OrderStatusHistoryEntry[] = [];
    try {
      history = JSON.parse(String(r.status_history || '[]')) as OrderStatusHistoryEntry[];
    } catch {
      history = [];
    }

    return {
      id,
      orderCode: String(r.order_code),
      userId: String(r.user_id),
      customCakeRequestId: r.custom_cake_request_id ? String(r.custom_cake_request_id) : null,
      customerName: String(r.customer_name),
      customerMobile: String(r.customer_mobile),
      fulfillmentType: String(r.fulfillment_type) as 'delivery' | 'pickup',
      deliveryAddress: String(r.delivery_address ?? ''),
      requestedDate: String(r.requested_date),
      requestedTimeRange: String(r.requested_time_range),
      instructions: String(r.instructions ?? ''),
      subtotalToman: Number(r.subtotal_toman),
      deliveryFeeToman: Number(r.delivery_fee_toman),
      totalToman: Number(r.total_toman),
      status: String(r.status) as OrderStatus,
      rejectionReason: String(r.rejection_reason ?? ''),
      statusHistory: history,
      items,
      payment: payRow
        ? {
            id: String(payRow.id),
            status: String(payRow.status) as 'pending' | 'verified' | 'failed' | 'cancelled',
            gatewayName: String(payRow.gateway_name),
            refId: payRow.ref_id ? String(payRow.ref_id) : null,
            paidAt: payRow.paid_at ? String(payRow.paid_at) : null,
          }
        : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });
}

// ---------- HEALTH & MODE ----------
apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    brand: 'DELOSHA Patisserie',
    persianName: 'دلوشا',
    city: 'زنجان',
    mode: DELOSHA_MODE,
    postgresConfigured: Boolean(process.env.DATABASE_URL),
    paymentGatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_MERCHANT_ID),
  });
});

// ---------- AUTHENTICATION ----------
apiRouter.post('/auth/register', (req, res) => {
  const { fullName, mobile, password, city } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'نام و نام خانوادگی معتبر وارد کنید.' });
    return;
  }
  if (typeof mobile !== 'string' || !isValidIranianMobile(mobile)) {
    res.status(400).json({ error: 'شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
    return;
  }

  const normalizedMobile = mobile.trim();
  const existing = db.prepare('SELECT id FROM users WHERE mobile = ?').get(normalizedMobile);
  if (existing) {
    res.status(409).json({ error: 'این شماره موبایل قبلاً ثبت‌نام شده است.' });
    return;
  }

  const id = crypto.randomUUID();
  const hash = hashSecret(password);
  const now = new Date().toISOString();
  const cleanCity = typeof city === 'string' && city.trim() ? city.trim() : 'زنجان';

  db.prepare(
    `INSERT INTO users (id, full_name, mobile, password_hash, role, city, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'customer', ?, ?, ?)`
  ).run(id, fullName.trim(), normalizedMobile, hash, cleanCity, now, now);

  const token = signToken({
    sub: id,
    role: 'customer',
    mobile: normalizedMobile,
    fullName: fullName.trim(),
  });

  res.status(201).json({
    token,
    user: {
      id,
      fullName: fullName.trim(),
      mobile: normalizedMobile,
      role: 'customer',
      city: cleanCity,
      createdAt: now,
    },
  });
});

apiRouter.post('/auth/login', (req, res) => {
  const { mobile, password } = req.body ?? {};
  if (typeof mobile !== 'string' || !isValidIranianMobile(mobile) || typeof password !== 'string') {
    res.status(400).json({ error: 'شماره موبایل یا رمز عبور نامعتبر است.' });
    return;
  }

  const row = db
    .prepare("SELECT id, full_name, mobile, password_hash, role, city, created_at FROM users WHERE mobile = ? AND role = 'customer' AND is_active = 1")
    .get(mobile.trim()) as Record<string, unknown> | undefined;

  if (!row || !verifySecret(password, String(row.password_hash))) {
    res.status(401).json({ error: 'شماره موبایل یا رمز عبور اشتباه است.' });
    return;
  }

  const token = signToken({
    sub: String(row.id),
    role: 'customer',
    mobile: String(row.mobile),
    fullName: String(row.full_name),
  });

  res.json({
    token,
    user: {
      id: String(row.id),
      fullName: String(row.full_name),
      mobile: String(row.mobile),
      role: 'customer',
      city: String(row.city),
      createdAt: String(row.created_at),
    },
  });
});

apiRouter.post('/auth/demo-customer', (_req, res) => {
  if (DELOSHA_MODE === 'production') {
    res.status(403).json({ error: 'ورود دمو در محیط عملیاتی غیرفعال است.' });
    return;
  }
  const row = db
    .prepare("SELECT id, full_name, mobile, city, created_at FROM users WHERE mobile = '09123456789' AND role = 'customer'")
    .get() as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'حساب نمونه یافت نشد.' });
    return;
  }

  const token = signToken({
    sub: String(row.id),
    role: 'customer',
    mobile: String(row.mobile),
    fullName: String(row.full_name),
  });

  res.json({
    token,
    user: {
      id: String(row.id),
      fullName: String(row.full_name),
      mobile: String(row.mobile),
      role: 'customer',
      city: String(row.city),
      createdAt: String(row.created_at),
    },
  });
});

apiRouter.get('/auth/admin/status', (_req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const storedHash = getAdminPasscodeHash();
  res.json({
    mode: DELOSHA_MODE,
    envPasscodeConfigured: envConfigured,
    isClaimed: Boolean(storedHash),
    needsSetup: !envConfigured && !storedHash,
  });
});

apiRouter.post('/auth/admin/setup', (req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  if (envConfigured || getAdminPasscodeHash()) {
    res.status(409).json({ error: 'رمز مدیریت قبلاً تنظیم شده است.' });
    return;
  }

  const { passcode } = req.body ?? {};
  if (typeof passcode !== 'string' || passcode.trim().length < 6) {
    res.status(400).json({ error: 'رمز عبور مدیریت باید حداقل ۶ کاراکتر باشد.' });
    return;
  }

  const hash = hashSecret(passcode.trim());
  const insertResult = db
    .prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('admin_passcode_hash', ?)")
    .run(hash);
  if (insertResult.changes === 0) {
    res.status(409).json({ error: 'رمز مدیریت قبلاً توسط مدیر ثبت شده است.' });
    return;
  }

  const adminRow = db
    .prepare("SELECT id, full_name, mobile, city, created_at FROM users WHERE role = 'admin' LIMIT 1")
    .get() as Record<string, unknown>;

  const token = signToken({
    sub: String(adminRow.id),
    role: 'admin',
    mobile: String(adminRow.mobile),
    fullName: String(adminRow.full_name),
  });

  logAdminAction(String(adminRow.id), 'admin_first_run_setup', 'system', null, { mode: DELOSHA_MODE });

  res.status(201).json({
    token,
    user: {
      id: String(adminRow.id),
      fullName: String(adminRow.full_name),
      mobile: String(adminRow.mobile),
      role: 'admin',
      city: String(adminRow.city),
      createdAt: String(adminRow.created_at),
    },
  });
});

apiRouter.post('/auth/admin/login', (req, res) => {
  const { passcode } = req.body ?? {};
  if (typeof passcode !== 'string' || !passcode.trim()) {
    res.status(400).json({ error: 'رمز مدیریت را وارد کنید.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const storedHash = getAdminPasscodeHash();

  let verified = false;
  if (envPasscode) {
    verified = constantTimeEqualString(passcode.trim(), envPasscode);
  } else if (storedHash) {
    verified = verifySecret(passcode.trim(), storedHash);
  } else {
    res.status(400).json({ error: 'ابتدا رمز عبور مدیریت را در فرم راه‌اندازی اولیه تنظیم کنید.' });
    return;
  }

  if (!verified) {
    res.status(401).json({ error: 'رمز عبور مدیریت نادرست است.' });
    return;
  }

  const adminRow = db
    .prepare("SELECT id, full_name, mobile, city, created_at FROM users WHERE role = 'admin' LIMIT 1")
    .get() as Record<string, unknown>;

  const token = signToken({
    sub: String(adminRow.id),
    role: 'admin',
    mobile: String(adminRow.mobile),
    fullName: String(adminRow.full_name),
  });

  res.json({
    token,
    user: {
      id: String(adminRow.id),
      fullName: String(adminRow.full_name),
      mobile: String(adminRow.mobile),
      role: 'admin',
      city: String(adminRow.city),
      createdAt: String(adminRow.created_at),
    },
  });
});

// ---------- PUBLIC CATALOG ----------
apiRouter.get('/categories', (req, res) => {
  const token = extractBearerToken(req);
  const auth = token ? verifyToken(token) : null;
  const includeInactive = req.query.includeInactive === '1' && auth?.role === 'admin';

  const rows = db
    .prepare(
      includeInactive
        ? 'SELECT * FROM categories ORDER BY sort_order ASC'
        : 'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC'
    )
    .all() as Array<Record<string, unknown>>;

  res.json(
    rows.map((c) => ({
      id: String(c.id),
      slug: String(c.slug),
      nameFa: String(c.name_fa),
      sortOrder: Number(c.sort_order),
      isActive: Number(c.is_active) === 1,
    }))
  );
});

apiRouter.get('/products', (req, res) => {
  const token = extractBearerToken(req);
  const auth = token ? verifyToken(token) : null;
  const includeInactive = req.query.includeInactive === '1' && auth?.role === 'admin';

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (!includeInactive) {
    where.push('c.is_active = 1');
  }
  if (req.query.availableOnly === '1') {
    where.push('p.is_available = 1 AND p.stock_count > 0');
  }
  if (typeof req.query.category === 'string' && req.query.category && req.query.category !== 'all') {
    where.push('(c.slug = ? OR p.category_id = ?)');
    params.push(req.query.category, req.query.category);
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const q = `%${req.query.search.trim()}%`;
    where.push('(p.name_fa LIKE ? OR p.description_fa LIKE ? OR p.ingredients_fa LIKE ?)');
    params.push(q, q, q);
  }
  if (req.query.featured === '1') where.push('p.is_featured = 1');
  if (req.query.bestseller === '1') where.push('p.is_bestseller = 1');
  if (req.query.isNew === '1') where.push('p.is_new = 1');
  if (req.query.specialOffer === '1') where.push('p.is_special_offer = 1');

  let orderBy = 'p.is_featured DESC, p.sales_count DESC';
  if (req.query.sort === 'price_asc') orderBy = 'COALESCE(p.discount_price_toman, p.base_price_toman) ASC';
  else if (req.query.sort === 'price_desc') orderBy = 'COALESCE(p.discount_price_toman, p.base_price_toman) DESC';
  else if (req.query.sort === 'newest') orderBy = 'p.is_new DESC, p.created_at DESC';
  else if (req.query.sort === 'bestseller') orderBy = 'p.sales_count DESC';

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const sql = `
    SELECT p.*, c.name_fa AS category_name_fa
    FROM products p
    JOIN categories c ON p.category_id = c.id
    ${whereSql}
    ORDER BY ${orderBy}
  `;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json(hydrateProducts(rows));
});

apiRouter.get('/products/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT p.*, c.name_fa AS category_name_fa
       FROM products p JOIN categories c ON p.category_id = c.id
       WHERE p.id = ? OR p.slug = ?`
    )
    .get(req.params.id, req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'محصول مورد نظر یافت نشد.' });
    return;
  }
  res.json(hydrateProducts([row])[0]);
});

// ---------- CUSTOMER ACCOUNT ----------
apiRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const row = db
    .prepare('SELECT id, full_name, mobile, role, city, created_at FROM users WHERE id = ?')
    .get(req.authUser!.sub) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'کاربر یافت نشد.' });
    return;
  }
  res.json({
    id: String(row.id),
    fullName: String(row.full_name),
    mobile: String(row.mobile),
    role: String(row.role),
    city: String(row.city),
    createdAt: String(row.created_at),
  });
});

apiRouter.put('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const { fullName, city } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'نام معتبر وارد کنید.' });
    return;
  }
  const cleanCity = typeof city === 'string' && city.trim() ? city.trim() : 'زنجان';
  db.prepare("UPDATE users SET full_name = ?, city = ?, updated_at = datetime('now') WHERE id = ?").run(
    fullName.trim(),
    cleanCity,
    req.authUser!.sub
  );
  res.json({ ok: true, fullName: fullName.trim(), city: cleanCity });
});

apiRouter.get('/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.authUser!.sub) as Array<Record<string, unknown>>;
  res.json(
    rows.map((a) => ({
      id: String(a.id),
      userId: String(a.user_id),
      title: String(a.title),
      city: String(a.city),
      addressLine: String(a.address_line),
      postalCode: String(a.postal_code ?? ''),
      isDefault: Number(a.is_default) === 1,
    }))
  );
});

apiRouter.post('/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
  const { title, city, addressLine, postalCode, isDefault } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof addressLine !== 'string' || addressLine.trim().length < 6) {
    res.status(400).json({ error: 'عنوان و نشانی کامل الزامی است.' });
    return;
  }
  const id = crypto.randomUUID();
  const cleanCity = typeof city === 'string' && city.trim() ? city.trim() : 'زنجان';
  if (isDefault) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.authUser!.sub);
  }
  db.prepare(
    `INSERT INTO addresses (id, user_id, title, city, address_line, postal_code, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.authUser!.sub,
    title.trim(),
    cleanCity,
    addressLine.trim(),
    typeof postalCode === 'string' ? postalCode.trim() : '',
    isDefault ? 1 : 0
  );
  res.status(201).json({
    id,
    userId: req.authUser!.sub,
    title: title.trim(),
    city: cleanCity,
    addressLine: addressLine.trim(),
    postalCode: typeof postalCode === 'string' ? postalCode.trim() : '',
    isDefault: Boolean(isDefault),
  });
});

apiRouter.delete('/addresses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(req.params.id, req.authUser!.sub);
  res.json({ ok: true });
});

apiRouter.get('/favorites', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db.prepare('SELECT product_id FROM favorites WHERE user_id = ?').all(req.authUser!.sub) as Array<{
    product_id: string;
  }>;
  res.json(rows.map((r) => r.product_id));
});

apiRouter.post('/favorites/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db
    .prepare('SELECT 1 FROM favorites WHERE user_id = ? AND product_id = ?')
    .get(req.authUser!.sub, req.params.productId);
  if (existing) {
    db.prepare('DELETE FROM favorites WHERE user_id = ? AND product_id = ?').run(
      req.authUser!.sub,
      req.params.productId
    );
    res.json({ isFavorite: false });
  } else {
    db.prepare('INSERT INTO favorites (user_id, product_id) VALUES (?, ?)').run(
      req.authUser!.sub,
      req.params.productId
    );
    res.json({ isFavorite: true });
  }
});

apiRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(req.authUser!.sub) as Array<Record<string, unknown>>;
  res.json(
    rows.map((n) => ({
      id: String(n.id),
      userId: String(n.user_id),
      titleFa: String(n.title_fa),
      bodyFa: String(n.body_fa),
      type: String(n.type),
      relatedId: n.related_id ? String(n.related_id) : null,
      isRead: Number(n.is_read) === 1,
      createdAt: String(n.created_at),
    }))
  );
});

apiRouter.post('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    req.params.id,
    req.authUser!.sub
  );
  res.json({ ok: true });
});

// ---------- IMAGE UPLOAD (SAFE CONFINED STORAGE) ----------
apiRouter.post('/upload', requireAuth, (req: AuthenticatedRequest, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در آپلود تصویر' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'فایل تصویر ارسال نشده است.' });
      return;
    }
    const resolved = path.resolve(req.file.path);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      fs.unlinkSync(resolved);
      res.status(400).json({ error: 'مسیر ذخیره تصویر نامعتبر است.' });
      return;
    }
    res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
  });
});

// ---------- ORDERS & CRITICAL APPROVAL-BEFORE-PAYMENT WORKFLOW ----------
apiRouter.post('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    idempotencyKey,
    customerName,
    customerMobile,
    fulfillmentType,
    deliveryAddress,
    requestedDate,
    requestedTimeRange,
    instructions,
    items,
  } = req.body ?? {};

  if (typeof idempotencyKey === 'string' && idempotencyKey.trim()) {
    const duplicate = db
      .prepare('SELECT * FROM orders WHERE idempotency_key = ? AND user_id = ?')
      .get(idempotencyKey.trim(), req.authUser!.sub) as Record<string, unknown> | undefined;
    if (duplicate) {
      res.json(hydrateOrders([duplicate])[0]);
      return;
    }
  }

  if (typeof customerName !== 'string' || customerName.trim().length < 2) {
    res.status(400).json({ error: 'نام تحویل‌گیرنده الزامی است.' });
    return;
  }
  if (typeof customerMobile !== 'string' || !isValidIranianMobile(customerMobile)) {
    res.status(400).json({ error: 'شماره موبایل معتبر نیست.' });
    return;
  }
  if (fulfillmentType !== 'delivery' && fulfillmentType !== 'pickup') {
    res.status(400).json({ error: 'روش دریافت سفارش نامعتبر است.' });
    return;
  }
  if (fulfillmentType === 'delivery' && (typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 6)) {
    res.status(400).json({ error: 'برای ارسال با پیک، نشانی دقیق در زنجان الزامی است.' });
    return;
  }
  if (typeof requestedDate !== 'string' || !requestedDate.trim() || typeof requestedTimeRange !== 'string' || !requestedTimeRange.trim()) {
    res.status(400).json({ error: 'تاریخ و بازه زمانی تحویل الزامی است.' });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'سبد خرید خالی است.' });
    return;
  }

  // Server-side price & availability calculation (NEVER trust client prices)
  let subtotalToman = 0;
  const verifiedItems: Array<{
    productId: string;
    productNameFa: string;
    unitPriceToman: number;
    quantity: number;
    selectedWeightFa: string;
    selectedFlavorFa: string;
    lineTotalToman: number;
  }> = [];

  for (const rawItem of items) {
    const productId = String(rawItem?.productId ?? '');
    const quantity = Number(rawItem?.quantity ?? 0);
    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      res.status(400).json({ error: 'تعداد یا شناسه محصول نامعتبر است.' });
      return;
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as
      | Record<string, unknown>
      | undefined;
    if (!product) {
      res.status(404).json({ error: 'یکی از محصولات سبد خرید یافت نشد.' });
      return;
    }
    if (Number(product.is_available) !== 1 || Number(product.stock_count) < quantity) {
      res.status(409).json({
        error: `متأسفانه محصول «${String(product.name_fa)}» در حال حاضر موجودی کافی ندارد.`,
      });
      return;
    }

    const basePrice =
      product.discount_price_toman !== null
        ? Number(product.discount_price_toman)
        : Number(product.base_price_toman);

    let optionDelta = 0;
    let selectedWeightFa = '';
    let selectedFlavorFa = '';

    if (typeof rawItem.weightOptionId === 'string' && rawItem.weightOptionId) {
      const wOpt = db
        .prepare("SELECT * FROM product_options WHERE id = ? AND product_id = ? AND is_available = 1")
        .get(rawItem.weightOptionId, productId) as Record<string, unknown> | undefined;
      if (wOpt) {
        optionDelta += Number(wOpt.price_delta_toman);
        selectedWeightFa = String(wOpt.label_fa);
      }
    }
    if (typeof rawItem.flavorOptionId === 'string' && rawItem.flavorOptionId) {
      const fOpt = db
        .prepare("SELECT * FROM product_options WHERE id = ? AND product_id = ? AND is_available = 1")
        .get(rawItem.flavorOptionId, productId) as Record<string, unknown> | undefined;
      if (fOpt) {
        optionDelta += Number(fOpt.price_delta_toman);
        selectedFlavorFa = String(fOpt.label_fa);
      }
    }

    const unitPriceToman = Math.max(0, basePrice + optionDelta);
    const lineTotalToman = unitPriceToman * quantity;
    subtotalToman += lineTotalToman;

    verifiedItems.push({
      productId,
      productNameFa: String(product.name_fa),
      unitPriceToman,
      quantity,
      selectedWeightFa: selectedWeightFa || String(rawItem.selectedWeightFa ?? ''),
      selectedFlavorFa: selectedFlavorFa || String(rawItem.selectedFlavorFa ?? ''),
      lineTotalToman,
    });
  }

  const deliveryFeeToman = fulfillmentType === 'pickup' || subtotalToman >= 1500000 ? 0 : 85000;
  const totalToman = subtotalToman + deliveryFeeToman;

  const orderId = crypto.randomUUID();
  const orderCode = `DLS-${Math.floor(140510 + Math.random() * 850000)}`;
  const now = new Date().toISOString();
  const initialHistory: OrderStatusHistoryEntry[] = [
    {
      status: 'pending_review',
      labelFa: ORDER_STATUS_LABELS.pending_review,
      timestamp: now,
      note: 'سفارش ثبت شد و در انتظار بررسی موجودی و ظرفیت تولید توسط مدیر دلوشا است.',
      actor: 'مشتری',
    },
  ];

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO orders (
        id, order_code, idempotency_key, user_id, customer_name, customer_mobile,
        fulfillment_type, delivery_address, requested_date, requested_time_range, instructions,
        subtotal_toman, delivery_fee_toman, total_toman, status, status_history, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?)`
    ).run(
      orderId,
      orderCode,
      typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : null,
      req.authUser!.sub,
      customerName.trim(),
      customerMobile.trim(),
      fulfillmentType,
      fulfillmentType === 'delivery' ? deliveryAddress.trim() : 'تحویل حضوری از کارگاه دلوشا (زنجان)',
      requestedDate.trim(),
      requestedTimeRange.trim(),
      typeof instructions === 'string' ? instructions.trim() : '',
      subtotalToman,
      deliveryFeeToman,
      totalToman,
      JSON.stringify(initialHistory),
      now,
      now
    );

    const insertItem = db.prepare(
      `INSERT INTO order_items (
        id, order_id, product_id, product_name_fa, unit_price_toman, quantity,
        selected_weight_fa, selected_flavor_fa, line_total_toman
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of verifiedItems) {
      insertItem.run(
        crypto.randomUUID(),
        orderId,
        item.productId,
        item.productNameFa,
        item.unitPriceToman,
        item.quantity,
        item.selectedWeightFa,
        item.selectedFlavorFa,
        item.lineTotalToman
      );
    }

    createNotification(
      'usr-admin-delosha',
      `سفارش جدید ${orderCode} ثبت شد`,
      `سفارش ${customerName.trim()} به مبلغ ${totalToman.toLocaleString('fa-IR')} تومان منتظر بررسی و تایید شماست.`,
      'admin_order',
      orderId
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const created = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
  res.status(201).json(hydrateOrders([created])[0]);
});

apiRouter.get('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.authUser!.sub) as Array<Record<string, unknown>>;
  res.json(hydrateOrders(rows));
});

apiRouter.get('/orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }
  if (String(row.user_id) !== req.authUser!.sub && req.authUser!.role !== 'admin') {
    res.status(403).json({ error: 'دسترسی غیرمجاز به سفارش.' });
    return;
  }
  res.json(hydrateOrders([row])[0]);
});

apiRouter.post('/orders/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.authUser!.sub) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }
  const status = String(row.status) as OrderStatus;
  if (!['pending_review', 'approved', 'awaiting_payment'].includes(status)) {
    res.status(400).json({ error: 'سفارش پس از پرداخت یا شروع آماده‌سازی قابل لغو توسط مشتری نیست.' });
    return;
  }

  const now = new Date().toISOString();
  const history = JSON.parse(String(row.status_history || '[]')) as OrderStatusHistoryEntry[];
  history.push({
    status: 'cancelled',
    labelFa: ORDER_STATUS_LABELS.cancelled,
    timestamp: now,
    note: 'سفارش توسط مشتری لغو شد.',
    actor: 'مشتری',
  });

  db.prepare("UPDATE orders SET status = 'cancelled', status_history = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(history),
    now,
    req.params.id
  );
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json(hydrateOrders([updated])[0]);
});

// ---------- PAYMENT GATEWAY (STRICTLY AFTER OWNER APPROVAL) ----------
apiRouter.post('/orders/:id/payment/initiate', requireAuth, (req: AuthenticatedRequest, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.authUser!.sub) as
    | Record<string, unknown>
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }

  const status = String(order.status) as OrderStatus;
  if (status === 'pending_review') {
    res.status(403).json({
      error: 'امکان پرداخت قبل از بررسی و تایید سفارش توسط مدیر دلوشا وجود ندارد.',
    });
    return;
  }
  if (status === 'paid' || status === 'preparing' || status === 'ready_for_delivery' || status === 'delivered') {
    res.status(409).json({ error: 'این سفارش قبلاً پرداخت شده است.' });
    return;
  }
  if (status !== 'awaiting_payment' && status !== 'approved') {
    res.status(400).json({ error: 'وضعیت فعلی سفارش اجازه پرداخت نمی‌دهد.' });
    return;
  }

  const amountToman = Number(order.total_toman);
  const existingPayment = db.prepare('SELECT * FROM payments WHERE order_id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;

  if (existingPayment && String(existingPayment.status) === 'verified') {
    res.status(409).json({ error: 'تراکنش موفق برای این سفارش قبلاً ثبت شده است.' });
    return;
  }

  const paymentId = existingPayment ? String(existingPayment.id) : crypto.randomUUID();
  const gatewayName = DELOSHA_MODE === 'production' && process.env.PAYMENT_GATEWAY_MERCHANT_ID ? 'zarinpal' : 'zarinpal_sandbox';
  if (!existingPayment) {
    db.prepare(
      `INSERT INTO payments (id, order_id, user_id, amount_toman, gateway_name, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`
    ).run(paymentId, req.params.id, req.authUser!.sub, amountToman, gatewayName);
  }

  const authority = `DLS-AUTH-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  db.prepare(
    `INSERT INTO payment_transactions (id, payment_id, order_id, authority, amount_toman, gateway_mode, status)
     VALUES (?, ?, ?, ?, ?, ?, 'initiated')`
  ).run(crypto.randomUUID(), paymentId, req.params.id, authority, amountToman, DELOSHA_MODE);

  res.json({
    authority,
    orderId: String(order.id),
    orderCode: String(order.order_code),
    amountToman,
    gatewayMode: DELOSHA_MODE,
    isSimulated: DELOSHA_MODE !== 'production' || !process.env.PAYMENT_GATEWAY_MERCHANT_ID,
  });
});

apiRouter.post('/payments/verify', requireAuth, (req: AuthenticatedRequest, res) => {
  const { authority, outcome } = req.body ?? {};
  if (typeof authority !== 'string' || !authority.trim()) {
    res.status(400).json({ error: 'شناسه تراکنش (Authority) معتبر نیست.' });
    return;
  }

  const tx = db.prepare('SELECT * FROM payment_transactions WHERE authority = ?').get(authority.trim()) as
    | Record<string, unknown>
    | undefined;
  if (!tx) {
    res.status(404).json({ error: 'تراکنش یافت نشد.' });
    return;
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(String(tx.order_id)) as
    | Record<string, unknown>
    | undefined;
  if (!order || String(order.user_id) !== req.authUser!.sub) {
    res.status(403).json({ error: 'دسترسی غیرمجاز به تایید تراکنش.' });
    return;
  }
  if (String(tx.status) !== 'initiated') {
    res.status(409).json({ error: 'این تراکنش قبلاً پردازش شده است.' });
    return;
  }

  // In Production Mode with a live merchant ID, this would call Zarinpal /v4/payment/verify.json on the server.
  if (DELOSHA_MODE === 'production' && !process.env.PAYMENT_GATEWAY_MERCHANT_ID) {
    res.status(503).json({ error: 'درگاه پرداخت واقعی پیکربندی نشده است.' });
    return;
  }

  const safeOutcome = outcome === 'failed' || outcome === 'cancelled' ? outcome : 'verified';
  const now = new Date().toISOString();

  if (safeOutcome !== 'verified') {
    db.prepare(
      `UPDATE payment_transactions SET status = ?, raw_response = ?, verified_at = ? WHERE id = ?`
    ).run(safeOutcome, JSON.stringify({ sandboxOutcome: safeOutcome }), now, String(tx.id));
    db.prepare('UPDATE payments SET status = ? WHERE id = ?').run(safeOutcome, String(tx.payment_id));
    res.json({
      verified: false,
      status: safeOutcome,
      message: safeOutcome === 'cancelled' ? 'پرداخت توسط کاربر لغو شد.' : 'پرداخت ناموفق بود. می‌توانید مجدداً تلاش کنید.',
    });
    return;
  }

  const refId = String(Math.floor(10000000 + Math.random() * 89999999));
  const history = JSON.parse(String(order.status_history || '[]')) as OrderStatusHistoryEntry[];
  history.push({
    status: 'paid',
    labelFa: ORDER_STATUS_LABELS.paid,
    timestamp: now,
    note: `پرداخت در درگاه آزمایشی تایید شد (کد رهگیری: ${refId})`,
    actor: 'تایید سرور درگاه',
  });

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE payment_transactions SET status = 'verified', gateway_ref_id = ?, raw_response = ?, verified_at = ? WHERE id = ?`
    ).run(refId, JSON.stringify({ sandbox: true, refId }), now, String(tx.id));

    db.prepare(
      `UPDATE payments SET status = 'verified', ref_id = ?, paid_at = ? WHERE id = ?`
    ).run(refId, now, String(tx.payment_id));

    db.prepare(
      `UPDATE orders SET status = 'paid', status_history = ?, updated_at = ? WHERE id = ?`
    ).run(JSON.stringify(history), now, String(order.id));

    const orderItems = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(String(order.id)) as Array<{
      product_id: string | null;
      quantity: number;
    }>;
    for (const it of orderItems) {
      if (it.product_id) {
        db.prepare(
          'UPDATE products SET sales_count = sales_count + ?, stock_count = MAX(0, stock_count - ?) WHERE id = ?'
        ).run(it.quantity, it.quantity, it.product_id);
      }
    }

    createNotification(
      req.authUser!.sub,
      `پرداخت سفارش ${String(order.order_code)} تایید شد`,
      `پرداخت شما با کد رهگیری ${refId} با موفقیت ثبت شد و سفارش وارد مرحله آماده‌سازی می‌شود.`,
      'payment',
      String(order.id)
    );
    createNotification(
      'usr-admin-delosha',
      `سفارش ${String(order.order_code)} پرداخت شد`,
      `مبلغ ${Number(order.total_toman).toLocaleString('fa-IR')} تومان تایید شد (کد رهگیری: ${refId}). آماده شروع پخت.`,
      'admin_payment',
      String(order.id)
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(String(order.id)) as Record<string, unknown>;
  res.json({
    verified: true,
    status: 'verified',
    refId,
    order: hydrateOrders([updatedOrder])[0],
  });
});

// ---------- CUSTOM CAKE REQUESTS ----------
apiRouter.get('/custom-cakes', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM custom_cake_requests WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.authUser!.sub) as Array<Record<string, unknown>>;
  res.json(
    rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      referenceImageUrl: String(r.reference_image_url ?? ''),
      approxWeightKg: Number(r.approx_weight_kg),
      flavorFa: String(r.flavor_fa),
      inscriptionText: String(r.inscription_text ?? ''),
      desiredDate: String(r.desired_date),
      instructions: String(r.instructions ?? ''),
      status: String(r.status),
      proposedPriceToman: r.proposed_price_toman !== null ? Number(r.proposed_price_toman) : null,
      adminNote: String(r.admin_note ?? ''),
      linkedOrderId: r.linked_order_id ? String(r.linked_order_id) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }))
  );
});

apiRouter.post('/custom-cakes', requireAuth, (req: AuthenticatedRequest, res) => {
  const { referenceImageUrl, approxWeightKg, flavorFa, inscriptionText, desiredDate, instructions } = req.body ?? {};
  const weight = Number(approxWeightKg);
  if (!Number.isFinite(weight) || weight < 0.5 || weight > 25) {
    res.status(400).json({ error: 'وزن تقریبی کیک باید بین ۰.۵ تا ۲۵ کیلوگرم باشد.' });
    return;
  }
  if (typeof flavorFa !== 'string' || !flavorFa.trim() || typeof desiredDate !== 'string' || !desiredDate.trim()) {
    res.status(400).json({ error: 'طعم کیک و تاریخ تحویل الزامی است.' });
    return;
  }

  const safeImageUrl =
    typeof referenceImageUrl === 'string' &&
    (referenceImageUrl.startsWith('/uploads/') || referenceImageUrl.startsWith('/src/assets/'))
      ? referenceImageUrl
      : '';

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO custom_cake_requests (
      id, user_id, reference_image_url, approx_weight_kg, flavor_fa, inscription_text,
      desired_date, instructions, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_quote', ?, ?)`
  ).run(
    id,
    req.authUser!.sub,
    safeImageUrl,
    weight,
    flavorFa.trim(),
    typeof inscriptionText === 'string' ? inscriptionText.trim() : '',
    desiredDate.trim(),
    typeof instructions === 'string' ? instructions.trim() : '',
    now,
    now
  );

  createNotification(
    'usr-admin-delosha',
    'درخواست کیک اختصاصی جدید',
    `درخواست کیک سفارشی ${weight} کیلویی (${flavorFa.trim()}) برای تاریخ ${desiredDate.trim()} ثبت شد.`,
    'admin_custom_cake',
    id
  );

  res.status(201).json({
    id,
    userId: req.authUser!.sub,
    referenceImageUrl: safeImageUrl,
    approxWeightKg: weight,
    flavorFa: flavorFa.trim(),
    inscriptionText: typeof inscriptionText === 'string' ? inscriptionText.trim() : '',
    desiredDate: desiredDate.trim(),
    instructions: typeof instructions === 'string' ? instructions.trim() : '',
    status: 'pending_quote',
    proposedPriceToman: null,
    adminNote: '',
    linkedOrderId: null,
    createdAt: now,
    updatedAt: now,
  });
});

apiRouter.post('/custom-cakes/:id/respond', requireAuth, (req: AuthenticatedRequest, res) => {
  const { decision, fulfillmentType, deliveryAddress, requestedTimeRange } = req.body ?? {};
  const ccr = db
    .prepare('SELECT * FROM custom_cake_requests WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.authUser!.sub) as Record<string, unknown> | undefined;

  if (!ccr) {
    res.status(404).json({ error: 'درخواست کیک اختصاصی یافت نشد.' });
    return;
  }
  if (String(ccr.status) !== 'quoted' || ccr.proposed_price_toman === null) {
    res.status(400).json({ error: 'هنوز پیش‌فاکتور توسط مدیر ارسال نشده است.' });
    return;
  }

  const now = new Date().toISOString();
  if (decision === 'reject') {
    db.prepare("UPDATE custom_cake_requests SET status = 'rejected_by_customer', updated_at = ? WHERE id = ?").run(
      now,
      req.params.id
    );
    res.json({ ok: true, status: 'rejected_by_customer', order: null });
    return;
  }

  if (decision !== 'accept') {
    res.status(400).json({ error: 'تصمیم نامعتبر است.' });
    return;
  }

  const user = db.prepare('SELECT full_name, mobile FROM users WHERE id = ?').get(req.authUser!.sub) as {
    full_name: string;
    mobile: string;
  };

  const fType = fulfillmentType === 'delivery' ? 'delivery' : 'pickup';
  const subtotal = Number(ccr.proposed_price_toman);
  const deliveryFee = fType === 'pickup' || subtotal >= 1500000 ? 0 : 85000;
  const total = subtotal + deliveryFee;

  const orderId = crypto.randomUUID();
  const orderCode = `DLS-C${Math.floor(14050 + Math.random() * 85000)}`;
  const history: OrderStatusHistoryEntry[] = [
    {
      status: 'pending_review',
      labelFa: ORDER_STATUS_LABELS.pending_review,
      timestamp: now,
      note: 'پیش‌فاکتور کیک اختصاصی توسط مشتری تایید شد و سفارش وارد صف تایید نهایی مدیر شد.',
      actor: 'مشتری',
    },
  ];

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO orders (
        id, order_code, user_id, custom_cake_request_id, customer_name, customer_mobile,
        fulfillment_type, delivery_address, requested_date, requested_time_range, instructions,
        subtotal_toman, delivery_fee_toman, total_toman, status, status_history, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?)`
    ).run(
      orderId,
      orderCode,
      req.authUser!.sub,
      req.params.id,
      user.full_name,
      user.mobile,
      fType,
      fType === 'delivery' && typeof deliveryAddress === 'string' && deliveryAddress.trim()
        ? deliveryAddress.trim()
        : 'تحویل حضوری از کارگاه دلوشا (زنجان)',
      String(ccr.desired_date),
      typeof requestedTimeRange === 'string' && requestedTimeRange.trim() ? requestedTimeRange.trim() : '۱۶:۰۰ تا ۱۸:۰۰',
      `متن روی کیک: ${String(ccr.inscription_text || 'ندارد')} | ${String(ccr.instructions || '')}`,
      subtotal,
      deliveryFee,
      total,
      JSON.stringify(history),
      now,
      now
    );

    db.prepare(
      `INSERT INTO order_items (
        id, order_id, product_id, product_name_fa, unit_price_toman, quantity,
        selected_weight_fa, selected_flavor_fa, line_total_toman
      ) VALUES (?, ?, NULL, ?, ?, 1, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      orderId,
      'کیک اختصاصی دلوشا (سفارش ویژه)',
      subtotal,
      `${Number(ccr.approx_weight_kg)} کیلوگرم`,
      String(ccr.flavor_fa),
      subtotal
    );

    db.prepare(
      "UPDATE custom_cake_requests SET status = 'accepted', linked_order_id = ?, updated_at = ? WHERE id = ?"
    ).run(orderId, now, req.params.id);

    createNotification(
      'usr-admin-delosha',
      `مشتری پیش‌فاکتور کیک اختصاصی را پذیرفت (${orderCode})`,
      'سفارش کیک اختصاصی ایجاد شد و برای باز کردن درگاه پرداخت منتظر تایید نهایی شماست.',
      'admin_order',
      orderId
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
  res.json({ ok: true, status: 'accepted', order: hydrateOrders([createdOrder])[0] });
});

// ---------- ADMINISTRATOR PANEL ROUTES (SERVER-ENFORCED RBAC) ----------
apiRouter.get('/admin/dashboard', requireAdmin, (_req, res) => {
  const counts = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) AS pending_review,
        SUM(CASE WHEN status IN ('approved', 'awaiting_payment') THEN 1 ELSE 0 END) AS awaiting_payment,
        SUM(CASE WHEN status IN ('paid', 'preparing', 'ready_for_delivery') THEN 1 ELSE 0 END) AS in_preparation,
        SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status IN ('rejected', 'cancelled') THEN 1 ELSE 0 END) AS rejected_cancelled,
        COUNT(*) AS total_orders
      FROM orders`
    )
    .get() as Record<string, number | null>;

  const revenue = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status IN ('paid', 'preparing', 'ready_for_delivery', 'delivered') THEN total_toman ELSE 0 END), 0) AS total_rev,
        COALESCE(SUM(CASE WHEN status IN ('paid', 'preparing', 'ready_for_delivery', 'delivered') AND date(created_at) = date('now') THEN total_toman ELSE 0 END), 0) AS daily_rev
      FROM orders`
    )
    .get() as { total_rev: number; daily_rev: number };

  const pendingCustom = db
    .prepare("SELECT COUNT(*) AS cnt FROM custom_cake_requests WHERE status = 'pending_quote'")
    .get() as { cnt: number };

  const bestSelling = db
    .prepare(
      `SELECT id, name_fa, sales_count, (sales_count * COALESCE(discount_price_toman, base_price_toman)) AS revenue_toman
       FROM products ORDER BY sales_count DESC LIMIT 5`
    )
    .all() as Array<Record<string, unknown>>;

  const totalOrdersCount = Number(counts.total_orders ?? 0);
  const totalRevenueToman = Number(revenue.total_rev ?? 0);

  res.json({
    newOrdersCount: Number(counts.pending_review ?? 0),
    awaitingApprovalCount: Number(counts.pending_review ?? 0),
    awaitingPaymentCount: Number(counts.awaiting_payment ?? 0),
    inPreparationCount: Number(counts.in_preparation ?? 0),
    completedCount: Number(counts.completed ?? 0),
    rejectedOrCancelledCount: Number(counts.rejected_cancelled ?? 0),
    dailySalesToman: Number(revenue.daily_rev ?? 0),
    totalRevenueToman,
    totalOrdersCount,
    pendingCustomCakesCount: Number(pendingCustom.cnt ?? 0),
    bestSellingProducts: bestSelling.map((b) => ({
      id: String(b.id),
      nameFa: String(b.name_fa),
      salesCount: Number(b.sales_count),
      revenueToman: Number(b.revenue_toman),
    })),
    monthlySales: [
      { monthFa: 'مهر ۱۴۰۵', ordersCount: 14, revenueToman: 16400000 },
      { monthFa: 'آبان ۱۴۰۵', ordersCount: 19, revenueToman: 22850000 },
      {
        monthFa: 'آذر ۱۴۰۵',
        ordersCount: totalOrdersCount,
        revenueToman: totalRevenueToman,
      },
    ],
  });
});

apiRouter.get('/admin/orders', requireAdmin, (req, res) => {
  const statusFilter = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : null;
  const rows = statusFilter
    ? (db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC').all(statusFilter) as Array<
        Record<string, unknown>
      >)
    : (db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);
  res.json(hydrateOrders(rows));
});

apiRouter.post('/admin/orders/:id/approve', requireAdmin, (req: AuthenticatedRequest, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }
  if (String(order.status) !== 'pending_review') {
    res.status(400).json({ error: 'فقط سفارش‌های در انتظار بررسی قابل تایید هستند.' });
    return;
  }

  const now = new Date().toISOString();
  const note = typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim() : 'ظرفیت تولید و موجودی تایید شد.';
  const history = JSON.parse(String(order.status_history || '[]')) as OrderStatusHistoryEntry[];
  history.push(
    {
      status: 'approved',
      labelFa: ORDER_STATUS_LABELS.approved,
      timestamp: now,
      note,
      actor: 'مدیر دلوشا',
    },
    {
      status: 'awaiting_payment',
      labelFa: ORDER_STATUS_LABELS.awaiting_payment,
      timestamp: now,
      note: 'درگاه پرداخت برای مشتری فعال شد.',
      actor: 'سیستم',
    }
  );

  db.prepare("UPDATE orders SET status = 'awaiting_payment', status_history = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(history),
    now,
    req.params.id
  );

  createNotification(
    String(order.user_id),
    `سفارش ${String(order.order_code)} تایید شد`,
    'سفارش شما توسط مدیریت دلوشا تایید شد. لطفاً برای نهایی کردن سفارش، پرداخت را انجام دهید.',
    'order_approved',
    String(order.id)
  );
  logAdminAction(req.authUser!.sub, 'approve_order', 'order', String(order.id), {
    orderCode: String(order.order_code),
    note,
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json(hydrateOrders([updated])[0]);
});

apiRouter.post('/admin/orders/:id/reject', requireAdmin, (req: AuthenticatedRequest, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 4) {
    res.status(400).json({ error: 'ذکر دلیل رد سفارش الزامی است.' });
    return;
  }
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }
  if (!['pending_review', 'approved', 'awaiting_payment'].includes(String(order.status))) {
    res.status(400).json({ error: 'این سفارش در وضعیت فعلی قابل رد نیست.' });
    return;
  }

  const now = new Date().toISOString();
  const history = JSON.parse(String(order.status_history || '[]')) as OrderStatusHistoryEntry[];
  history.push({
    status: 'rejected',
    labelFa: ORDER_STATUS_LABELS.rejected,
    timestamp: now,
    note: `دلیل رد سفارش: ${reason}`,
    actor: 'مدیر دلوشا',
  });

  db.prepare(
    "UPDATE orders SET status = 'rejected', rejection_reason = ?, status_history = ?, updated_at = ? WHERE id = ?"
  ).run(reason, JSON.stringify(history), now, req.params.id);

  createNotification(
    String(order.user_id),
    `سفارش ${String(order.order_code)} تایید نشد`,
    `دلیل عدم تایید: ${reason}`,
    'order_rejected',
    String(order.id)
  );
  logAdminAction(req.authUser!.sub, 'reject_order', 'order', String(order.id), {
    orderCode: String(order.order_code),
    reason,
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json(hydrateOrders([updated])[0]);
});

apiRouter.patch('/admin/orders/:id/status', requireAdmin, (req: AuthenticatedRequest, res) => {
  const nextStatus = req.body?.status as OrderStatus;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  const allowedFlow: OrderStatus[] = ['preparing', 'ready_for_delivery', 'delivered'];
  if (!allowedFlow.includes(nextStatus)) {
    res.status(400).json({ error: 'وضعیت انتخاب‌شده معتبر نیست.' });
    return;
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }

  const currentStatus = String(order.status) as OrderStatus;
  if (!['paid', 'preparing', 'ready_for_delivery'].includes(currentStatus)) {
    res.status(400).json({ error: 'فقط سفارش‌های پرداخت‌شده وارد مراحل آماده‌سازی و تحویل می‌شوند.' });
    return;
  }

  const now = new Date().toISOString();
  const history = JSON.parse(String(order.status_history || '[]')) as OrderStatusHistoryEntry[];
  history.push({
    status: nextStatus,
    labelFa: ORDER_STATUS_LABELS[nextStatus],
    timestamp: now,
    note: note || `وضعیت سفارش به «${ORDER_STATUS_LABELS[nextStatus]}» تغییر یافت.`,
    actor: 'مدیر دلوشا',
  });

  db.prepare('UPDATE orders SET status = ?, status_history = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    JSON.stringify(history),
    now,
    req.params.id
  );

  createNotification(
    String(order.user_id),
    `به‌روزرسانی سفارش ${String(order.order_code)}`,
    `وضعیت سفارش شما هم‌اکنون «${ORDER_STATUS_LABELS[nextStatus]}» است.`,
    'order_status',
    String(order.id)
  );
  logAdminAction(req.authUser!.sub, 'update_order_status', 'order', String(order.id), {
    from: currentStatus,
    to: nextStatus,
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json(hydrateOrders([updated])[0]);
});

// Admin Product CRUD
apiRouter.post('/admin/products', requireAdmin, (req: AuthenticatedRequest, res) => {
  const {
    categoryId,
    nameFa,
    descriptionFa,
    basePriceToman,
    discountPriceToman,
    ingredientsFa,
    allergensFa,
    prepTimeHours,
    dailyCapacity,
    stockCount,
    isAvailable,
    isFeatured,
    isBestseller,
    isNew,
    isSpecialOffer,
    images,
    options,
  } = req.body ?? {};

  if (typeof categoryId !== 'string' || !categoryId || typeof nameFa !== 'string' || nameFa.trim().length < 2) {
    res.status(400).json({ error: 'دسته‌بندی و نام محصول الزامی است.' });
    return;
  }
  const price = Number(basePriceToman);
  if (!Number.isFinite(price) || price <= 0) {
    res.status(400).json({ error: 'قیمت محصول معتبر نیست.' });
    return;
  }

  const id = `prod-${crypto.randomBytes(5).toString('hex')}`;
  const slug = `${id}-${Date.now()}`;

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO products (
        id, category_id, name_fa, slug, description_fa, base_price_toman, discount_price_toman,
        ingredients_fa, allergens_fa, prep_time_hours, daily_capacity, stock_count,
        is_available, is_featured, is_bestseller, is_new, is_special_offer
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      categoryId,
      nameFa.trim(),
      slug,
      typeof descriptionFa === 'string' ? descriptionFa.trim() : '',
      Math.round(price),
      discountPriceToman ? Math.round(Number(discountPriceToman)) : null,
      typeof ingredientsFa === 'string' ? ingredientsFa.trim() : '',
      typeof allergensFa === 'string' ? allergensFa.trim() : '',
      Number(prepTimeHours) || 24,
      Number(dailyCapacity) || 5,
      Number(stockCount) ?? 5,
      isAvailable !== false ? 1 : 0,
      isFeatured ? 1 : 0,
      isBestseller ? 1 : 0,
      isNew !== false ? 1 : 0,
      isSpecialOffer ? 1 : 0
    );

    const imgList = Array.isArray(images) && images.length > 0 ? images : ['/src/assets/images/hero_delosha_cake_1797191432479.jpg'];
    imgList.forEach((url: unknown, idx: number) => {
      if (typeof url === 'string' && url.trim()) {
        db.prepare('INSERT INTO product_images (id, product_id, image_url, sort_order) VALUES (?, ?, ?, ?)').run(
          crypto.randomUUID(),
          id,
          url.trim(),
          idx
        );
      }
    });

    if (Array.isArray(options)) {
      for (const opt of options) {
        if (opt && typeof opt.labelFa === 'string' && opt.labelFa.trim()) {
          const oType = opt.optionType === 'flavor' || opt.optionType === 'size' ? opt.optionType : 'weight';
          db.prepare(
            'INSERT INTO product_options (id, product_id, option_type, label_fa, price_delta_toman, is_available) VALUES (?, ?, ?, ?, ?, 1)'
          ).run(crypto.randomUUID(), id, oType, opt.labelFa.trim(), Math.round(Number(opt.priceDeltaToman) || 0));
        }
      }
    }

    logAdminAction(req.authUser!.sub, 'create_product', 'product', id, { nameFa: nameFa.trim() });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const created = db
    .prepare('SELECT p.*, c.name_fa AS category_name_fa FROM products p JOIN categories c ON p.category_id = c.id WHERE p.id = ?')
    .get(id) as Record<string, unknown>;
  res.status(201).json(hydrateProducts([created])[0]);
});

apiRouter.put('/admin/products/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'محصول یافت نشد.' });
    return;
  }

  const {
    categoryId,
    nameFa,
    descriptionFa,
    basePriceToman,
    discountPriceToman,
    ingredientsFa,
    allergensFa,
    prepTimeHours,
    dailyCapacity,
    stockCount,
    isAvailable,
    isFeatured,
    isBestseller,
    isNew,
    isSpecialOffer,
    images,
    options,
  } = req.body ?? {};

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE products SET
        category_id = COALESCE(?, category_id),
        name_fa = COALESCE(?, name_fa),
        description_fa = COALESCE(?, description_fa),
        base_price_toman = COALESCE(?, base_price_toman),
        discount_price_toman = ?,
        ingredients_fa = COALESCE(?, ingredients_fa),
        allergens_fa = COALESCE(?, allergens_fa),
        prep_time_hours = COALESCE(?, prep_time_hours),
        daily_capacity = COALESCE(?, daily_capacity),
        stock_count = COALESCE(?, stock_count),
        is_available = ?,
        is_featured = ?,
        is_bestseller = ?,
        is_new = ?,
        is_special_offer = ?,
        updated_at = datetime('now')
      WHERE id = ?`
    ).run(
      typeof categoryId === 'string' && categoryId ? categoryId : null,
      typeof nameFa === 'string' && nameFa.trim() ? nameFa.trim() : null,
      typeof descriptionFa === 'string' ? descriptionFa.trim() : null,
      basePriceToman ? Math.round(Number(basePriceToman)) : null,
      discountPriceToman !== null && discountPriceToman !== undefined && discountPriceToman !== ''
        ? Math.round(Number(discountPriceToman))
        : null,
      typeof ingredientsFa === 'string' ? ingredientsFa.trim() : null,
      typeof allergensFa === 'string' ? allergensFa.trim() : null,
      prepTimeHours ? Number(prepTimeHours) : null,
      dailyCapacity !== undefined ? Number(dailyCapacity) : null,
      stockCount !== undefined ? Number(stockCount) : null,
      isAvailable ? 1 : 0,
      isFeatured ? 1 : 0,
      isBestseller ? 1 : 0,
      isNew ? 1 : 0,
      isSpecialOffer ? 1 : 0,
      req.params.id
    );

    if (Array.isArray(images) && images.length > 0) {
      db.prepare('DELETE FROM product_images WHERE product_id = ?').run(req.params.id);
      images.forEach((url: unknown, idx: number) => {
        if (typeof url === 'string' && url.trim()) {
          db.prepare('INSERT INTO product_images (id, product_id, image_url, sort_order) VALUES (?, ?, ?, ?)').run(
            crypto.randomUUID(),
            req.params.id,
            url.trim(),
            idx
          );
        }
      });
    }

    if (Array.isArray(options)) {
      db.prepare('DELETE FROM product_options WHERE product_id = ?').run(req.params.id);
      for (const opt of options) {
        if (opt && typeof opt.labelFa === 'string' && opt.labelFa.trim()) {
          const oType = opt.optionType === 'flavor' || opt.optionType === 'size' ? opt.optionType : 'weight';
          db.prepare(
            'INSERT INTO product_options (id, product_id, option_type, label_fa, price_delta_toman, is_available) VALUES (?, ?, ?, ?, ?, 1)'
          ).run(
            crypto.randomUUID(),
            req.params.id,
            oType,
            opt.labelFa.trim(),
            Math.round(Number(opt.priceDeltaToman) || 0)
          );
        }
      }
    }

    logAdminAction(req.authUser!.sub, 'update_product', 'product', req.params.id, { nameFa });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = db
    .prepare('SELECT p.*, c.name_fa AS category_name_fa FROM products p JOIN categories c ON p.category_id = c.id WHERE p.id = ?')
    .get(req.params.id) as Record<string, unknown>;
  res.json(hydrateProducts([updated])[0]);
});

apiRouter.delete('/admin/products/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  db.prepare("UPDATE products SET is_available = 0, stock_count = 0, updated_at = datetime('now') WHERE id = ?").run(
    req.params.id
  );
  logAdminAction(req.authUser!.sub, 'deactivate_product', 'product', req.params.id, {});
  res.json({ ok: true });
});

// Admin Category CRUD
apiRouter.post('/admin/categories', requireAdmin, (req: AuthenticatedRequest, res) => {
  const { nameFa, sortOrder } = req.body ?? {};
  if (typeof nameFa !== 'string' || !nameFa.trim()) {
    res.status(400).json({ error: 'نام دسته‌بندی الزامی است.' });
    return;
  }
  const id = `cat-${crypto.randomBytes(4).toString('hex')}`;
  const slug = `cat-${Date.now()}`;
  const order = Number(sortOrder) || 9;
  db.prepare('INSERT INTO categories (id, slug, name_fa, sort_order, is_active) VALUES (?, ?, ?, ?, 1)').run(
    id,
    slug,
    nameFa.trim(),
    order
  );
  logAdminAction(req.authUser!.sub, 'create_category', 'category', id, { nameFa: nameFa.trim() });
  res.status(201).json({ id, slug, nameFa: nameFa.trim(), sortOrder: order, isActive: true });
});

apiRouter.put('/admin/categories/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const { nameFa, sortOrder, isActive } = req.body ?? {};
  db.prepare('UPDATE categories SET name_fa = COALESCE(?, name_fa), sort_order = COALESCE(?, sort_order), is_active = ? WHERE id = ?').run(
    typeof nameFa === 'string' && nameFa.trim() ? nameFa.trim() : null,
    sortOrder !== undefined ? Number(sortOrder) : null,
    isActive !== false ? 1 : 0,
    req.params.id
  );
  logAdminAction(req.authUser!.sub, 'update_category', 'category', req.params.id, { nameFa, sortOrder, isActive });
  res.json({ ok: true });
});

// Admin Custom Cake Requests & Quotations
apiRouter.get('/admin/custom-cakes', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, u.full_name AS customer_name, u.mobile AS customer_mobile
       FROM custom_cake_requests c
       JOIN users u ON c.user_id = u.id
       ORDER BY c.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json(
    rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      customerName: String(r.customer_name),
      customerMobile: String(r.customer_mobile),
      referenceImageUrl: String(r.reference_image_url ?? ''),
      approxWeightKg: Number(r.approx_weight_kg),
      flavorFa: String(r.flavor_fa),
      inscriptionText: String(r.inscription_text ?? ''),
      desiredDate: String(r.desired_date),
      instructions: String(r.instructions ?? ''),
      status: String(r.status),
      proposedPriceToman: r.proposed_price_toman !== null ? Number(r.proposed_price_toman) : null,
      adminNote: String(r.admin_note ?? ''),
      linkedOrderId: r.linked_order_id ? String(r.linked_order_id) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }))
  );
});

apiRouter.post('/admin/custom-cakes/:id/quote', requireAdmin, (req: AuthenticatedRequest, res) => {
  const { proposedPriceToman, adminNote } = req.body ?? {};
  const price = Number(proposedPriceToman);
  if (!Number.isFinite(price) || price <= 0) {
    res.status(400).json({ error: 'قیمت پیشنهادی معتبر نیست.' });
    return;
  }

  const ccr = db.prepare('SELECT * FROM custom_cake_requests WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!ccr) {
    res.status(404).json({ error: 'درخواست کیک اختصاصی یافت نشد.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    "UPDATE custom_cake_requests SET status = 'quoted', proposed_price_toman = ?, admin_note = ?, updated_at = ? WHERE id = ?"
  ).run(Math.round(price), typeof adminNote === 'string' ? adminNote.trim() : '', now, req.params.id);

  createNotification(
    String(ccr.user_id),
    'پیش‌فاکتور کیک اختصاصی ارسال شد',
    `قیمت پیشنهادی دلوشا برای کیک سفارشی شما: ${Math.round(price).toLocaleString('fa-IR')} تومان. لطفاً تایید یا رد کنید.`,
    'custom_cake_quote',
    req.params.id
  );
  logAdminAction(req.authUser!.sub, 'quote_custom_cake', 'custom_cake_request', req.params.id, {
    proposedPriceToman: Math.round(price),
  });

  res.json({ ok: true, proposedPriceToman: Math.round(price), status: 'quoted' });
});

apiRouter.get('/admin/logs', requireAdmin, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM admin_activity_logs ORDER BY created_at DESC LIMIT 50')
    .all() as Array<Record<string, unknown>>;
  res.json(
    rows.map((l) => ({
      id: String(l.id),
      adminUserId: String(l.admin_user_id),
      action: String(l.action),
      targetType: String(l.target_type),
      targetId: l.target_id ? String(l.target_id) : null,
      details: String(l.details),
      createdAt: String(l.created_at),
    }))
  );
});
