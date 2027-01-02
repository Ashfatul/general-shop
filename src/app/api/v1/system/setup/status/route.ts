import { needsSystemSetup } from "@/server/system/settings";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const [setupRequired, setting] = await Promise.all([
    needsSystemSetup(),
    getPrismaClient().systemSetting.findUnique({ where: { id: 1 } }),
  ]);
  return Response.json(
    {
      setupRequired,
      systemName: setting?.systemName ?? "General Shop",
      description: setting?.description ?? "",
      currency: setting?.currency ?? "BDT",
      defaultTaxRateBps: setting?.defaultTaxRateBps ?? 0,
      timezone: setting?.timezone ?? "Asia/Dhaka",
      defaultLocale: setting?.defaultLocale ?? "en",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
