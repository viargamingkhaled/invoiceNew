import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { $Enums } from '@prisma/client';
import { isValidCurrency, type Currency } from '@/lib/currency';
import { deductTokens, INVOICE_TOKEN_COST } from '@/lib/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const invoices = await prisma.invoice.findMany({ where: { userId }, orderBy: { date: 'desc' } });
  const normalized = invoices.map((inv) => ({ ...inv, subtotal: Number(inv.subtotal), tax: Number(inv.tax), total: Number(inv.total) }));
  return NextResponse.json({ invoices: normalized });
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const userId = session.user.id;

    const body = await req.json().catch(() => ({}));
    const rawCurrency = (body.currency as string) || session.user.currency || 'GBP';
    const currency: Currency = isValidCurrency(rawCurrency) ? rawCurrency : 'GBP';
    const client = (body.client as string) || 'New Client';
    const toDec = (v: string | number | null | undefined): string => typeof v === 'number' ? v.toFixed(2) : (Number(v ?? 0)).toFixed(2);
    const subtotal = toDec(body.subtotal ?? 100);
    const tax = toDec(body.tax ?? 20);
    const total = toDec(body.total ?? (Number(body.subtotal ?? 100) + Number(body.tax ?? 20)));
    const dueIso = typeof body.due === 'string' && body.due ? new Date(body.due) : null;
    const items = Array.isArray(body.items) ? body.items as Array<{ description: string; quantity: number; rate: number; tax: number }> : [];
    const clientMeta = body.clientMeta && typeof body.clientMeta === 'object' ? body.clientMeta : undefined;

    // Charge 10 tokens per created invoice; retry on unique-number race (P2002)
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          // Charge first: the conditional update makes check-and-deduct atomic
          const newBalance = await deductTokens(tx, userId, INVOICE_TOKEN_COST);
          if (newBalance === null) return NextResponse.json({ error: 'Not enough tokens' }, { status: 400 });

          const last = await tx.invoice.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
          const baseNum = (last?.number && parseInt(last.number.split('-').pop() || '0', 10) + 1) || 245;
          const nextNum = baseNum + attempt;
          const number = `INV-${new Date().getFullYear()}-${String(nextNum).padStart(6, '0')}`;

          const invoice = await tx.invoice.create({
            data: {
              userId,
              number,
              date: new Date(),
              due: dueIso || undefined,
              client,
              currency: currency as $Enums.Currency,
              subtotal,
              tax,
              total,
              status: 'Ready',
              clientMeta: clientMeta,
              items: items.length ? { create: items.map(it => ({ description: it.description, quantity: Math.round(it.quantity||0), rate: toDec(it.rate||0), tax: Math.round(it.tax||0) })) } : undefined,
            },
            include: { items: true },
          });

          await tx.ledgerEntry.create({
            data: {
              userId,
              type: 'Invoice',
              delta: -INVOICE_TOKEN_COST,
              balanceAfter: newBalance,
              invoiceNumber: number,
            },
          });

          return NextResponse.json({ invoice: { ...invoice, subtotal: Number(invoice.subtotal), tax: Number(invoice.tax), total: Number(invoice.total) }, tokenBalance: newBalance });
        });
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'P2002' && attempt < 2) continue;
        throw err;
      }
    }
    throw new Error('Failed to generate unique invoice number after retries');
  } catch (err) {
    console.error('[INVOICES_API] Error:', err);
    return NextResponse.json({ error: 'Failed to create invoice. Please try again.' }, { status: 500 });
  }
}
