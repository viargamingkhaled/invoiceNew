import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { Prisma, InvoiceStatus } from '@prisma/client';
import { isValidCurrency } from '@/lib/currency';
import { deductTokens, INVOICE_TOKEN_COST } from '@/lib/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const normalizeInvoice = (inv: any) => ({
  ...inv,
  subtotal: Number(inv.subtotal),
  tax: Number(inv.tax),
  total: Number(inv.total),
  items: inv.items?.map((it: any) => ({ ...it, rate: Number(it.rate) })),
});

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const resolvedParams = await params;
    const id = resolvedParams.id as string;
    const userId = session.user.id;

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId },
      include: {
        items: true,
        user: { select: { email: true, company: true } },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    return NextResponse.json({ invoice: normalizeInvoice(invoice) });
  } catch (error) {
    console.error('Error fetching invoice:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

const SETTABLE_STATUSES: InvoiceStatus[] = ['Ready', 'Error', 'Sent', 'Paid', 'Overdue'];

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type ItemInput = { description?: unknown; quantity?: unknown; rate?: unknown; tax?: unknown };

/**
 * Build the update from an explicit allow-list. The request body is never
 * passed to Prisma as-is, so clients cannot change userId, number, ids, etc.
 */
function parsePatch(body: Record<string, unknown>) {
  const data: Prisma.InvoiceUpdateInput = {};

  if ('client' in body) {
    if (typeof body.client !== 'string') throw new HttpError(400, 'Invalid client');
    data.client = body.client.trim() || 'New Client';
  }
  if ('clientMeta' in body) {
    const meta = body.clientMeta;
    if (meta !== null && (typeof meta !== 'object' || Array.isArray(meta))) throw new HttpError(400, 'Invalid clientMeta');
    data.clientMeta = (meta ?? undefined) as Prisma.InputJsonValue | undefined;
  }
  if ('due' in body) {
    if (body.due === null || body.due === '') {
      data.due = null;
    } else {
      const due = new Date(String(body.due));
      if (Number.isNaN(due.getTime())) throw new HttpError(400, 'Invalid due date');
      data.due = due;
    }
  }
  if ('currency' in body) {
    if (typeof body.currency !== 'string' || !isValidCurrency(body.currency)) throw new HttpError(400, 'Invalid currency');
    data.currency = body.currency;
  }
  for (const key of ['subtotal', 'tax', 'total'] as const) {
    if (key in body) {
      const n = Number(body[key]);
      if (!Number.isFinite(n)) throw new HttpError(400, `Invalid ${key}`);
      data[key] = n.toFixed(2);
    }
  }

  let status: InvoiceStatus | undefined;
  if ('status' in body) {
    if (!SETTABLE_STATUSES.includes(body.status as InvoiceStatus)) throw new HttpError(400, 'Invalid status');
    status = body.status as InvoiceStatus;
  }

  let items: Prisma.InvoiceItemCreateManyInput[] | undefined;
  if ('items' in body) {
    if (!Array.isArray(body.items)) throw new HttpError(400, 'Invalid items');
    items = (body.items as ItemInput[]).map((it) => ({
      invoiceId: '', // filled in below
      description: String(it?.description ?? ''),
      quantity: Math.round(Number(it?.quantity) || 0),
      rate: (Number(it?.rate) || 0).toFixed(2),
      tax: Math.round(Number(it?.tax) || 0),
    }));
  }

  return { data, status, items };
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const userId = session.user.id;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { data, status, items } = parsePatch(body as Record<string, unknown>);

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.invoice.findFirst({ where: { id, userId }, select: { status: true, number: true } });
      if (!current) throw new HttpError(404, 'Invoice not found');

      let tokenBalance: number | undefined;

      if (current.status === 'Draft' && status && status !== 'Ready') {
        // Otherwise a free draft could be marked Sent/Paid and exported without paying
        throw new HttpError(400, 'Finalize the draft before changing its status');
      }

      if (status === 'Ready' && current.status === 'Draft') {
        // Draft → Ready costs tokens. Flip the status conditionally so two
        // concurrent requests cannot both charge for the same invoice.
        const flipped = await tx.invoice.updateMany({ where: { id, userId, status: 'Draft' }, data: { status: 'Ready' } });
        if (flipped.count === 1) {
          const newBalance = await deductTokens(tx, userId, INVOICE_TOKEN_COST);
          if (newBalance === null) throw new HttpError(400, 'Not enough tokens');
          await tx.ledgerEntry.create({
            data: {
              userId,
              type: 'Invoice',
              delta: -INVOICE_TOKEN_COST,
              balanceAfter: newBalance,
              invoiceNumber: current.number,
            },
          });
          tokenBalance = newBalance;
        }
      } else if (status) {
        data.status = status;
      }

      if (Object.keys(data).length > 0) {
        await tx.invoice.update({ where: { id }, data });
      }

      if (items) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
        if (items.length > 0) {
          await tx.invoiceItem.createMany({ data: items.map((it) => ({ ...it, invoiceId: id })) });
        }
      }

      const invoice = await tx.invoice.findFirstOrThrow({
        where: { id, userId },
        include: { items: true, user: { select: { email: true, company: true } } },
      });
      return { invoice, tokenBalance };
    });

    return NextResponse.json({
      invoice: normalizeInvoice(result.invoice),
      ...(result.tokenBalance !== undefined ? { tokenBalance: result.tokenBalance } : {}),
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error updating invoice:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
