import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PublicStorefront } from "@/components/public-storefront";
import { getPlatformDomain, getPublishedStorefront } from "@/server/storefront/host";

export const dynamic = "force-dynamic";

export default async function HostStorefrontPage() {
  const host = (await headers()).get("host");
  if (!host) {
    notFound();
  }

  const store = await getPublishedStorefront(host);
  if (!store) {
    notFound();
  }

  const platformDomain = getPlatformDomain();
  const protocol = process.env.NODE_ENV === "production" ? "https" : "http";
  const platformPort =
    process.env.NODE_ENV === "production" ? "" : `:${process.env.PORT || "3000"}`;
  const systemHomeUrl = `${protocol}://${platformDomain}${platformPort}/`;

  return (
    <PublicStorefront
      store={{
        ...store,
      }}
      systemHomeUrl={systemHomeUrl}
    />
  );
}
