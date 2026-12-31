import { notFound } from "next/navigation";
import { ModulePlaceholder } from "@/components/module-placeholder";
import { isSectionId, sectionIds } from "@/lib/sections";

type SectionPageProps = {
  params: Promise<{ section: string }>;
};

export function generateStaticParams() {
  return sectionIds.map((section) => ({ section }));
}

export default async function SectionPage({ params }: SectionPageProps) {
  const { section } = await params;

  if (!isSectionId(section)) {
    notFound();
  }

  return <ModulePlaceholder section={section} />;
}
