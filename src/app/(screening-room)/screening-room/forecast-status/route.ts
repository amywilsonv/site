import { loadForecast } from "../../forecast-data";
import { officialNomineesModeEnabled } from "../../official-nominees";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ enabled: officialNomineesModeEnabled() || Boolean(await loadForecast("canonical")) },
    { headers: { "Cache-Control": "no-store" } });
}
