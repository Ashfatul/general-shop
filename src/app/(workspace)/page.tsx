import { headers } from "next/headers";
import { SystemHome } from "@/components/system-home";
import { getPlatformDomain } from "@/server/storefront/host";
import { getPrismaClient } from "@/server/db/client";

const STORE_PAGE_SIZE = 12;

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

function requestedPage(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function storefrontUrl(slug: string, protocol: "http" | "https") {
  const port =
    process.env.NODE_ENV === "production" ? "" : `:${process.env.PORT || "3000"}`;
  return `${protocol}://${slug}.${getPlatformDomain()}${port}/`;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ page: queryPage }, requestHeaders] = await Promise.all([
    searchParams,
    headers(),
  ]);
  const database = getPrismaClient();
  const totalStores = await database.shop.count();
  const totalPages = Math.max(1, Math.ceil(totalStores / STORE_PAGE_SIZE));
  const page = Math.min(requestedPage(queryPage), totalPages);
  const stores = await database.shop.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * STORE_PAGE_SIZE,
    take: STORE_PAGE_SIZE,
    select: {
      name: true,
      slug: true,
      reviewStatus: true,
      serviceStatus: true,
      storefront: { select: { publishedAt: true, publishedVersion: true } },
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
      stores={stores.map((store) => ({
        name: store.name,
        slug: store.slug,
        hostname: `${store.slug}.${getPlatformDomain()}`,
        isPublished:
          store.reviewStatus === "APPROVED" &&
          store.serviceStatus === "ACTIVE" &&
          Boolean(
            store.storefront?.publishedAt &&
              store.storefront.publishedVersion !== null,
          ),
        url: storefrontUrl(store.slug, protocol),
      }))}
      totalPages={totalPages}
      totalStores={totalStores}
    />
  );
}
