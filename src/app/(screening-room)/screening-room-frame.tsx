import nav from "../../../public/awards-intelligence/screening-room-nav.json";
import { ScreeningRoomNavigation } from "./screening-room-navigation";

export function ScreeningRoomBreadcrumb({ parent, current }: {
  parent: { href: string; label: string }; current: string;
}) {
  return <nav className="sr-breadcrumb" aria-label="Breadcrumb">
    <ol><li><a href={parent.href}>{parent.label}</a></li>
      <li aria-current="page"><span aria-hidden="true">/</span> {current}</li></ol>
  </nav>;
}

export function ScreeningRoomFrame({ navigation, children, active = "awards" }: {
  navigation: React.ReactNode; children: React.ReactNode; active?: "awards" | "discover";
}) {
  return <div className="sr-editorial-frame">
    <ScreeningRoomNavigation />
    <header className="sr-product-header sr-editorial-header">
      <a className="sr-brand" href="/screening-room/" aria-label={nav.wordmark.label}>
        {nav.wordmark.lines.map(line => <span key={line}>{line}</span>)}
      </a>
      <nav aria-label="Screening Room">
        {nav.items.map(item => <a key={item.key} href={item.href}
          aria-current={item.key === active ? "page" : undefined}>{item.label}</a>)}
      </nav>
      {navigation && <div className="sr-editorial-secondary">{navigation}</div>}
      <a className="sr-portfolio" href={nav.portfolio.href} aria-label="Back to Amy Wilson’s portfolio">{nav.portfolio.label}</a>
    </header>
    <main className="sr-editorial-main">{children}</main>
    <footer className="site-footer"><nav aria-label="Footer navigation"><a href="/screening-room/credits.html">Credits</a></nav></footer>
  </div>;
}
