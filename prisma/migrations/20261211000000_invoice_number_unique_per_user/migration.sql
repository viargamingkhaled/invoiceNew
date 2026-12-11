-- Invoice numbers are generated per user (INV-YYYY-000245, 000246, ...),
-- so a global unique index made every new user's first invoice collide
-- with another user's existing number. Scope uniqueness to the user.

-- DropIndex
DROP INDEX IF EXISTS "Invoice_number_key";

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_userId_number_key" ON "Invoice"("userId", "number");
