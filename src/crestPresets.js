import { CREST_DATA } from "./crestData.js"

export const CLUB_CREST_PRESETS = CREST_DATA

const STOP = /\b(fc|cf|afc|sc|ac|as|ss|fk|cd|rc|ud|sv|vfl|vfb|tsg|fsv|bc|cfc|ssc|us|calcio)\b/g
const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(STOP, " ")
    .replace(/\s+/g, " ")
    .trim()

const names = (p) => [p.label, ...(p.aliases || [])].map(norm).filter(Boolean)

// Returns the crest link for a club name typed by the admin, or "" when nothing fits safely.
export function findPresetCrestByClub(clubName) {
  const q = norm(clubName)
  if (!q) return ""
  const exact = CLUB_CREST_PRESETS.find((p) => names(p).includes(q))
  if (exact) return exact.url
  if (q.length < 4) return ""
  const partial = CLUB_CREST_PRESETS.filter((p) => names(p).some((n) => n.length >= 4 && (n.includes(q) || q.includes(n))))
  return partial.length === 1 ? partial[0].url : ""
}
