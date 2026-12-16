import "server-only";
import { randomInt } from "node:crypto";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth from "next-auth";
import type { EmailConfig } from "next-auth/providers/email";
import Google from "next-auth/providers/google";
import nodemailer from "nodemailer";
import type { Provider } from "next-auth/providers";
import { prisma } from "./db";
import { seedUserDefaults } from "./seed-user";

const OTP_TTL_SECONDS = 10 * 60;

const SMTP_USER = process.env.SMTP_USER;
// Google shows App Passwords as "abcd efgh ijkl mnop"; the spaces are only for readability.
const SMTP_PASS = process.env.SMTP_PASS?.replace(/\s+/g, "");
const EMAIL_FROM = process.env.EMAIL_FROM || (SMTP_USER ? `Pocket <${SMTP_USER}>` : "Pocket <no-reply@localhost>");

let transporter: ReturnType<typeof nodemailer.createTransport> | undefined;

/** Gmail SMTP (smtp.gmail.com:465, implicit TLS). Override host/port for any other SMTP server. */
function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transporter;
}

async function sendOtpEmail(to: string, code: string) {
  if (!SMTP_USER || !SMTP_PASS) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_USER / SMTP_PASS are not configured");
    // Development convenience: print the code instead of emailing it.
    console.info(`\n[pocket] Sign-in code for ${to}: ${code}\n`);
    return;
  }
  const html = `
  <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:420px;margin:auto;padding:32px 24px;color:#0f172a">
    <div style="font-size:20px;font-weight:700;color:#059669">Pocket</div>
    <p style="font-size:15px;line-height:1.5">Use this code to sign in. It expires in 10 minutes.</p>
    <div style="font-size:34px;font-weight:700;letter-spacing:10px;background:#ecfdf5;border-radius:16px;padding:18px 0;text-align:center">${code}</div>
    <p style="font-size:13px;color:#64748b;line-height:1.5">If you didn't try to sign in, you can safely ignore this email.</p>
  </div>`;
  await getTransporter().sendMail({
    from: EMAIL_FROM,
    to,
    subject: `${code} is your Pocket sign-in code`,
    html,
    text: `Your Pocket sign-in code is ${code}. It expires in 10 minutes.`,
  });
}

/** Email one-time-code provider: Auth.js "email" flow with a 6-digit token instead of a magic link. */
const EmailOtp: EmailConfig = {
  id: "email",
  type: "email",
  name: "Email",
  from: EMAIL_FROM,
  maxAge: OTP_TTL_SECONDS,
  options: {},
  async generateVerificationToken() {
    return String(randomInt(0, 1_000_000)).padStart(6, "0");
  },
  async sendVerificationRequest({ identifier, token }) {
    await sendOtpEmail(identifier, token);
  },
};

const providers: Provider[] = [EmailOtp];
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google({ allowDangerousEmailAccountLinking: true }));
}

export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

export const { handlers, auth, signIn, signOut } = NextAuth({
  // The adapter is typed against @prisma/client; our generated client is structurally identical.
  adapter: PrismaAdapter(prisma as never),
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 90 },
  trustHost: true,
  pages: { signIn: "/login", error: "/login", verifyRequest: "/login" },
  providers,
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      if (token.sub && session.user) session.user.id = token.sub;
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (user.id) await seedUserDefaults(user.id);
    },
  },
});
