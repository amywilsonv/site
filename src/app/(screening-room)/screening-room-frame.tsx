import nav from "../../../public/awards-intelligence/screening-room-nav.json";

export function ScreeningRoomFrame({ navigation, children }: {
  navigation: React.ReactNode; children: React.ReactNode;
}) {
  return <div className="sr-editorial-frame">
    <header className="sr-product-header sr-editorial-header">
      <a className="sr-brand" href="/screening-room/">{nav.brand}</a>
      <nav aria-label="Screening Room">
        {nav.items.map(item => <a key={item.key} href={item.href}
          aria-current={item.key === "awards" ? "page" : undefined}>{item.label}</a>)}
      </nav>
      <div className="sr-editorial-secondary">{navigation}</div>
      <a className="sr-portfolio" href={nav.portfolio.href} aria-label="Back to Amy Wilson’s portfolio">{nav.portfolio.label}</a>
    </header>
    <main className="sr-editorial-main">{children}</main>
  </div>;
}
