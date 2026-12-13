-- DELOSHA Patisserie | دلوشا — هنر شیرین لحظه‌ها
-- Production PostgreSQL Initial Schema & Indexes
-- Compatible with both Android Kotlin/Compose client & future Web Admin Panel

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  mobile VARCHAR(20) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  city VARCHAR(80) NOT NULL DEFAULT 'زنجان',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(80) NOT NULL,
  city VARCHAR(80) NOT NULL DEFAULT 'زنجان',
  address_line TEXT NOT NULL,
  postal_code VARCHAR(20),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(80) NOT NULL UNIQUE,
  name_fa VARCHAR(100) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name_fa VARCHAR(160) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  description_fa TEXT NOT NULL,
  base_price_toman BIGINT NOT NULL CHECK (base_price_toman >= 0),
  discount_price_toman BIGINT CHECK (discount_price_toman IS NULL OR discount_price_toman >= 0),
  ingredients_fa TEXT NOT NULL DEFAULT '',
  allergens_fa TEXT NOT NULL DEFAULT '',
  prep_time_hours INTEGER NOT NULL DEFAULT 24 CHECK (prep_time_hours >= 1),
  daily_capacity INTEGER NOT NULL DEFAULT 5 CHECK (daily_capacity >= 0),
  stock_count INTEGER NOT NULL DEFAULT 5 CHECK (stock_count >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  is_special_offer BOOLEAN NOT NULL DEFAULT FALSE,
  sales_count INTEGER NOT NULL DEFAULT 0,
  rating NUMERIC(2,1) NOT NULL DEFAULT 5.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS product_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  option_type VARCHAR(30) NOT NULL CHECK (option_type IN ('weight', 'flavor', 'size')),
  label_fa VARCHAR(100) NOT NULL,
  price_delta_toman BIGINT NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS custom_cake_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference_image_url TEXT,
  approx_weight_kg NUMERIC(4,2) NOT NULL CHECK (approx_weight_kg > 0),
  flavor_fa VARCHAR(120) NOT NULL,
  inscription_text VARCHAR(200) NOT NULL DEFAULT '',
  desired_date VARCHAR(30) NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  status VARCHAR(30) NOT NULL DEFAULT 'pending_quote' CHECK (status IN ('pending_quote', 'quoted', 'accepted', 'rejected_by_customer', 'rejected_by_admin')),
  proposed_price_toman BIGINT CHECK (proposed_price_toman IS NULL OR proposed_price_toman > 0),
  admin_note TEXT NOT NULL DEFAULT '',
  linked_order_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code VARCHAR(32) NOT NULL UNIQUE,
  idempotency_key VARCHAR(80) UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  custom_cake_request_id UUID REFERENCES custom_cake_requests(id) ON DELETE SET NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_mobile VARCHAR(20) NOT NULL,
  fulfillment_type VARCHAR(20) NOT NULL CHECK (fulfillment_type IN ('delivery', 'pickup')),
  delivery_address TEXT NOT NULL DEFAULT '',
  requested_date VARCHAR(30) NOT NULL,
  requested_time_range VARCHAR(60) NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  subtotal_toman BIGINT NOT NULL CHECK (subtotal_toman >= 0),
  delivery_fee_toman BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_toman >= 0),
  total_toman BIGINT NOT NULL CHECK (total_toman >= 0),
  status VARCHAR(32) NOT NULL DEFAULT 'pending_review' CHECK (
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
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name_fa VARCHAR(160) NOT NULL,
  unit_price_toman BIGINT NOT NULL CHECK (unit_price_toman >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  selected_weight_fa VARCHAR(80) NOT NULL DEFAULT '',
  selected_flavor_fa VARCHAR(80) NOT NULL DEFAULT '',
  line_total_toman BIGINT NOT NULL CHECK (line_total_toman >= 0)
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_toman BIGINT NOT NULL CHECK (amount_toman > 0),
  gateway_name VARCHAR(40) NOT NULL DEFAULT 'zarinpal_sandbox',
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed', 'cancelled')),
  ref_id VARCHAR(80),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  authority VARCHAR(100) NOT NULL UNIQUE,
  amount_toman BIGINT NOT NULL CHECK (amount_toman > 0),
  gateway_mode VARCHAR(20) NOT NULL DEFAULT 'demo',
  status VARCHAR(24) NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'verified', 'failed', 'cancelled')),
  gateway_ref_id VARCHAR(80),
  raw_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_fa VARCHAR(140) NOT NULL,
  body_fa TEXT NOT NULL,
  type VARCHAR(40) NOT NULL DEFAULT 'order',
  related_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(60) NOT NULL,
  target_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_available ON products(is_available);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_payment_tx_authority ON payment_transactions(authority);
