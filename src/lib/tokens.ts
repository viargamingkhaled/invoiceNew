import type { Prisma } from '@prisma/client';

/** Tokens charged when an invoice becomes Ready (created as Ready, or Draft → Ready). */
export const INVOICE_TOKEN_COST = 10;

/**
 * Atomically deduct tokens inside a transaction.
 * The conditional update locks the user row, so concurrent requests cannot
 * both pass a stale balance check and overdraw the account.
 * Returns the new balance, or null when the balance is too low (nothing is written).
 */
export async function deductTokens(
  tx: Prisma.TransactionClient,
  userId: string,
  cost: number,
): Promise<number | null> {
  const res = await tx.user.updateMany({
    where: { id: userId, tokenBalance: { gte: cost } },
    data: { tokenBalance: { decrement: cost } },
  });
  if (res.count === 0) return null;
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { tokenBalance: true } });
  return user.tokenBalance;
}

/** Atomically add tokens inside a transaction and return the new balance. */
export async function creditTokens(
  tx: Prisma.TransactionClient,
  userId: string,
  amount: number,
): Promise<number> {
  const user = await tx.user.update({
    where: { id: userId },
    data: { tokenBalance: { increment: amount } },
    select: { tokenBalance: true },
  });
  return user.tokenBalance;
}
