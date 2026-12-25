import { createHash } from "node:crypto";
import { editionEvidence } from "./festival-evidence.mjs";

const sourceFields = {
  "sundance-news": ["programme","film-metadata","section","premiere","recognition"],
  "berlin-news": ["programme","film-metadata","section","premiere","recognition"],
  "berlin-programme": ["programme","film-metadata","section","premiere","screening"],
  "flc": ["programme","film-metadata","section","premiere","screening"],
  "tiff-guide": ["programme","film-metadata","section","premiere"],
  "tiff-ceremony": ["recognition"],
  fipresci: ["recognition"],
  nyfcc: ["recognition"],
  distributor: ["editorial-highlight","premiere","film-metadata"],
  "canonical-catalogue": ["profile-link"],
  "licensed-artwork": ["artwork"],
};
const hosts = {
  "sundance-news": ["www.sundance.org"], "berlin-news": ["www.berlinale.de"],
  "berlin-programme": ["www.berlinale.de"], flc: ["www.filmlinc.org"], "tiff-guide": ["www.tiff.net"],
  "tiff-ceremony": ["www.youtube.com"], fipresci: ["fipresci.org"], nyfcc: ["www.nyfcc.com"],
  "canonical-catalogue": ["amyvwilson.com"], "licensed-artwork": ["image.tmdb.org"],
};
const safeWork = value => typeof value === "string" && /^(?:tmdb:\d+|registry:[\da-f-]+|discover:[a-z0-9-]+)$/i.test(value);
const validDate = value => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const allowedURL = url => typeof url === "string" && URL.canParse(url) && new URL(url).protocol === "https:" &&
  !new URL(url).username && !new URL(url).password;
const publicKey = value => typeof value === "string" && value
  ? createHash("sha256").update(value).digest("hex").slice(0, 24) : undefined;
const original = value => typeof value === "string" ? value.slice(0,200).trim() : "";

function approvedFields(source, grant, asOf) {
  if (!source?.uses?.includes("public") || !grant || !Object.hasOwn(sourceFields, grant.channel) ||
      !original(grant.approvedBy) || !original(grant.permissionReference) ||
      !validDate(grant.approvedOn) || grant.approvedOn > asOf ||
      (grant.expires !== undefined && (!validDate(grant.expires) || grant.expires < asOf)) ||
      !Array.isArray(grant.fields) || !allowedURL(source.url) || source.url !== grant.url ||
      !(hosts[grant.channel] ?? [grant.approvedHost]).includes(new URL(source.url).hostname)) return new Set();
  return new Set(grant.fields.filter(field => sourceFields[grant.channel].includes(field)));
}

/**
 * An exact, owner-pinned packet can propose additions to an edition. Selection,
 * credit, premiere, recognition, profile and artwork clearances are independent.
 * Source records, grants and rejected observations stay on the server.
 */
export function publicEditionEvidence(packet, key, asOf, rightsDate = asOf) {
  if (packet?.version !== 1) return null;
  const selected = packet.editions?.[key];
  if (!Array.isArray(selected?.facts)) return null;
  const permitted = id => approvedFields(packet.sources?.[id], selected.grants?.[id], rightsDate);
  const workRights = new Map();
  for (const work of Array.isArray(selected.works) ? selected.works : []) {
    if (!safeWork(work.id)) continue;
    const profile = permitted(work.profileSource).has("profile-link");
    const art = permitted(work.artworkSource).has("artwork") &&
      packet.sources[work.artworkSource].url === work.artwork &&
      /^https:\/\/image\.tmdb\.org\/t\/p\/(?:original|w\d+)\/[\w.-]+$/.test(work.artwork);
    if (profile) workRights.set(work.id, { artwork: art ? work.artwork : undefined });
  }
  const sources = {};
  const facts = [];
  for (const fact of selected.facts) {
    const fields = permitted(fact.source);
    const source = packet.sources?.[fact.source];
    const sourceKey = publicKey(fact.source);
    const base = { id: publicKey(fact.id), key: publicKey(fact.key), type: fact.type, source: sourceKey,
      ...(fact.supersedes ? { supersedes: publicKey(fact.supersedes) } : {}), ...(fact.withdrawn ? { withdrawn: true } : {}) };
    const workId = workRights.has(fact.workId) ? fact.workId : undefined;
    const workKey = publicKey(fact.workKey);
    let payload;
    if (fact.type === "selection" && fields.has("programme") && workKey && (fact.withdrawn || original(fact.title))) {
      payload = { workId, workKey, title: original(fact.title), format: original(fact.format) || "unknown",
        section: fields.has("section") ? original(fact.section) || "Programme" : "Programme",
        directors: fields.has("film-metadata") && Array.isArray(fact.directors) ? fact.directors.map(original).filter(Boolean) : [],
        premiere: fields.has("premiere") ? original(fact.premiere) : undefined };
    }
    if (fact.type === "distinction" && fields.has("editorial-highlight") && workId && workRights.get(workId)?.artwork &&
        (fact.withdrawn || (fact.originalEditorial === true && original(fact.label)))) {
      payload = { workId, workKey, kind: "placement", label: original(fact.label) };
    }
    if (fact.type === "recognition" && fields.has("recognition") &&
        (fact.withdrawn || (original(fact.title) && original(fact.category) && original(fact.result) && validDate(fact.date) && fact.date <= asOf))) {
      const channel = selected.grants[fact.source].channel;
      const kinds = ["fipresci","nyfcc"].includes(channel) ? ["critics"] : ["jury","audience","specialty"];
      if (fact.withdrawn || (kinds.includes(fact.kind) && (key.split(":")[0] !== "nyff" || fact.kind === "critics"))) {
        payload = { workId, workKey, title: original(fact.title), kind: fact.kind, date: fact.date, category: original(fact.category),
          result: original(fact.result), observationId: publicKey(fact.observationId) };
      }
    }
    if (fact.type === "screening" && fields.has("screening") && workKey && validDate(fact.date) && original(fact.venue)) {
      payload = { workId, workKey, date: fact.date, venue: original(fact.venue), time: original(fact.time) };
    }
    if (!payload) continue;
    sources[sourceKey] = { url: source.url, publisher: original(source.publisher), uses: ["public"],
      reviewer: "Public scope approval", observed: source.observed, published: source.published,
      publishedPrecision: source.publishedPrecision };
    facts.push({ ...base, ...payload });
  }
  let projection;
  try {
    projection = editionEvidence({version: 1, sources, editions: { [key]: {facts} }}, key, asOf, "public");
  } catch {
    return null; // A conflicting or invalid packet leaves the edition in its limited state.
  }
  if (!projection.programme.length && !projection.distinctions.length && !projection.recognition.length) return null;
  return { ...projection, visibility: "enriched", artwork: Object.fromEntries(workRights) };
}
