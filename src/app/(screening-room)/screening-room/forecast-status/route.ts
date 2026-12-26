import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { loadForecast, publishedWatchlist } from "../../forecast-data";
import { loadOfficialNominees, officialNomineesModeEnabled } from "../../official-nominees";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const official = officialNomineesModeEnabled() && Boolean(await loadOfficialNominees());
  const deploymentHost = process.env.VERCEL_URL;
  const attest = Boolean(deploymentHost && request.nextUrl.hostname === deploymentHost);
  const data = !official || attest ? await loadForecast("canonical") : null;
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (data && attest) {
    const bytes = await readFile(join(process.cwd(), "data/screening-room/approved-forecast.json")).catch(() => null);
    if (bytes && JSON.parse(bytes.toString("utf8")).approvedRecord === data.recordId) {
      headers.set("X-Screening-Room-Artifact-SHA256", createHash("sha256").update(bytes).digest("hex"));
      headers.set("X-Screening-Room-Forecast-Record", data.recordId);
    }
  }
  if (request.nextUrl.searchParams.has("watchlist")) {
    return Response.json({ watchlist: publishedWatchlist(official ? null : data) }, { headers });
  }
  return Response.json({ enabled: official || Boolean(data) }, { headers });
}
