import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SystemHome } from "@/components/system-home";
import { getPlatformDomain } from "@/server/storefront/host";
import { getPrismaClient } from "@/server/db/client";
import { needsSystemSetup } from "@/server/system/settings";

const STORE_PAGE_SIZE = 12;

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

function requestedPage(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function storefrontUrl(host: string, protocol: "http" | "https") {
  const port =
    process.env.NODE_ENV === "production" ? "" : `:${process.env.PORT || "3000"}`;
  return `${protocol}://${host}${port}/`;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  if (await needsSystemSetup()) {
    redirect("/setup");
  }
  const [{ page: queryPage }, requestHeaders] = await Promise.all([
    searchParams,
    headers(),
  ]);
  const database = getPrismaClient();
  const [totalStores, publishedStores] = await Promise.all([
    database.shop.count(),
    database.shop.count({
      where: {
        reviewStatus: "APPROVED",
        serviceStatus: "ACTIVE",
        storefront: {
          is: {
            publishedAt: { not: null },
            publishedVersion: { not: null },
          },
        },
      },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalStores / STORE_PAGE_SIZE));
  const page = Math.min(requestedPage(queryPage), totalPages);
  const stores = await database.shop.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * STORE_PAGE_SIZE,
    take: STORE_PAGE_SIZE,
    select: {
      name: true,
      slug: true,
      businessType: true,
      description: true,
      reviewStatus: true,
      serviceStatus: true,
      createdAt: true,
      _count: { select: { products: true } },
      storefront: { select: { publishedAt: true, publishedVersion: true } },
      domains: {
        where: { type: "CUSTOM", state: "ACTIVE" },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        take: 1,
        select: { hostname: true },
      },
    },
  });
  const forwardedProtocol = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol =
    forwardedProtocol === "https" || forwardedProtocol === "http"
      ? forwardedProtocol
      : process.env.NODE_ENV === "production"
        ? "https"
        : "http";

  return (
    <SystemHome
      currentPage={page}
      stores={stores.map((store) => {
        const subdomain = `${store.slug}.${getPlatformDomain()}`;
        const customDomain = store.domains[0]?.hostname ?? null;
        const url = storefrontUrl(customDomain ?? subdomain, protocol);
        return {
          name: store.name,
          slug: store.slug,
          businessType: store.businessType,
          description: store.description ?? "",
          hostname: subdomain,
          customDomain,
          productCount: store._count.products,
          createdAt: store.createdAt.toISOString(),
          isPublished:
            store.reviewStatus === "APPROVED" &&
            store.serviceStatus === "ACTIVE" &&
            Boolean(
              store.storefront?.publishedAt &&
                store.storefront.publishedVersion !== null,
            ),
          url,
        };
      })}
      totalPages={totalPages}
      totalStores={totalStores}
      publishedStores={publishedStores}
    />
  );
}
