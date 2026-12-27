"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "./Lang";

export function Nav({ me, admin }: { me: number; admin: boolean }) {
  const t = useT();
  const path = usePathname();
  const items = [
    ["/", t.nav.board], [`/member/${me}`, t.nav.report], ["/year", t.nav.year], ["/profile", t.nav.settings],
    ...(admin ? [["/admin", t.nav.admin]] : []),
  ] as [string, string][];
  const here = (href: string) => path === href || (href.startsWith("/member/") && (path === "/report" || path.startsWith("/member/")));
  return (
    <nav className="nav" aria-label={t.nav.label}>
      {items.map(([href, label]) => <Link key={href} href={href} aria-current={here(href) ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}
