import { Nav } from "@/components/nav";

export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  return <>
    <div className="w-full px-5 sm:px-8"><Nav /></div>
    <main className="flex-1 w-full">
      <div className="mx-auto w-full max-w-[994px] px-5 sm:px-8">{children}</div>
    </main>
  </>;
}
