import "server-only";
import { sendNotification } from "web-push";
import { prisma } from "./db";

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { subject: process.env.VAPID_SUBJECT ?? "mailto:support@example.com", publicKey, privateKey };
}

export function pushConfigured() {
  return vapid() !== null;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/** Sends to every device the user subscribed; prunes dead subscriptions. Returns number delivered. */
export async function sendPush(userId: string, payload: PushPayload) {
  const vapidDetails = vapid();
  if (!vapidDetails) return 0;
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let delivered = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 12, urgency: "normal", vapidDetails },
        );
        delivered++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else console.warn("push failed", code);
      }
    }),
  );
  return delivered;
}

/** Sends at most once per (kind, period). */
export async function sendOnce(userId: string, kind: string, period: string, payload: PushPayload) {
  try {
    await prisma.alertLog.create({ data: { userId, kind, period } });
  } catch {
    return 0; // already sent
  }
  return sendPush(userId, payload);
}
