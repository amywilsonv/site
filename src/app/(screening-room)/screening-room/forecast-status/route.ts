import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { loadForecast, publishedWatchlist } from "../../forecast-data";
import { officialNomineesModeEnabled } from "../../official-nominees";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const official = officialNomineesModeEnabled();
  const data = official ? null : await loadForecast("canonical");
  const headers = new Headers({ "Cache-Control": "no-store" });
  const deploymentHost = process.env.VERCEL_URL;
  if (data && deploymentHost && request.nextUrl.hostname === deploymentHost) {
    const bytes = await readFile(join(process.cwd(), "data/screening-room/approved-forecast.json")).catch(() => null);
    if (bytes && JSON.parse(bytes.toString("utf8")).approvedRecord === data.recordId) {
      headers.set("X-Screening-Room-Artifact-SHA256", createHash("sha256").update(bytes).digest("hex"));
      headers.set("X-Screening-Room-Forecast-Record", data.recordId);
    }
  }
  if (request.nextUrl.searchParams.has("watchlist")) {
    return Response.json({ watchlist: publishedWatchlist(data) }, { headers });
  }
  return Response.json({ enabled: official || Boolean(data) }, { headers });
}
