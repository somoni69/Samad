import Link from "next/link";
import { MODULES, NAV_GROUPS } from "@wedom/shared";
import { Icon, type IconName } from "@/features/marketing/frame";

const GROUP_ICON: Record<string, IconName> = {
  general: "layers",
  sales: "users",
  warehouse: "box",
  construction: "building",
  finance: "wallet",
  directories: "table",
  system: "shield",
};

/** Индекс модулей: строка на группу на волосяных линиях, внутри — ссылки на живой раздел демо. */
export function ModuleExplorer() {
  return (
    <div className="border-t border-strong">
      {NAV_GROUPS.map((group) => {
        const items = MODULES.filter((item) => item.group === group.id);
        if (!items.length) return null;
        return (
          <div key={group.id} className="grid gap-x-8 gap-y-2 border-b border-line py-4 md:grid-cols-[15rem_minmax(0,1fr)] md:py-5">
            <div className="flex items-center gap-2.5">
              <span className="text-accent">
                <Icon name={GROUP_ICON[group.id]} size={18} />
              </span>
              <span className="min-w-0 text-[15px] font-semibold text-ink">{group.title}</span>
              <span className="num ml-auto text-[12px] text-muted md:ml-1">{items.length}</span>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-0.5">
              {items.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center whitespace-nowrap text-[15px] text-secondary underline decoration-[var(--c-rule-2)] decoration-1 underline-offset-[0.3em] transition-colors duration-[180ms] hover:text-ink hover:decoration-[var(--c-accent)] md:min-h-8"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
