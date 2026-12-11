-- AlterEnum
-- IF NOT EXISTS: on a fresh database 20250129000000_currency_eur_base sorts
-- (and runs) before this migration and already creates AUD, so a plain
-- ADD VALUE failed with "enum label AUD already exists".
ALTER TYPE "Currency" ADD VALUE IF NOT EXISTS 'AUD';
