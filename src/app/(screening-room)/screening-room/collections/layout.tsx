import { Newsreader } from "next/font/google";
import s from "./collections.module.css";

const editorial = Newsreader({
  subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"],
  variable: "--collection-serif",
});

export default function CollectionLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${editorial.variable} ${s.frame}`}>{children}</div>;
}
