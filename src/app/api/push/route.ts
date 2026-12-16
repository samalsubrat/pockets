import { pushSubscribeSchema } from "@/lib/validators";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { pushConfigured, sendPush } from "@/server/push";
import { z } from "zod";

/** Save this device's push subscription. */
export const POST = route(async ({ req, userId }) => {
  const sub = await parseBody(req, pushSubscribeSchema);
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent: req.headers.get("user-agent")?.slice(0, 200) },
    update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
  });
  return { ok: true };
});

/** Remove this device's subscription. */
export const DELETE = route(async ({ req, userId }) => {
  const { endpoint } = await parseBody(req, z.object({ endpoint: z.string().max(1000) }));
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  return { ok: true };
});

/** Send a test notification to all of the user's devices. */
export const PUT = route(async ({ userId }) => {
  if (!pushConfigured()) throw new HttpError(503, "Push isn't configured on this server");
  const n = await sendPush(userId, {
    title: "Pocket notifications are on 🎉",
    body: "You'll get budget alerts and a gentle daily reminder here.",
    url: "/",
    tag: "test",
  });
  if (n === 0) throw new HttpError(404, "No subscribed devices");
  return { delivered: n };
});
