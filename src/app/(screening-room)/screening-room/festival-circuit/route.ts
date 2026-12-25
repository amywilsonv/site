import { loadCircuit } from "../../festival-circuit-data";
import { isPrivateFestivalPreview } from "../../festival-evidence-data";

export async function GET(request: Request) {
  return Response.json(await loadCircuit(isPrivateFestivalPreview(request.headers.get("host"))), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
