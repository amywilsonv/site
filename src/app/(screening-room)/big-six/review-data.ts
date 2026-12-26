import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";
import { createHash } from "node:crypto";
import { filterRankings, parseRankApproval, parseReview, publicationPolicy } from "./contract";

export async function loadBigSixReview(fixture: "historical" | "historical-tie" | "synthetic") {
  const policy = publicationPolicy(process.env);
  const root = process.env.SCREENING_ROOM_BIG_SIX_REVIEW_DATA;
  if (!policy.localReview || !root || !isAbsolute(root)) return null;
  try {
    const directory = await realpath(root);
    const path = await realpath(join(directory, `${fixture}.json`));
    if (!path.startsWith(directory + sep) || path.split(sep).some(part => ["public", ".next", "static"].includes(part))
      || (await stat(path)).size > 512_000) return null;
    const data = parseReview(JSON.parse(await readFile(path, "utf8")));
    if (data?.edition !== (fixture === "synthetic" ? "synthetic" : "historical")) return null;
    return filterRankings(data, policy.rankings);
  } catch {
    return null;
  }
}

async function loadRankApprovals(directory: string, packagePin: string) {
  const pin = process.env.SCREENING_ROOM_BIG_SIX_RANK_APPROVAL_SHA256;
  if (!pin || !/^[a-f0-9]{64}$/.test(pin)) return null;
  try {
    const path = await realpath(join(directory, "approved-big-six-rankings.json"));
    if (!path.startsWith(directory + sep) || path.split(sep).includes("public") || (await stat(path)).size > 16_384) return null;
    const body = await readFile(path);
    if (createHash("sha256").update(body).digest("hex") !== pin) return null;
    return parseRankApproval(JSON.parse(body.toString("utf8")), packagePin);
  } catch {
    return null;
  }
}

export async function loadApprovedBigSix(official: { titles: string[]; announcementUrl: string; announcedAt: string }) {
  const policy = publicationPolicy(process.env);
  const pin = process.env.SCREENING_ROOM_BIG_SIX_APPROVED_SHA256;
  if (!policy.publicLayout || !pin || !/^[a-f0-9]{64}$/.test(pin)) return null;
  try {
    const directory = await realpath(join(process.cwd(), "data/screening-room"));
    const path = await realpath(join(directory, "approved-big-six.json"));
    if (!path.startsWith(directory + sep) || path.split(sep).includes("public") || (await stat(path)).size > 512_000) return null;
    const body = await readFile(path);
    if (createHash("sha256").update(body).digest("hex") !== pin) return null;
    const data = parseReview(JSON.parse(body.toString("utf8")), "official");
    const picture = data?.categories.find(race => race.id === "best_picture")?.nominees.map(n => n.title);
    if (!data || data.academy !== official.announcementUrl || !picture
      || !data.milestones.some(m => m.checkpoint === "nomination_day" && Date.parse(m.at) === Date.parse(official.announcedAt))
      || official.titles.some(title => !picture.some(item => item.normalize() === title.normalize()))) return null;
    const approvals = policy.publicRankings ? await loadRankApprovals(directory, pin) : null;
    const output = filterRankings(data, approvals !== null);
    return { ...output, categories: output.categories.map(race => ({
      ...race, snapshots: race.snapshots.filter(snapshot => approvals?.has(`${race.id}/${snapshot.checkpoint}`)),
    })) };
  } catch {
    return null;
  }
}
