import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

export function verifyFestivalCandidate(root) {
  const marker = join(root, ".festival-public-candidate.json");
  if (!existsSync(marker)) {
    if (process.env.VERCEL === "1" || process.env.SCREENING_ROOM_FESTIVAL_PUBLIC_CANDIDATE === "1") {
      throw new Error("Prepare the screened Festival public build input before a hosted build.");
    }
    return false;
  }
  const { schema, files, forecastSha256, withheld } = JSON.parse(readFileSync(marker, "utf8"));
  const frozen = "data/screening-room/approved-forecast.json";
  const { approvedRecord, sha256 } = JSON.parse(readFileSync(join(root, "data/screening-room/launch-forecast-pin.json"), "utf8"));
  const forecast = JSON.parse(readFileSync(join(root, frozen), "utf8"));
  const fingerprint = path => createHash("sha256").update(readFileSync(path)).digest("hex");
  if (schema !== 1 || files[frozen] !== forecastSha256 || forecastSha256 !== sha256 ||
      forecast.approvedRecord !== approvedRecord || forecast.forecast?.recordId !== approvedRecord ||
      !Array.isArray(withheld) || withheld.some(path => existsSync(join(root, path)))) throw new Error("Invalid Festival candidate manifest.");
  const scanned = ["public","data/screening-room"].flatMap(base =>
    readdirSync(join(root, base), { recursive: true, withFileTypes: true }).filter(entry => !entry.isDirectory())
      .map(entry => join(entry.parentPath, entry.name)));
  const slugs = scanned.map(path => relative(root, path));
  if (Object.keys(files).length !== slugs.length ||
      slugs.some((path, index) => !Object.hasOwn(files, path) || fingerprint(scanned[index]) !== files[path])) {
    throw new Error("Public candidate inputs changed. Re-stage before building.");
  }
  return true;
}
