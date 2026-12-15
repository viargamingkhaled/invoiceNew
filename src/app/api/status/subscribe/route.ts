import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { Resend } from 'resend';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email('Please enter a valid email address'),
  // Honeypot: hidden from people, filled in by naive bots
  website: z.string().optional(),
});

// Spam limits. Each new subscription sends an email to the address entered,
// so without them the endpoint could be used to mail-bomb third parties and
// burn the sending domain's reputation.
const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_PER_IP_PER_WINDOW = 5;
const MAX_GLOBAL_PER_WINDOW = 100;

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

function clientIpHash(req: Request): string | null {
  // x-real-ip is set by the host (Vercel or our nginx). The first x-forwarded-for entry
  // can come from the client behind nginx, so using it would let anyone dodge the limit.
  const ip = req.headers.get('x-real-ip')?.trim() || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (!ip) return null;
  const salt = process.env.NEXTAUTH_SECRET || 'status-subscribe';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex');
}

/** Reject cross-site posts: browsers always send Origin on POST from a page. */
function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser clients; still limited below
  try {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

const ok = () => NextResponse.json({ success: true });

export async function POST(req: Request) {
  let createdId: string | null = null;
  try {
    if (!isSameOrigin(req)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsed = subscribeSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid email' },
        { status: 400 },
      );
    }

    const { email, website } = parsed.data;
    // Pretend it worked so the bot learns nothing
    if (website) return ok();

    const since = new Date(Date.now() - WINDOW_MS);
    const ipHash = clientIpHash(req);

    const [ipCount, globalCount] = await Promise.all([
      ipHash ? prisma.statusSubscriber.count({ where: { ipHash, createdAt: { gte: since } } }) : Promise.resolve(0),
      prisma.statusSubscriber.count({ where: { createdAt: { gte: since } } }),
    ]);
    if (ipCount >= MAX_PER_IP_PER_WINDOW || globalCount >= MAX_GLOBAL_PER_WINDOW) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    // One confirmation per address, ever: repeats succeed silently, so the
    // endpoint can't be used to send the same person email over and over
    // (and doesn't reveal who is subscribed).
    try {
      const created = await prisma.statusSubscriber.create({ data: { email, ipHash }, select: { id: true } });
      createdId = created.id;
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') return ok();
      throw err;
    }

    const appName = process.env.NEXT_PUBLIC_APP_NAME || 'Ventira';
    const fromAddress = process.env.EMAIL_FROM || 'info@ventira.co.uk';
    const fromHeader = `${appName} <${fromAddress}>`;
    const resend = getResendClient();

    // Resend returns { error } instead of throwing
    const { error: sendError } = await resend.emails.send({
      from: fromHeader,
      to: email,
      subject: `You're subscribed to ${appName} status updates`,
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
                        <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">You're subscribed</h1>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 40px 30px;">
                        <p style="margin: 0 0 20px 0; font-size: 16px; color: #1f2937; line-height: 1.6;">
                          Thanks for subscribing to ${appName} status updates.
                        </p>
                        <p style="margin: 0 0 20px 0; font-size: 16px; color: #1f2937; line-height: 1.6;">
                          We'll email you when we report a new incident, post an update on an ongoing incident, or schedule maintenance.
                        </p>
                        <p style="margin: 30px 0 0 0; font-size: 14px; color: #6b7280; line-height: 1.6;">
                          You can unsubscribe at any time by replying to this email.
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

    if (sendError) throw new Error(`Resend: ${sendError.message}`);

    // Best-effort notification to the team; its failure doesn't undo the subscription
    const { error: notifyError } = await resend.emails.send({
      from: fromHeader,
      to: fromAddress,
      subject: 'New status page subscriber',
      html: `
        <p>A new user subscribed to status updates:</p>
        <p><strong>${escapeHtml(email)}</strong></p>
        <p>Subscribed at ${new Date().toISOString()}</p>
      `,
    });

    if (notifyError) console.error('[STATUS_SUBSCRIBE_NOTIFY_ERROR]', notifyError);

    return ok();
  } catch (error) {
    console.error('[STATUS_SUBSCRIBE_ERROR]', error);
    // Sending failed after we stored the address: remove it so a retry works
    if (createdId) {
      await prisma.statusSubscriber.delete({ where: { id: createdId } }).catch(() => {});
    }
    return NextResponse.json({ error: 'Failed to subscribe. Please try again later.' }, { status: 500 });
  }
}
