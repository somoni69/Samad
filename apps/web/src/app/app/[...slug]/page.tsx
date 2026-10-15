import { MODULES } from "@wedom/shared";
import { PageHeader } from "@wedom/ui";

export default async function ModuleFallback({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const href = `/app/${slug.join("/")}`;
  const moduleDef = MODULES.find((item) => item.href === href);
  return (
    <PageHeader
      title={moduleDef?.title ?? "Раздел"}
      description="Экран этого модуля ещё собирается. Обновите страницу через минуту."
    />
  );
}

// Every MODULES href has a dedicated page, so nothing real is pre-rendered here.
// "output: export" rejects a dynamic page with zero prerendered routes, hence the placeholder.
export function generateStaticParams() {
  return [{ slug: ["soon"] }];
}
