import Link from "next/link";
import { MODULES, NAV_GROUPS } from "@wedom/shared";
import { CARD_SHADOW, Icon, type IconName } from "@/features/marketing/frame";
import { Reveal } from "@/features/marketing/motion";

const GROUP_ICON: Record<string, IconName> = {
  general: "layers",
  sales: "users",
  warehouse: "box",
  construction: "building",
  finance: "wallet",
  directories: "table",
  system: "shield",
};

/**
 * Индекс модулей: строка на группу, внутри — ссылки на живой раздел демо.
 * Строки появляются ступенькой сверху вниз (Reveal с index).
 */
export function ModuleExplorer() {
  return (
    <div className="rounded-md border border-line bg-surface" style={{ boxShadow: CARD_SHADOW }}>
      {NAV_GROUPS.map((group, index) => {
        const items = MODULES.filter((item) => item.group === group.id);
        if (!items.length) return null;
        return (
          <Reveal key={group.id} index={Math.min(index, 6)}>
            <div
              className={`grid gap-x-5 gap-y-2 px-4 py-3 transition-colors duration-[120ms] ease-out hover:bg-canvas md:grid-cols-[224px_minmax(0,1fr)] md:px-5 ${
                index ? "border-t border-line" : ""
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-tint-line bg-tint text-navy">
                  <Icon name={GROUP_ICON[group.id]} size={15} />
                </span>
                <span className="min-w-0 text-[11px] font-medium uppercase tracking-[0.07em] text-muted">{group.title}</span>
                <span className="num ml-auto text-[11px] text-muted md:ml-1">{items.length}</span>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {items.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="inline-flex h-11 items-center rounded-sm border border-line bg-canvas px-2.5 text-[13px] text-secondary transition-colors duration-[120ms] ease-out hover:border-navy hover:bg-tint hover:text-navy-hover md:h-7"
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}
