import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { $Enums } from '@prisma/client';
import { isValidCurrency, type Currency } from '@/lib/currency';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
    const subtotal = toDec(body.subtotal ?? 0);
    const tax = toDec(body.tax ?? 0);
    const total = toDec(body.total ?? (Number(body.subtotal ?? 0) + Number(body.tax ?? 0)));
    const items = Array.isArray(body.items) ? body.items as Array<{ description: string; quantity: number; rate: number; tax: number }> : [];
    const clientMeta = body.clientMeta && typeof body.clientMeta === 'object' ? body.clientMeta : undefined;
    const dueIso = typeof body.due === 'string' && body.due ? new Date(body.due) : null;

    // Create draft invoice without charging tokens; retry on unique-number race (P2002)
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const last = await prisma.invoice.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
        const baseNum = (last?.number && parseInt(last.number.split('-').pop() || '0', 10) + 1) || 245;
        const nextNum = baseNum + attempt;
        const number = `INV-${new Date().getFullYear()}-${String(nextNum).padStart(6, '0')}`;

        const invoice = await prisma.invoice.create({
          data: {
            userId,
            number,
            date: new Date(),
            due: dueIso || undefined,
            client,
            subtotal,
            tax,
            total,
            currency: currency as $Enums.Currency,
            status: 'Draft',
            clientMeta: clientMeta,
            items: items.length ? { create: items.map(it => ({ description: it.description, quantity: Math.round(it.quantity||0), rate: toDec(it.rate||0), tax: Math.round(it.tax||0) })) } : undefined,
          },
          include: { items: true },
        });

        return NextResponse.json({ invoice });
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'P2002' && attempt < 2) continue;
        throw err;
      }
    }
    throw new Error('Failed to generate unique invoice number after retries');
  } catch (err) {
    console.error('[DRAFTS_API] Error:', err);
    return NextResponse.json({ error: 'Failed to save draft. Please try again.' }, { status: 500 });
  }
}
