export const MAX_SESSIONS = 4 // matches the database trigger sessions_max
export const SESSIONS_STORAGE_KEY = "efh_admin_sessions_v1"
export const ACTIVE_SESSION_STORAGE_KEY = "efh_active_admin_session_v1"
export const PUBLIC_SESSION_STORAGE_KEY = "efh_public_selected_session_v1"

export const GROUP_FORMATS = ["groups_teams", "groups_classic"]
export const KO_SIZES = [2, 4, 8, 16, 32]

export function normalizeFormat(input) {
  const val = String(input || "").toLowerCase().trim()
  if (val === "knockout" || val === "ko" || val === "cup") return "knockout"
  if (GROUP_FORMATS.includes(val)) return val
  return "league"
}

export function isGroupFormat(input) {
  return GROUP_FORMATS.includes(normalizeFormat(input))
}

// Short label for badges and menus.
export function formatLabel(input) {
  const f = normalizeFormat(input)
  if (f === "groups_teams") return "TEAM GROUPS"
  if (f === "groups_classic") return "GROUPS"
  return f.toUpperCase()
}

// Smallest knockout bracket (2, 4, 8, 16, 32) that fits the qualifiers; 0 if more than 32.
export function koSizeForQualifiers(count) {
  return KO_SIZES.find((n) => n >= Number(count)) || 0
}

export function normalizeStatus(input) {
  const val = String(input || "").toLowerCase().trim()
  if (val === "upcoming" || val === "scheduled" || val === "draft") return "upcoming"
  if (val === "completed" || val === "finished" || val === "ended") return "completed"
  return "active"
}

export function normalizeSession(raw, idx = 0) {
  const format = normalizeFormat(
    raw?.format || (raw?.modules?.knockout && !raw?.modules?.league ? "knockout" : "league")
  )
  return {
    id: String(raw?.id || `session-${idx + 1}`),
    name: String(raw?.name || `Tournament Session ${idx + 1}`).trim() || `Tournament Session ${idx + 1}`,
    format,
    status: normalizeStatus(raw?.status),
    replays: Math.max(1, Math.min(3, Number(raw?.replays) || 1)),
    koSize: KO_SIZES.includes(Number(raw?.koSize)) ? Number(raw?.koSize) : 16,
    createdAt: raw?.createdAt || new Date().toISOString(),
  }
}

export function loadSessions() {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.slice(0, MAX_SESSIONS).map((item, idx) => normalizeSession(item, idx))
  } catch {
    return []
  }
}

export function saveSessions(list) {
  const capped = (Array.isArray(list) ? list : [])
    .slice(0, MAX_SESSIONS)
    .map((item, idx) => normalizeSession(item, idx))
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(capped))
  } catch {}
  try {
    window.dispatchEvent(new Event("efh-sessions-updated"))
  } catch {}
  return capped
}

export function getActiveAdminSessionId(sessionsList = []) {
  try {
    const saved = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) || ""
    if (saved && sessionsList.some((s) => s.id === saved)) return saved
  } catch {}
  return sessionsList[0]?.id || ""
}

export function setActiveAdminSessionId(id) {
  try {
    if (id) localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, String(id))
    else localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
  } catch {}
  try {
    window.dispatchEvent(new Event("efh-sessions-updated"))
  } catch {}
}

export function getPublicSelectedSessionId(sessionsList = []) {
  try {
    const saved = localStorage.getItem(PUBLIC_SESSION_STORAGE_KEY) || ""
    if (saved && sessionsList.some((s) => s.id === saved)) return saved
  } catch {}
  return sessionsList.length === 1 ? sessionsList[0].id : ""
}

export function setPublicSelectedSessionId(id) {
  try {
    if (id) localStorage.setItem(PUBLIC_SESSION_STORAGE_KEY, String(id))
    else localStorage.removeItem(PUBLIC_SESSION_STORAGE_KEY)
  } catch {}
  try {
    window.dispatchEvent(new Event("efh-sessions-updated"))
  } catch {}
}

export function filterRowsBySession(rows, sessionId) {
  const list = Array.isArray(rows) ? rows : []
  if (!sessionId) return list
  const hasAnySessionTag = list.some((r) => r && r.session_id != null && String(r.session_id).trim() !== "")
  if (!hasAnySessionTag) return list
  return list.filter((r) => String(r.session_id) === String(sessionId))
}
