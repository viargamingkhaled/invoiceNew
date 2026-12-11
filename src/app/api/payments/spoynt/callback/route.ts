import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { prisma } from '@/lib/prisma';
import { verifyCallbackSignature, isPaymentSuccessful, isPaymentFailed, isPaymentPending } from '@/lib/spoynt';
import { convertToGBP, TOKENS_PER_GBP } from '@/lib/currency';
import { creditTokens } from '@/lib/tokens';
import type { Currency } from '@/lib/currency';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TxClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

let resendClient: Resend | null = null;

function getResendClient() {
  if (resendClient) return resendClient;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured');
  }
  resendClient = new Resend(apiKey);
  return resendClient;
}

interface SpoyntCallback {
  data?: {
    id?: string;
    attributes?: {
      test_mode?: boolean;
      reference_id?: string;
      status?: string;
      resolution?: string;
      amount?: number;
      currency?: string;
    };
  };
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/payments/spoynt/callback
 * Handle Spoynt payment callbacks (webhooks)
 * 
 * Spoynt sends callbacks when payment status changes
 * Signature verification ensures requests are authentic
 */
export async function POST(req: Request) {
  // NOTE: If this callback is not being received, verify NEXT_PUBLIC_APP_URL
  // in Vercel is set to https://www.ventira.co.uk (with www).
  // See docs/CRITICAL_FIX_NEEDED.md — the create-payment route falls back
  // to the non-www host, which 307-redirects POSTs and can drop the body.
  console.log('═══════════════════════════════════════════════════════');
  console.log('🟣 [CALLBACK] Spoynt webhook received');
  console.log('Time:', new Date().toISOString());
  console.log('───────────────────────────────────────────────────────');
  
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-signature') || '';
    
    console.log('📦 Body length:', rawBody.length, 'bytes');
    console.log('🔐 Signature present:', signature ? 'Yes' : 'No');

    // Parse callback data
    let callbackData!: SpoyntCallback;
    try {
      callbackData = JSON.parse(rawBody) as SpoyntCallback;
      console.log('✅ JSON parsed successfully');
    } catch {
      console.error('❌ Invalid callback JSON');
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const attributes = callbackData.data?.attributes;
    if (!attributes) {
      console.error('❌ Invalid callback structure - no attributes');
      return NextResponse.json({ error: 'Invalid callback structure' }, { status: 400 });
    }

    const isTestMode = attributes.test_mode === true;

    console.log('📋 Callback data:', {
      spoyntPaymentId: callbackData.data?.id,
      referenceId: attributes.reference_id,
      status: attributes.status,
      resolution: attributes.resolution,
      amount: attributes.amount,
      currency: attributes.currency,
      testMode: isTestMode
    });

    // Verify signature in production
    if (process.env.NODE_ENV === 'production' || process.env.VERIFY_SPOYNT_SIGNATURE === 'true') {
      console.log('🔐 Verifying signature...');
      if (!verifyCallbackSignature(rawBody, signature, isTestMode)) {
        console.error('❌ Invalid callback signature');
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
      }
      console.log('✅ Signature verified');
    }

    const spoyntPaymentId = callbackData.data?.id;
    const referenceId = attributes.reference_id;
    const status = attributes.status ?? '';
    const resolution = attributes.resolution;
    const amount = Number(attributes.amount ?? 0);
    const currency = attributes.currency ?? 'GBP';

    console.log(`🟣 [CALLBACK] Processing: ${spoyntPaymentId} - Status: ${status}, Resolution: ${resolution}`);

    // Production never creates test-mode payments, so a test-mode callback
    // there must not move real balances.
    if (isTestMode && process.env.NODE_ENV === 'production') {
      console.warn('⚠️ [CALLBACK] Ignoring test-mode callback in production');
      return NextResponse.json({ received: true, message: 'Test mode ignored' });
    }

    // Only match on identifiers that are actually present: an undefined
    // field becomes an empty filter in Prisma and would match any payment.
    const lookup = [
      ...(spoyntPaymentId ? [{ spoyntPaymentId }] : []),
      ...(referenceId ? [{ referenceId }] : []),
    ];
    if (lookup.length === 0) {
      console.error('❌ Callback has neither payment id nor reference id');
      return NextResponse.json({ error: 'Missing payment identifiers' }, { status: 400 });
    }

    // Find payment in database
    const payment = await prisma.payment.findFirst({ where: { OR: lookup } });

    if (!payment) {
      console.error(`Payment not found: ${spoyntPaymentId} / ${referenceId}`);
      // Return 200 to prevent retries for unknown payments
      return NextResponse.json({ received: true, message: 'Payment not found' });
    }

    // Skip if already processed
    if (payment.status === 'completed' || payment.status === 'failed') {
      console.log(`Payment ${payment.id} already processed with status: ${payment.status}`);
      return NextResponse.json({ received: true, message: 'Already processed' });
    }

    // Process based on payment status
    if (isPaymentSuccessful(status)) {
      // Credit exactly what we charged for; refuse callbacks that disagree with our record
      const expectedAmount = Number(payment.amount);
      if (currency !== payment.currency || Math.abs(amount - expectedAmount) > 0.01) {
        console.error(`❌ [CALLBACK] Amount mismatch for ${payment.id}: got ${amount} ${currency}, expected ${expectedAmount} ${payment.currency}`);
        await prisma.payment.update({
          where: { id: payment.id },
          data: { errorMessage: `Amount mismatch: got ${amount} ${currency}` },
        });
        return NextResponse.json({ received: true, message: 'Amount mismatch' });
      }

      // Payment successful - add tokens to user balance
      const txResult = await prisma.$transaction(async (tx: TxClient) => {
        // Claim the payment atomically: if two callbacks race, only one
        // flips the status and credits tokens.
        const claimed = await tx.payment.updateMany({
          where: { id: payment.id, status: { notIn: ['completed', 'failed'] } },
          data: {
            status: 'completed',
            spoyntPaymentId,
            completedAt: new Date(),
          },
        });
        if (claimed.count === 0) return null;

        // Calculate tokens
        const paymentCurrency: Currency = payment.currency;
        const amountGBP = convertToGBP(expectedAmount, paymentCurrency);
        const tokensToAdd = Math.round(amountGBP * TOKENS_PER_GBP);
        const newBalance = await creditTokens(tx, payment.userId, tokensToAdd);

        // Create ledger entry
        await tx.ledgerEntry.create({
          data: {
            userId: payment.userId,
            type: 'Top-up',
            delta: tokensToAdd,
            balanceAfter: newBalance,
            currency: paymentCurrency,
            amount: expectedAmount,
            receiptUrl: `https://ventira.co.uk/payment/receipt/${payment.id}`,
          },
        });

        console.log(`Added ${tokensToAdd} tokens to user ${payment.userId}. New balance: ${newBalance}`);
        return { tokensToAdd, newBalance, paymentCurrency };
      });

      if (!txResult) {
        console.log(`Payment ${payment.id} was completed by a concurrent callback`);
        return NextResponse.json({ received: true, message: 'Already processed' });
      }

      // Send payment confirmation email. Failure here must NOT change the
      // 200 response — Spoynt would retry the callback and we'd double-credit.
      try {
        const user = await prisma.user.findUnique({
          where: { id: payment.userId },
          select: { email: true, firstName: true },
        });

        if (user?.email) {
          const resend = getResendClient();
          const appName = process.env.NEXT_PUBLIC_APP_NAME || 'Ventira';
          const fromAddress = process.env.EMAIL_FROM || 'info@ventira.co.uk';
          const greetingName = user.firstName || 'there';
          const amountFormatted = `${txResult.paymentCurrency} ${Number(amount).toFixed(2)}`;
          const receiptUrl = `https://ventira.co.uk/payment/receipt/${payment.id}`;

          await resend.emails.send({
            from: `${appName} <${fromAddress}>`,
            to: user.email,
            subject: 'Payment confirmed — tokens added to your account',
            html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
          </head>
          <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f6f9fc;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f6f9fc; padding: 40px 20px;">
              <tr>
                <td align="center">
                  <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                    <tr>
                      <td style="background: linear-gradient(135deg, #0F766E 0%, #14B8A6 100%); padding: 40px 30px; text-align: center;">
                        <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">Payment confirmed</h1>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 40px 30px;">
                        <p style="margin: 0 0 20px 0; font-size: 16px; color: #1f2937; line-height: 1.6;">
                          Hi <strong>${greetingName}</strong>,
                        </p>
                        <p style="margin: 0 0 20px 0; font-size: 16px; color: #1f2937; line-height: 1.6;">
                          Thanks — your top-up went through and tokens have been added to your account.
                        </p>

                        <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
                          <tr>
                            <td style="padding: 15px 20px; background-color: #f9fafb; border-bottom: 1px solid #e5e7eb;">
                              <strong style="color: #374151; font-size: 14px;">Amount paid:</strong>
                            </td>
                            <td style="padding: 15px 20px; background-color: #f9fafb; border-bottom: 1px solid #e5e7eb; text-align: right;">
                              <span style="color: #0F766E; font-size: 18px; font-weight: 600;">${amountFormatted}</span>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding: 15px 20px; border-bottom: 1px solid #e5e7eb;">
                              <strong style="color: #374151; font-size: 14px;">Tokens added:</strong>
                            </td>
                            <td style="padding: 15px 20px; border-bottom: 1px solid #e5e7eb; text-align: right;">
                              <span style="color: #1f2937; font-size: 14px;">+${txResult.tokensToAdd}</span>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding: 15px 20px;">
                              <strong style="color: #374151; font-size: 14px;">New balance:</strong>
                            </td>
                            <td style="padding: 15px 20px; text-align: right;">
                              <span style="color: #1f2937; font-size: 14px; font-weight: 600;">${txResult.newBalance} tokens</span>
                            </td>
                          </tr>
                        </table>

                        <table cellpadding="0" cellspacing="0" style="margin: 30px 0;">
                          <tr>
                            <td style="border-radius: 6px; background-color: #0F766E;">
                              <a href="${receiptUrl}" style="display: inline-block; padding: 14px 28px; color: #ffffff; font-size: 16px; font-weight: 600; text-decoration: none; border-radius: 6px;">View receipt</a>
                            </td>
                          </tr>
                        </table>

                        <p style="margin: 30px 0 0 0; font-size: 14px; color: #6b7280; line-height: 1.6;">
                          If the button above doesn't work, paste this link into your browser:<br>
                          <a href="${receiptUrl}" style="color: #0F766E; text-decoration: none;">${receiptUrl}</a>
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td style="background-color: #f9fafb; padding: 30px; border-top: 1px solid #e5e7eb; text-align: center;">
                        <p style="margin: 0 0 10px 0; font-size: 14px; color: #6b7280;">
                          Need help? Contact us at <a href="mailto:${fromAddress}" style="color: #0F766E; text-decoration: none;">${fromAddress}</a>
                        </p>
                        <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                          © ${new Date().getFullYear()} ${appName}. All rights reserved.
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </body>
        </html>
      `,
          });
        }
      } catch (emailError) {
        console.error('[CALLBACK_RECEIPT_EMAIL_ERROR]', emailError);
      }

    } else if (isPaymentFailed(status)) {
      // Payment failed
      // Guarded so a late "failed" can never overwrite a completed payment
      await prisma.payment.updateMany({
        where: { id: payment.id, status: { notIn: ['completed', 'failed'] } },
        data: {
          status: 'failed',
          errorMessage: resolution || 'Payment failed',
          spoyntPaymentId,
        },
      });
      console.log(`Payment ${payment.id} failed: ${resolution}`);

    } else if (isPaymentPending(status)) {
      // Payment pending - update status
      await prisma.payment.updateMany({
        where: { id: payment.id, status: { notIn: ['completed', 'failed'] } },
        data: {
          status: 'processing',
          spoyntPaymentId,
        },
      });
      console.log(`Payment ${payment.id} pending: ${status}`);
    }

    // Return 200 to acknowledge receipt
    return NextResponse.json({ received: true });

  } catch (error) {
    console.error('Callback processing error:', error);
    // Return 500 to trigger retry
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// GET endpoint for verification/testing
export async function GET() {
  return NextResponse.json({ status: 'ok', endpoint: 'Spoynt callback handler' });
}
