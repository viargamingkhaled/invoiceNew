import { prisma } from "@/lib/prisma";
import { isAllowedSignupCountry } from "@/lib/signup-countries";
import bcrypt from "bcrypt";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";

let resendClient: Resend | null = null;

function getResendClient() {
  if (resendClient) return resendClient;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }
  resendClient = new Resend(apiKey);
  return resendClient;
}

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80, "Name is too long"),
  surname: z.string().trim().min(1, "Surname is required").max(80, "Surname is too long"),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters long"),
  phoneNumber: z
    .string()
    .trim()
    .min(7, "Phone number is required")
    .max(30, "Phone number is too long")
    .regex(/^[0-9+()\-\s.]+$/, "Phone number contains invalid characters"),
  dateOfBirth: z.string().refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime());
  }, "Date of birth is required"),
  addressLine1: z.string().trim().min(1, "Street address is required").max(150, "Street address is too long"),
  city: z.string().trim().min(1, "City is required").max(80, "City is too long"),
  country: z
    .string()
    .trim()
    .refine((value) => isAllowedSignupCountry(value), "Please select an allowed country"),
  postalCode: z.string().trim().min(1, "Post code is required").max(20, "Post code is too long"),
  acceptedPolicies: z.literal(true, {
    errorMap: () => ({ message: "You must agree to the Terms & Conditions and Privacy Policy" }),
  }),
});

export async function POST(req: Request) {
  try {
    const parsed = registerSchema.safeParse(await req.json());

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { message: firstIssue?.message || "Invalid registration data" },
        { status: 400 },
      );
    }

    const {
      name,
      surname,
      email,
      password,
      phoneNumber,
      dateOfBirth,
      addressLine1,
      city,
      country,
      postalCode,
    } = parsed.data;

    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return NextResponse.json(
        { message: "User with this email already exists" },
        { status: 409 },
      );
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const consentTimestamp = new Date();

    const newUser = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        password: hashedPassword,
        name: `${name} ${surname}`.trim(),
        firstName: name,
        lastName: surname,
        phone: phoneNumber,
        dateOfBirth: new Date(`${dateOfBirth}T00:00:00.000Z`),
        addressLine1,
        addressCity: city,
        addressCountry: country,
        addressPostalCode: postalCode,
        termsAcceptedAt: consentTimestamp,
        privacyAcceptedAt: consentTimestamp,
      },
      select: {
        id: true,
        email: true,
        name: true,
        firstName: true,
        lastName: true,
      },
    });

    try {
      const resend = getResendClient();
      const appName = process.env.NEXT_PUBLIC_APP_NAME || "Ventira";
      const baseUrl =
        process.env.NEXTAUTH_URL ||
        process.env.VERCEL_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "http://localhost:3000";
      const origin = baseUrl.startsWith("http") ? baseUrl : `https://${baseUrl}`;
      const generatorUrl = `${origin}/generator`;
      const fromAddress = process.env.EMAIL_FROM || "info@ventira.co.uk";
      const greetingName = newUser.firstName || newUser.name || "there";

      await resend.emails.send({
        from: `${appName} <${fromAddress}>`,
        to: newUser.email!,
        subject: "Welcome to Ventira",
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
                        <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">Welcome to ${appName}</h1>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 40px 30px;">
                        <p style="margin: 0 0 20px 0; font-size: 16px; color: #1f2937; line-height: 1.6;">
                          Hi <strong>${greetingName}</strong>,
                        </p>
                        <p style="margin: 0 0 20px 0; font-size: 16px; color: #1f2937; line-height: 1.6;">
                          Your account is ready. You can sign in and start creating invoices right away.
                        </p>
                        <table cellpadding="0" cellspacing="0" style="margin: 30px 0;">
                          <tr>
                            <td style="border-radius: 6px; background-color: #0F766E;">
                              <a href="${generatorUrl}" style="display: inline-block; padding: 14px 28px; color: #ffffff; font-size: 16px; font-weight: 600; text-decoration: none; border-radius: 6px;">Get started</a>
                            </td>
                          </tr>
                        </table>
                        <p style="margin: 30px 0 0 0; font-size: 14px; color: #6b7280; line-height: 1.6;">
                          If the button above doesn't work, paste this link into your browser:<br>
                          <a href="${generatorUrl}" style="color: #0F766E; text-decoration: none;">${generatorUrl}</a>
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
    } catch (emailError) {
      console.error("[REGISTER_WELCOME_EMAIL_ERROR]", emailError);
    }

    return NextResponse.json(newUser);
  } catch (error) {
    console.error("[REGISTER_ERROR]", error);
    const isDev = process.env.NODE_ENV !== "production";
    const detail = isDev && error instanceof Error ? error.message : undefined;
    return NextResponse.json(
      { message: "Internal Server Error", ...(detail ? { detail } : {}) },
      { status: 500 },
    );
  }
}
