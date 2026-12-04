-- CreateTable
CREATE TABLE "nguoi_dung" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "dai_ly" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER NOT NULL,
    "company_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "credit_limit" INTEGER NOT NULL DEFAULT 0,
    "current_debt" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "dai_ly_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "nguoi_dung" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "dai_ly_credit_debt_chk" CHECK ("credit_limit" >= 0 AND "current_debt" >= 0)
);

-- CreateTable
CREATE TABLE "san_pham" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "base_price" INTEGER NOT NULL,
    "stock_real" INTEGER NOT NULL DEFAULT 0,
    "stock_reserved" INTEGER NOT NULL DEFAULT 0,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "san_pham_stock_chk" CHECK ("base_price" >= 0 AND "stock_real" >= 0 AND "stock_reserved" >= 0 AND "stock_real" >= "stock_reserved")
);

-- CreateTable
CREATE TABLE "don_hang" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_code" TEXT NOT NULL,
    "dealer_id" INTEGER NOT NULL,
    "payment_method" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "subtotal_amount" INTEGER NOT NULL,
    "discount_percent" REAL NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL,
    "paid_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "don_hang_dealer_id_fkey" FOREIGN KEY ("dealer_id") REFERENCES "dai_ly" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "chi_tiet_don_hang" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "base_price" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "line_total" INTEGER NOT NULL,
    CONSTRAINT "chi_tiet_don_hang_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "don_hang" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "chi_tiet_don_hang_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "san_pham" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "chi_tiet_qty_chk" CHECK ("quantity" > 0)
);

-- CreateTable
CREATE TABLE "lich_su_duyet" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "actor_id" INTEGER,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lich_su_duyet_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "don_hang" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "lich_su_duyet_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "nguoi_dung" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "phieu_xuat_kho" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "slip_code" TEXT NOT NULL,
    "created_by" INTEGER NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "shipped_by" INTEGER,
    "shipped_at" DATETIME,
    CONSTRAINT "phieu_xuat_kho_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "don_hang" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "phieu_xuat_kho_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "nguoi_dung" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "phieu_xuat_kho_shipped_by_fkey" FOREIGN KEY ("shipped_by") REFERENCES "nguoi_dung" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "moc_gia_bac" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "min_qty" INTEGER NOT NULL,
    "max_qty" INTEGER,
    "discount_percent" REAL NOT NULL,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "moc_gia_bac_chk" CHECK ("min_qty" >= 1 AND ("max_qty" IS NULL OR "max_qty" >= "min_qty") AND "discount_percent" >= 0 AND "discount_percent" <= 100)
);

-- CreateTable
CREATE TABLE "cau_hinh_he_thong" (
    "setting_key" TEXT NOT NULL PRIMARY KEY,
    "setting_value" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "updated_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "nguoi_dung_username_key" ON "nguoi_dung"("username");

-- CreateIndex
CREATE UNIQUE INDEX "nguoi_dung_email_key" ON "nguoi_dung"("email");

-- CreateIndex
CREATE UNIQUE INDEX "dai_ly_user_id_key" ON "dai_ly"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "san_pham_sku_key" ON "san_pham"("sku");

-- CreateIndex
CREATE INDEX "san_pham_is_hidden_category_idx" ON "san_pham"("is_hidden", "category");

-- CreateIndex
CREATE UNIQUE INDEX "don_hang_order_code_key" ON "don_hang"("order_code");

-- CreateIndex
CREATE INDEX "don_hang_status_created_at_idx" ON "don_hang"("status", "created_at");

-- CreateIndex
CREATE INDEX "don_hang_dealer_id_created_at_idx" ON "don_hang"("dealer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "chi_tiet_don_hang_order_id_product_id_key" ON "chi_tiet_don_hang"("order_id", "product_id");

-- CreateIndex
CREATE INDEX "lich_su_duyet_order_id_created_at_idx" ON "lich_su_duyet"("order_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "phieu_xuat_kho_order_id_key" ON "phieu_xuat_kho"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "phieu_xuat_kho_slip_code_key" ON "phieu_xuat_kho"("slip_code");
