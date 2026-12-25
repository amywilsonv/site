import { NextRequest } from "next/server";
import { filmHref, loadCatalog } from "../../catalog";
import { safeFilmOrigin } from "../../../../../public/awards-intelligence/screening-room-context.mjs";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const id = query.get("id") || "";
  const profile = (await loadCatalog()).byLegacy.get(id);
  const from = query.get("from");
  const location = filmHref(profile?.id || `discover:${id.slice(0, 120)}`);
  const params = new URLSearchParams();
  const back = safeFilmOrigin(query.get("back"));
  if (back) params.set("back", back);
  if (from && ["home", "discover", "festival", "festivals", "awards", "about"].includes(from)) {
    params.set("from", from === "festivals" ? "festival" : from);
  }
  const hash = from === "festival" || from === "festivals" ? "#recognition" : "";
  return new Response(null, { status: 307, headers: { Location: location + (params.size ? `?${params}` : "") + hash } });
}
