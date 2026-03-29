CREATE TABLE "Item" (
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("sku"),
    CONSTRAINT "quantity_check" CHECK ("quantity" >= 0),
    CONSTRAINT "status_allowed_check" CHECK ("status" IN ('available', 'low_stock', 'out_of_stock')),
    CONSTRAINT "status_matches_quantity_check" CHECK (
        ("quantity" = 0 AND "status" = 'out_of_stock')
        OR ("quantity" BETWEEN 1 AND 10 AND "status" = 'low_stock')
        OR ("quantity" > 10 AND "status" = 'available')
    )
);

CREATE INDEX "idx_items_active_status"
    ON "Item" ("status")
    WHERE "status" IN ('available', 'low_stock');
