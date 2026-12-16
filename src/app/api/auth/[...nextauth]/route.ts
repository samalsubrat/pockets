import type { NextRequest } from "next/server";
import { handlers } from "@/server/auth";
import { clientIp, rateLimit } from "@/server/rate-limit";

const WINDOW = 15 * 60;

function limited(req: NextRequest, asJson: boolean) {
  const url = new URL("/login?error=RateLimited", req.nextUrl.origin).toString();
  return asJson ? Response.json({ url }, { status: 429 }) : Response.redirect(url, 303);
}

// OTP brute-force protection: cap code requests and code attempts per email and per IP.
export async function POST(req: NextRequest) {
  if (req.nextUrl.pathname.endsWith("/signin/email")) {
    const form = await req.clone().formData();
    const email = String(form.get("email") ?? "").toLowerCase().trim();
    const ip = clientIp(req);
    const ok =
      (await rateLimit(`otp-send:${email}`, 5, WINDOW)) && (await rateLimit(`otp-send-ip:${ip}`, 20, WINDOW));
    if (!ok) return limited(req, true);
  }
  return handlers.POST(req);
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.pathname.endsWith("/callback/email")) {
    const email = (req.nextUrl.searchParams.get("email") ?? "").toLowerCase().trim();
    const ip = clientIp(req);
    const ok =
      (await rateLimit(`otp-verify:${email}`, 6, WINDOW)) && (await rateLimit(`otp-verify-ip:${ip}`, 30, WINDOW));
    if (!ok) return limited(req, false);
  }
  return handlers.GET(req);
}
