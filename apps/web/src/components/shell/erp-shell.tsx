"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  MODULES,
  NAV_GROUPS,
  ROLE_LABEL,
  canSee,
  criticalCount,
  currentRate,
  formatRate,
  licenseOf,
  unreadCount,
  type Role,
} from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { RouteWarmup } from "@/components/shell/route-warmup";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const ROLES = Object.keys(ROLE_LABEL) as Role[];

export function ErpShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const state = useDemo();
  const actions = useDemoActions();
  const base = pathname.startsWith("/demo") ? "/demo" : "/app";
  const hrefs = useMemo(() => MODULES.map((item) => item.href.replace("/app", base)), [base]);
  const rate = currentRate(state);
  const license = licenseOf(state);
  const unread = unreadCount(state);
  const critical = criticalCount(state);
  const [email, setEmail] = useState("director@wedom.demo");
  const [loginError, setLoginError] = useState("");

  if (!state.sessionUserId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <form
          className="w-full max-w-sm border border-line bg-surface p-5"
          style={{ borderRadius: 6 }}
          onSubmit={(event) => {
            event.preventDefault();
            const result = actions.login(email);
            setLoginError(result.ok ? "" : result.reason);
          }}
        >
          <Wordmark size={28} />
          <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">Вход в WeDom</h1>
          <p className="mt-1 text-[13px] leading-5 text-secondary">Демо-стенд. Пароль не нужен: войдите почтой сотрудника, например director@wedom.demo.</p>
          <label className="mt-4 flex flex-col gap-1 text-[12px] text-secondary">
            Почта
            <input value={email} onChange={(event) => setEmail(event.target.value)} className="h-9 border border-line bg-surface px-2 text-[13px] text-ink" style={{ borderRadius: 6 }} autoComplete="username" />
          </label>
          {loginError ? <p className="mt-2 text-[13px] text-[#7F1D1D]">{loginError}</p> : null}
          <button type="submit" className="mt-4 h-9 w-full bg-navy text-[13px] font-medium text-white" style={{ borderRadius: 6 }}>
            Войти
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      <RouteWarmup hrefs={hrefs} />
      <aside className="sticky top-0 flex h-screen w-[248px] shrink-0 flex-col border-r border-line bg-surface">
        <div className="border-b border-line px-3 py-3">
          <Link href="/" aria-label="WeDom">
            <Wordmark size={22} />
          </Link>
          <div className="mt-3 text-[12px] leading-5 text-secondary">
            <div>
              Курс <span className="num text-ink">{rate ? formatRate(rate.buyUsdToTjs) : "—"}</span>
            </div>
            <div>
              Лицензия <span className="num text-ink">{license.annual.toLocaleString("ru-RU")} с.</span>
              <span className="text-muted"> · {license.activeUnits} кв.</span>
            </div>
          </div>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {NAV_GROUPS.map((group) => {
            const items = MODULES.filter((item) => item.group === group.id && canSee(state.role, item.key) && (item.toggleable ? state.modules[item.key] !== false : true));
            if (!items.length) return null;
            return (
              <div key={group.id} className="mb-3">
                <div className="px-2 pb-1 pt-1 text-[12px] text-muted">{group.title}</div>
                {items.map((item) => {
                  const href = item.href.replace("/app", base);
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={item.key}
                      href={href}
                      prefetch={false}
                      onMouseEnter={() => router.prefetch(href)}
                      onFocus={() => router.prefetch(href)}
                      className="mb-0.5 flex h-9 items-center justify-between px-2 text-[13px] transition-colors duration-100"
                      style={{
                        borderRadius: 6,
                        background: active ? "#E7EEFB" : "transparent",
                        color: active ? "#1E4BB5" : "#0B0D12",
                      }}
                    >
                      <span>{item.title}</span>
                      {item.key === "notifications" && unread > 0 ? (
                        <span className="num text-[11px] text-[#7F1D1D]">{critical || unread}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-line p-2">
          <label className="flex flex-col gap-1 px-1 text-[11px] text-secondary">
            Роль демо
            <select
              value={state.role}
              onChange={(event) => actions.setRole(event.target.value as Role)}
              className="h-8 border border-line bg-surface px-2 text-[13px] text-ink"
              style={{ borderRadius: 6 }}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => actions.reset()} className="mt-2 h-8 w-full border border-line text-[13px] text-ink" style={{ borderRadius: 6 }}>
            Сбросить демо
          </button>
          <button type="button" onClick={() => actions.logout()} className="mt-2 h-8 w-full text-[13px] text-secondary" style={{ borderRadius: 6 }}>
            Выйти
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex h-10 items-center border-b border-line bg-surface px-5 text-[13px] text-secondary">
          Учебные данные. ЖК Демо-Парк, Образец и Пример можно сбросить внизу меню.
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
