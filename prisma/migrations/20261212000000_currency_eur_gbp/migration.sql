-- Bring the "Currency" enum to what schema.prisma declares: EUR, GBP.
--
-- The code moved to EUR/GBP in March 2026 without a migration; production
-- was changed by hand, so a database built from migrations still had
-- EUR, AUD, CAD, NZD, NOK and no GBP. The block below rebuilds the enum only
-- when it differs, so on production (already EUR, GBP) it does nothing.
-- Currencies that no longer exist are mapped to EUR, as in
-- 20250129000000_currency_eur_base.
DO $$
BEGIN
  IF (
    SELECT array_agg(e.enumlabel::text ORDER BY e.enumlabel)
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'Currency'
  ) IS DISTINCT FROM ARRAY['EUR', 'GBP'] THEN
    CREATE TYPE "Currency_new" AS ENUM ('EUR', 'GBP');

    ALTER TABLE "User" ALTER COLUMN "currency" DROP DEFAULT;
    ALTER TABLE "User" ALTER COLUMN "currency" TYPE "Currency_new"
      USING (CASE WHEN "currency"::text IN ('EUR', 'GBP') THEN "currency"::text ELSE 'EUR' END)::"Currency_new";

    ALTER TABLE "Invoice" ALTER COLUMN "currency" TYPE "Currency_new"
      USING (CASE WHEN "currency"::text IN ('EUR', 'GBP') THEN "currency"::text ELSE 'EUR' END)::"Currency_new";

    ALTER TABLE "LedgerEntry" ALTER COLUMN "currency" TYPE "Currency_new"
      USING (CASE
        WHEN "currency" IS NULL THEN NULL
        WHEN "currency"::text IN ('EUR', 'GBP') THEN "currency"::text
        ELSE 'EUR'
      END)::"Currency_new";

    ALTER TABLE "Payment" ALTER COLUMN "currency" TYPE "Currency_new"
      USING (CASE WHEN "currency"::text IN ('EUR', 'GBP') THEN "currency"::text ELSE 'EUR' END)::"Currency_new";

    DROP TYPE "Currency";
    ALTER TYPE "Currency_new" RENAME TO "Currency";
  END IF;
END $$;

-- schema.prisma: currency Currency @default(GBP)
ALTER TABLE "User" ALTER COLUMN "currency" SET DEFAULT 'GBP';
