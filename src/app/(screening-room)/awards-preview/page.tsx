import { notFound } from "next/navigation";
import { Preview } from "./preview";
import { loadForecast, viewData, type ForecastQuery } from "../forecast-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Awards Intelligence preview", robots: { index: false, follow: false } };

export default async function AwardsPreview({ searchParams }: {
  searchParams: Promise<ForecastQuery>;
}) {
  const data = await loadForecast("private");
  if (!data) notFound();
  const query = await searchParams;
  return <Preview data={viewData(data, query)} query={query} />;
}
