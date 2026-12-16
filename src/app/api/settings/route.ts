import { settingsPatchSchema } from "@/lib/validators";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { settingsOut } from "@/server/serialize";

export const PATCH = route(async ({ req, userId }) => {
  const body = await parseBody(req, settingsPatchSchema);
  if (body.timezone) {
    try {
      new Intl.DateTimeFormat("en", { timeZone: body.timezone });
    } catch {
      throw new HttpError(400, "Unknown timezone");
    }
  }
  const user = await prisma.user.update({ where: { id: userId }, data: body });
  return settingsOut(user);
});
