import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import {
  MAX_SESSIONS,
  loadSessions,
  saveSessions,
  getActiveAdminSessionId,
  setActiveAdminSessionId,
  normalizeFormat,
  normalizeStatus,
  isGroupFormat,
  formatLabel,
  koSizeForQualifiers,
} from './sessionStore.js'
import { fetchSessions, createSessionRow, updateSessionStatus, deleteSessionRow } from './sessionsApi.js'
import { planKnockoutChange, applyKnockoutChange, resetWarning, knockoutRounds, tieWinner, goalsFor, ROUND_NAMES, CLEARED } from './koBracket.js'
import AdminPopup from './AdminPopup.jsx'
import GroupDraw from './GroupDraw.jsx'
import GroupFixtures from './GroupFixtures.jsx'
import CrestFixer, { CrestCheck } from './CrestFixer.jsx'
import { CLUB_CREST_PRESETS, findPresetCrestByClub } from './crestPresets.js'
import './adminTheme.css'

const KEYS = ['possession','shots','shots_on_target','fouls','offsides','corners',
  'free_kicks','passes','successful_passes','crosses','interceptions','tackles','saves']
const clean = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const num = v => (v === '' || v == null ? null : Number(v))
const EMPTY = { hs: '', as: '', hp: '', ap: '', h: {}, a: {} }
const MAX_RATING_PHOTOS = 4

const toBase64 = (file) => new Promise((res, rej) => {
  const img = new Image()
  const url = URL.createObjectURL(file)
  img.onload = () => {
    URL.revokeObjectURL(url)
    const maxW = 1024
    const scale = img.width > maxW ? maxW / img.width : 1
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.75)
    res(dataUrl.split(',')[1])
  }
  img.onerror = rej
  img.src = url
})

function mergeExtractedPlayers(existingRows, incomingList) {
  const next = [...existingRows]
  for (const p of incomingList) {
    const pName = String(p.player_name || '').trim()
    if (!pName) continue
    const normalized = {
      player_name: pName,
      rating: p.rating ?? '',
      starter: p.starter !== false,
    }
    const foundIdx = next.findIndex(r => clean(r.player_name) === clean(pName))
    if (foundIdx >= 0) {
      next[foundIdx] = { ...next[foundIdx], ...normalized }
    } else {
      next.push(normalized)
    }
  }
  return next
}

function AdminPillSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option...",
  menuZIndex = 120,
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("touchstart", onDocClick, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("touchstart", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selected = options.find((opt) => String(opt.value) === String(value));

  return (
    <div
      className={`fx-picker admin-pill-select ${open ? "is-open" : ""}`}
      ref={rootRef}
    >
      <button
        type="button"
        className={`fx-trigger admin-pill-trigger ${open ? "is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="fx-trigger-main">
          {selected ? (
            <>
              {selected.badge && <span className="fx-badge">{selected.badge}</span>}
              <span className="admin-pill-value">{selected.label}</span>
            </>
          ) : (
            <span className="fx-placeholder">{placeholder}</span>
          )}
        </span>
        <span className={`fx-chevron ${open ? "is-open" : ""}`} aria-hidden="true">▾</span>
      </button>

      {open && (
        <div
          className="fx-menu is-open admin-pill-menu"
          role="listbox"
          style={{ zIndex: menuZIndex }}
        >
          <div className="fx-menu-inner">
            {options.map((opt, idx) => {
              const active = String(opt.value) === String(value);
              return (
                <button
                  key={`${String(opt.value)}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`fx-option admin-pill-option ${active ? "is-selected" : ""}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  {opt.badge && <span className="fx-badge">{opt.badge}</span>}
                  <span className="admin-pill-opt-label">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Admin() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [players, setPlayers] = useState([])
  const [matches, setMatches] = useState([])
  const [file, setFile] = useState(null)
  const [matchId, setMatchId] = useState('')
  const [fixtureOpen, setFixtureOpen] = useState(false)
  const fixturePickerRef = useRef(null)
  const [form, setForm] = useState(EMPTY)
  const [read, setRead] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [legs, setLegs] = useState(1)
  const [replayCount, setReplayCount] = useState(1)
  const [wipeConfirmText, setWipeConfirmText] = useState("")
  const [wipeIncludePlayers, setWipeIncludePlayers] = useState(true)
  const [wipeBusy, setWipeBusy] = useState(false)
  const [wipeMsg, setWipeMsg] = useState("")
  const [sessions, setSessions] = useState([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [qualList, setQualList] = useState([]);
  const [panel, setPanel] = useState(null);
  const [showPlayed, setShowPlayed] = useState(false);
  const [fixSearch, setFixSearch] = useState("");
  const [fixMsg, setFixMsg] = useState("");
  const [legsByRound, setLegsByRound] = useState({});
  const [shotKey, setShotKey] = useState(0);
  const [activeSessionId, setActiveSessionId] = useState(() => {
    try { return localStorage.getItem("efh_active_admin_session_v1") || ""; } catch { return ""; }
  });
  const [newTourneyName, setNewTourneyName] = useState("");
  // Create form: one style picker replaces the old module checkboxes.
  // styles: league | league_ko | knockout | groups_teams | groups_classic
  const [newStyle, setNewStyle] = useState("league");
  const [modReplays, setModReplays] = useState(1);
  const [modKoSize, setModKoSize] = useState(16);
  const [modKoLegs, setModKoLegs] = useState(1);
  const [modGroupCount, setModGroupCount] = useState(4);
  const [modGroupQuals, setModGroupQuals] = useState(2);
  const [modUsePots, setModUsePots] = useState(false);
  const [modSingleTable, setModSingleTable] = useState(false);
  const [sessionMsg, setSessionMsg] = useState("");
  const [adminView, setAdminView] = useState("dashboard");
  const [adminArea, setAdminArea] = useState("sessions"); // "create" | "sessions" | "announcements"
  const [openedSessionId, setOpenedSessionId] = useState(null); // null = session boxes list, string = opened session page
  const [annScope, setAnnScope] = useState("global"); // "global" | "session"
  const [annTargetSessionId, setAnnTargetSessionId] = useState(() => activeSessionId || "");
  const activeSessionObj = (sessions || []).find((s) => s.id === activeSessionId) || (sessions || [])[0] || null;
  const activeSessionFormat = activeSessionObj ? normalizeFormat(activeSessionObj.format) : "league"; // "dashboard" | "create" | "manage"
  const activeSessionHasKo = !!(activeSessionObj && (activeSessionObj.hasKnockout || activeSessionFormat === "knockout"));
  const activeSessionIsGroups = isGroupFormat(activeSessionFormat);
  const qualCount = Number(activeSessionObj?.koSize) || 0;
  const [newTourneyFormat, setNewTourneyFormat] = useState("league"); // "league" | "knockout"
  const [newTourneyStatus, setNewTourneyStatus] = useState("active"); // "active" | "upcoming" | "completed"
  const [koSize, setKoSize] = useState(16)
  const [koMatchId, setKoMatchId] = useState("")
  const [koHomeScore, setKoHomeScore] = useState("")
  const [koAwayScore, setKoAwayScore] = useState("")
  const [koHomePens, setKoHomePens] = useState("")
  const [koAwayPens, setKoAwayPens] = useState("")
  const [koMsg, setKoMsg] = useState("")
  const [entrantRawText, setEntrantRawText] = useState("")
  const [parsedEntrants, setParsedEntrants] = useState([])
  const [entrantMsg, setEntrantMsg] = useState("")
  const [entrantBusy, setEntrantBusy] = useState(false)
  // Teams / groups of the active session (group styles only)
  const [sessionGroups, setSessionGroups] = useState([])
  const [teamDraft, setTeamDraft] = useState([])
  const [teamMsg, setTeamMsg] = useState("")
  const [teamBusy, setTeamBusy] = useState(false)

  const [ratingMatchId, setRatingMatchId] = useState('')
  const [homeTeamName, setHomeTeamName] = useState('')
  const [awayTeamName, setAwayTeamName] = useState('')
  const [homeCustomTeam, setHomeCustomTeam] = useState(false)
  const [awayCustomTeam, setAwayCustomTeam] = useState(false)
  const [homeFiles, setHomeFiles] = useState([])
  const [awayFiles, setAwayFiles] = useState([])
  const [homeRows, setHomeRows] = useState([])
  const [awayRows, setAwayRows] = useState([])
  const [ratingMsg, setRatingMsg] = useState('')
  const [ratingBusy, setRatingBusy] = useState(false)
  const [annMessage, setAnnMessage] = useState("")
  const [annHours, setAnnHours] = useState("24")
  const [annStatus, setAnnStatus] = useState("")
  const [activeAnn, setActiveAnn] = useState(null)

  async function reloadSessions(preferId) {
    try {
      const list = await fetchSessions()
      setSessions(list)
      setSessionsLoaded(true)
      setActiveSessionId((cur) => {
        const want = preferId || cur
        const next = list.some((s) => s.id === want) ? want : (list[0]?.id || "")
        try { if (next) localStorage.setItem("efh_active_admin_session_v1", next) } catch {}
        return next
      })
      return list
    } catch (e) {
      setSessionMsg("Could not load sessions: " + (e.message || e))
      setSessionsLoaded(true)
      return []
    }
  }

  useEffect(() => { reloadSessions() }, [])

  async function loadSessionGroups(sid = activeSessionId) {
    if (!sid) { setSessionGroups([]); return [] }
    const { data, error } = await supabase
      .from("session_groups")
      .select("id,name,position")
      .eq("session_id", sid)
      .order("position", { ascending: true })
    if (error) { setTeamMsg("Could not load teams: " + error.message); return [] }
    setSessionGroups(data || [])
    return data || []
  }

  useEffect(() => {
    setTeamMsg("")
    if (activeSessionId && activeSessionIsGroups) loadSessionGroups(activeSessionId)
    else setSessionGroups([])
  }, [activeSessionId, activeSessionIsGroups])

  // Keep the editable team name boxes in step with the database (or defaults).
  useEffect(() => {
    if (!activeSessionIsGroups) { setTeamDraft([]); return }
    if (sessionGroups.length > 0) {
      setTeamDraft(sessionGroups.map(g => ({ id: g.id, name: g.name, position: g.position })))
      return
    }
    const count = Number(activeSessionObj?.groupCount) || 0
    const prefix = activeSessionFormat === "groups_teams" ? "Team" : "Group"
    setTeamDraft(Array.from({ length: count }, (_, i) => ({
      id: null, name: `${prefix} ${String.fromCharCode(65 + i)}`, position: i + 1,
    })))
  }, [sessionGroups, activeSessionIsGroups, activeSessionObj?.groupCount, activeSessionFormat])

  async function handleSaveTeams() {
    if (!activeSessionId || !activeSessionIsGroups) return
    const names = teamDraft.map(t => String(t.name || "").trim())
    if (names.some(n => !n)) return setTeamMsg("Every team needs a name.")
    if (new Set(names.map(n => n.toLowerCase())).size !== names.length) return setTeamMsg("Team names must be different.")
    setTeamBusy(true)
    setTeamMsg("Saving...")
    try {
      if (sessionGroups.length === 0) {
        const rows = teamDraft.map((t, i) => ({ session_id: activeSessionId, name: names[i], position: i + 1 }))
        const { error } = await supabase.from("session_groups").insert(rows)
        if (error) throw error
      } else {
        for (let i = 0; i < teamDraft.length; i++) {
          const t = teamDraft[i]
          if (t.id && names[i] !== sessionGroups.find(g => g.id === t.id)?.name) {
            const { error } = await supabase.from("session_groups").update({ name: names[i] }).eq("id", t.id)
            if (error) throw error
          }
        }
      }
      await loadSessionGroups(activeSessionId)
      setTeamMsg("Teams saved.")
    } catch (e) {
      setTeamMsg(e.message || "Could not save teams.")
    } finally {
      setTeamBusy(false)
    }
  }

  // Lines that equal a saved team name (colon optional) become headings.
  // Plain code, no AI: every player under a heading gets that team.
  function splitTeamHeadings(raw) {
    const byName = new Map(sessionGroups.map(g => [String(g.name).trim().toLowerCase(), g.id]))
    let current = ""
    const lines = []
    for (const line of String(raw || "").split(/\r?\n/)) {
      const t = line.trim()
      if (!t) continue
      const key = t.replace(/:\s*$/, "").trim().toLowerCase()
      if (byName.has(key)) { current = byName.get(key); continue }
      lines.push({ text: t, groupId: current ? String(current) : "" })
    }
    return { text: lines.map(l => l.text).join("\n"), lines }
  }

  function annQuery() {
    const q = supabase.from("announcements").select("*")
    return annScope === "session"
      ? q.eq("scope", "session").eq("session_id", String(annTargetSessionId || ""))
      : q.eq("id", 1)
  }

  async function syncAnnouncementFromDb() {
    try {
      setActiveAnn(null)
      setAnnMessage("")
      setAnnStatus("")
      if (annScope === "session" && !annTargetSessionId) return
      const { data, error } = await annQuery().maybeSingle()
      if (error) return
      const exp = data && data.expires_at ? Number(data.expires_at) : null
      if (!data || !data.active || !String(data.message || "").trim() || (exp && Date.now() >= exp)) return
      setActiveAnn({ active: true, message: String(data.message), expiresAt: exp })
      setAnnMessage(String(data.message))
    } catch {
      // table unavailable, leave the form empty
    }
  }

  useEffect(() => {
    syncAnnouncementFromDb()
  }, [annScope, annTargetSessionId])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  async function publishAnnouncement(e) {
    e.preventDefault()
    const text = annMessage.trim()
    if (!text) {
      setAnnStatus("Enter an announcement message first.")
      return
    }
    if (annScope === "session" && !annTargetSessionId) {
      setAnnStatus("Select a session first.")
      return
    }
    const hrs = Math.max(0.25, Number(annHours) || 24)
    const expiresAt = Date.now() + hrs * 3600 * 1000
    const row = {
      message: text,
      active: true,
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    }
    const { error } =
      annScope === "session"
        ? await supabase
            .from("announcements")
            .upsert({ ...row, scope: "session", session_id: String(annTargetSessionId) }, { onConflict: "session_id" })
        : await supabase
            .from("announcements")
            .upsert({ ...row, id: 1, scope: "global", session_id: null }, { onConflict: "id" })

    if (error) {
      setAnnStatus(`Publish failed: ${error.message}`)
      return
    }
    setActiveAnn({ active: true, message: text, expiresAt })
    setAnnStatus(
      annScope === "session"
        ? `Published inside this session for ${hrs}h.`
        : `Published on the homepage for ${hrs}h.`
    )
  }

  async function takeDownAnnouncement() {
    const off = { message: "", active: false, expires_at: null, updated_at: new Date().toISOString() }
    const { error } =
      annScope === "session"
        ? await supabase
            .from("announcements")
            .upsert({ ...off, scope: "session", session_id: String(annTargetSessionId) }, { onConflict: "session_id" })
        : await supabase
            .from("announcements")
            .upsert({ ...off, id: 1, scope: "global", session_id: null }, { onConflict: "id" })

    if (error) {
      setAnnStatus(`Take down failed: ${error.message}`)
      return
    }
    setActiveAnn(null)
    setAnnMessage("")
    setAnnStatus("Announcement taken down.")
  }

  async function load(targetSessionId = activeSessionId) {
    if (!targetSessionId) { setPlayers([]); setMatches([]); return }
    const p = await supabase.from('players').select('*').eq('session_id', targetSessionId).order('seat')
    const m = await supabase.from('matches').select('*').eq('session_id', targetSessionId).order('matchday').order('id')
    if (p.error || m.error) return setMsg((p.error || m.error).message)
    const pRows = p.data || []
    const mRows = m.data || []
    setPlayers(pRows)
    setMatches(mRows)
    setQualList([])
    setLegs(Math.max(1, ...mRows.map(x => x.leg || 1)))
  }
  useEffect(() => { if (session) load(activeSessionId) }, [session, activeSessionId])

  // never carry one session's picks into another
  useEffect(() => {
    setPanel(null); setShowPlayed(false); setFixSearch(''); setFixMsg('')
    setMatchId(''); setForm(EMPTY); setRead(null); setFile(null); setMsg('')
    setQualList([]); setKoMatchId(''); setKoMsg('')
    setKoHomeScore(''); setKoAwayScore(''); setKoHomePens(''); setKoAwayPens('')
    setRatingMatchId(''); setRatingMsg(''); setHomeRows([]); setAwayRows([])
    setHomeFiles([]); setAwayFiles([]); setHomeTeamName(''); setAwayTeamName('')
    setParsedEntrants([]); setEntrantRawText(''); setEntrantMsg('')
    setWipeMsg(''); setWipeConfirmText('')
  }, [activeSessionId])

  useEffect(() => {
    if (!fixtureOpen) return
    const onDocClick = (e) => {
      if (fixturePickerRef.current && !fixturePickerRef.current.contains(e.target)) {
        setFixtureOpen(false)
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setFixtureOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('touchstart', onDocClick, { passive: true })
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('touchstart', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [fixtureOpen])

  const unplayedMatches = useMemo(() => {
    return (matches || []).filter(
      (m) => m.status !== 'played' && (m.home_score == null || m.away_score == null)
    )
  }, [matches])

  const name = id => players.find(p => p.id === id)?.name || ''
  const playedMatches = (matches || [])
    .filter(m => m.status === 'played')
    .sort((x, y) => (y.matchday || 0) - (x.matchday || 0) || x.id - y.id)
  const openMatches = unplayedMatches.filter(m => m.home_id && m.away_id)
  const search = fixSearch.trim().toLowerCase()
  const listMatches = (showPlayed ? playedMatches : openMatches).filter(
    m => !search || `${name(m.home_id)} ${name(m.away_id)}`.toLowerCase().includes(search)
  )
  const match = matches.find(m => m.id === Number(matchId))

  async function login() {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setMsg(error ? error.message : '')
  }

  const formFrom = m => ({ hs: m.home_score ?? '', as: m.away_score ?? '',
    hp: m.home_pens ?? '', ap: m.away_pens ?? '', h: m.home_stats || {}, a: m.away_stats || {} })
  const playerCalled = text => players.find(p => clean(p.name) === clean(text))
  // screenshot values, turned round if the fixture has the teams the other way
  const fromShot = (data, m) => {
    const l = playerCalled(data.left.name), r = playerCalled(data.right.name)
    const flip = m && ((r && m.home_id === r.id) || (l && m.away_id === l.id))
    return flip ? fromSides(data.right, data.left) : fromSides(data.left, data.right)
  }
  const tagOf = m => m.stage === 'league' ? `MD${m.matchday}`
    : String(m.round || m.stage || 'CUP').toUpperCase() + (m.tie_legs === 2 ? ` L${m.leg}` : '')

  function pick(id) {
    setMatchId(id)
    const m = matches.find(x => x.id === Number(id))
    if (m) setForm(read ? fromShot(read, m) : formFrom(m))
  }

  function openResult(m) {
    setPanel('results'); setShowPlayed(m.status === 'played'); setFixSearch('')
    setRead(null); setFile(null); setShotKey(k => k + 1); setMsg('')
    setMatchId(String(m.id)); setForm(formFrom(m))
  }

  const fromSides = (h, a) => ({ hs: h.score ?? '', as: a.score ?? '', hp: h.pens ?? '',
    ap: a.pens ?? '', h: h.stats || {}, a: a.stats || {} })

  async function readShot(shot) {
    setFile(shot || null); setRead(null)
    if (!shot) return
    const chosen = matches.find(x => x.id === Number(matchId))
    setBusy(true); setMsg('Reading screenshot...')
    try {
      const { data, error } = await supabase.functions.invoke('read-match', {
        body: { image: await toBase64(shot), mimeType: 'image/jpeg' }
      })
      if (error) {
        const body = await error.context?.json?.().catch(() => null)
        throw new Error(body?.error || body?.message || error.message)
      }
      if (!data.valid) throw new Error('That is not a match stats screen.')
      const l = playerCalled(data.left.name), r = playerCalled(data.right.name)
      const involves = m => l && r && [m.home_id, m.away_id].includes(l.id) && [m.home_id, m.away_id].includes(r.id)
      const found = matches.filter(involves)
      const open = x => x.status !== 'played'
      const m = chosen || found.find(x => open(x) && x.home_id === l.id) || found.find(open)
        || found.find(x => x.home_id === l.id) || found[0]
      setRead(data)
      setMatchId(m ? String(m.id) : '')
      setForm(fromShot(data, m))
      setMsg(!m ? `No fixture found for ${data.left.name} v ${data.right.name}. Choose it yourself.`
        : chosen && l && r && !involves(chosen)
          ? `Careful: the screenshot shows ${data.left.name} v ${data.right.name}, not this fixture.`
          : 'Check the fixture and score, then save.')
    } catch (e) { setMsg(e.message + ' You can still choose the fixture and type the score.') }
    setBusy(false)
  }

  const swap = () => setForm(f => ({ hs: f.as, as: f.hs, hp: f.ap, ap: f.hp, h: f.a, a: f.h }))

  async function update(values, done) {
    setBusy(true)
    try {
      if (match.stage === 'league') {
        const { error } = await supabase.from('matches').update(values).eq('id', match.id)
        if (error) throw error
      } else {
        await applyKnockoutChange(supabase, matches, match, values)
      }
      setMsg(done); setRead(null); setMatchId(''); setForm(EMPTY); setFile(null); setShotKey(k => k + 1)
    } catch (e) {
      setMsg(e.message || 'Could not save the result.')
    }
    await load()
    setBusy(false)
  }

  async function handleDeleteSession(sessId) {
    const target = (sessions || []).find((s) => s.id === sessId)
    if (!confirm('Delete "' + (target?.name || 'this session') + '" and ALL of its players, matches and ratings? This cannot be undone.')) return
    try {
      await deleteSessionRow(sessId)
      await reloadSessions(activeSessionId === sessId ? "" : activeSessionId)
      if (openedSessionId === sessId) setOpenedSessionId(null)
      setSessionMsg("Deleted tournament session.")
    } catch (e) {
      setSessionMsg(e.message || "Could not delete the session.")
    }
  }

  function persistSessions(nextList, nextActiveId) {
    setSessions(nextList);
    try {
      localStorage.setItem("efh_admin_sessions_v1", JSON.stringify(nextList));
      if (nextActiveId) localStorage.setItem("efh_active_admin_session_v1", nextActiveId);
    } catch {}
  }

  function handleOpenSessionManagement(sessId) {
    handleSelectSession(sessId);
    setActiveAdminSessionId(sessId);
    setAdminView("manage");
  }

  async function handleUpdateSessionStatus(sessId, nextStatus) {
    const st = normalizeStatus(nextStatus);
    try {
      await updateSessionStatus(sessId, st)
      await reloadSessions()
      setSessionMsg(`Updated session status to ${st}.`)
    } catch (e) {
      setSessionMsg(e.message || "Could not update the status.")
    }
  }

  function handleSelectSession(sessId) {
    setActiveSessionId(sessId);
    try { localStorage.setItem("efh_active_admin_session_v1", sessId); } catch {}
    const found = sessions.find(s => s.id === sessId);
    if (found?.replays) setLegs(Number(found.replays));
    if (found?.koSize) setKoSize(Number(found.koSize));
    setSessionMsg(`Switched active session to "${found?.name || sessId}".`);
  }

  async function handleCreateTournamentSession() {
    if ((sessions || []).length >= MAX_SESSIONS) {
      return setSessionMsg(`Maximum of ${MAX_SESSIONS} tournament sessions reached. Delete an existing session first.`);
    }
    const cleanName = newTourneyName.trim();
    if (!cleanName) return setSessionMsg("Enter a name for the new tournament session.");
    const isGroups = newStyle === "groups_teams" || newStyle === "groups_classic";
    const fmt = isGroups ? newStyle : (newStyle === "knockout" ? "knockout" : "league");
    const hasKo = newStyle !== "league";
    const st = normalizeStatus(newTourneyStatus);
    const isKo = fmt === "knockout";
    let koSizeToSave = hasKo ? (Number(modKoSize) || 16) : null;
    const autoGroups = isGroups && fmt === "groups_classic" && modGroupCount === "auto";
    const autoQuals = isGroups && modGroupQuals === "auto";
    const gCount = modGroupCount === "auto" ? 4 : Number(modGroupCount);
    const gQuals = modGroupQuals === "auto" ? 2 : Number(modGroupQuals);
    if (isGroups) {
      // Auto values are placeholders here; the Groups screen works out the real ones from the players.
      const qualifiers = gCount * gQuals;
      koSizeToSave = koSizeForQualifiers(qualifiers);
      if (!koSizeToSave) return setSessionMsg(`${qualifiers} qualifiers is more than the biggest bracket (32). Use fewer groups or 1 qualifier per group.`);
    }
    try {
      const created = await createSessionRow({
        name: cleanName,
        format: fmt,
        status: st,
        replays: isKo ? 1 : (Number(modReplays) || 1),
        koSize: koSizeToSave,
        koLegs: hasKo ? modKoLegs : 1,
        groupCount: isGroups ? gCount : null,
        groupQualifiers: isGroups ? gQuals : null,
        groupCountAuto: autoGroups,
        groupQualsAuto: autoQuals,
        usePots: isGroups && fmt === "groups_classic" ? modUsePots : false,
        groupSingleTable: isGroups && fmt === "groups_teams" ? modSingleTable : false,
      });
      await reloadSessions(created.id);
      setActiveAdminSessionId(created.id);
      setLegs(created.replays);
      setKoSize(created.koSize);
      setNewTourneyName("");
      setSessionMsg(`Created "${cleanName}" (${formatLabel(fmt)} · ${st}).`);
      setAdminView("manage");
    } catch (e) {
      setSessionMsg(e.message || "Could not create the session.");
    }
  }

  async function save() {
    if (!match) return
    if (num(form.hs) === null || num(form.as) === null) return setMsg('Enter both scores.')
    const values = { home_score: num(form.hs), away_score: num(form.as), home_pens: num(form.hp),
      away_pens: num(form.ap), home_stats: form.h, away_stats: form.a, status: 'played' }
    let done = 'Result saved.'
    let warning = ''
    if (match.stage !== 'league') {
      const two = match.tie_legs === 2
      const after = knockoutRounds(matches.map(m => m.id === match.id ? { ...m, ...values } : m))
        .flatMap(r => r.ties).find(t => t.some(m => m.id === match.id))
      const complete = after.length === (match.tie_legs || 1) && after.every(m => m.status === 'played')
      const [x, y] = [after[0].home_id, after[0].away_id]
      const level = complete && goalsFor(after, x) === goalsFor(after, y)
      if (!level || (two && match.leg === 1)) { values.home_pens = null; values.away_pens = null }
      const winner = tieWinner(after.map(m => m.id === match.id ? { ...m, ...values } : m))
      if (level && !winner) {
        if (!two || match.leg === 2) return setMsg(two ? 'Level on total goals: enter the penalties.' : 'Level: enter the penalties.')
        done = 'Saved. Level on total goals: open Leg 2 and add the penalties.'
      }
      if (winner) done = `Result saved. ${name(winner)} goes through.`
      warning = resetWarning(planKnockoutChange(matches, match, values).reset, name)
    }
    if ((match.status === 'played' || warning) && !confirm('Replace the saved result?' + warning)) return
    let path = match.screenshot_path
    if (file) {
      setBusy(true)
      path = `${match.id}-${Date.now()}`
      const { error } = await supabase.storage.from('screenshots').upload(path, file)
      if (error) { setBusy(false); return setMsg(error.message) }
    }
    update({ ...values, screenshot_path: path }, done)
  }

  function clearResult() {
    const warning = match.stage === 'league' ? '' : resetWarning(planKnockoutChange(matches, match, CLEARED).reset, name)
    if (!confirm('Clear this result?' + warning)) return
    update(CLEARED, 'Result cleared.')
  }

  function getKoRoundSequence(size) {
    const n = Number(size)
    if (n === 32) return ["RO32", "RO16", "QF", "SF", "FINAL"]
    if (n === 16) return ["RO16", "QF", "SF", "FINAL"]
    if (n === 8) return ["QF", "SF", "FINAL"]
    if (n === 4) return ["SF", "FINAL"]
    if (n === 2) return ["FINAL"]
    return ["RO16", "QF", "SF", "FINAL"]
  }

  function loadQualifiers() {
    if (!activeSessionId) return setKoMsg("Select a tournament session first.")
    if (![2, 4, 8, 16, 32].includes(qualCount)) return setKoMsg("This session has no valid knockout size (2, 4, 8, 16 or 32).")
    if (players.length < qualCount) return setKoMsg(`Only ${players.length} players in this session; ${qualCount} are needed to qualify.`)
    const table = {}
    players.forEach(p => { table[p.id] = { id: p.id, name: p.name, pts: 0, gf: 0, ga: 0 } })
    const league = matches.filter(m => m.stage === "league")
    league.filter(m => m.status === "played").forEach(m => {
      const h = table[m.home_id], aw = table[m.away_id]
      if (!h || !aw) return
      const hs = Number(m.home_score) || 0
      const as = Number(m.away_score) || 0
      h.gf += hs; h.ga += as; aw.gf += as; aw.ga += hs
      if (hs > as) h.pts += 3
      else if (hs < as) aw.pts += 3
      else { h.pts += 1; aw.pts += 1 }
    })
    const rows = Object.values(table).map(r => ({ ...r, gd: r.gf - r.ga }))
    rows.sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || String(x.name).localeCompare(String(y.name)))
    const same = (x, y) => x && y && x.pts === y.pts && x.gd === y.gd && x.gf === y.gf
    rows.forEach((r, i) => { r.tied = same(r, rows[i - 1]) || same(r, rows[i + 1]) })
    setQualList(rows)
    const unplayed = league.filter(m => m.status !== "played").length
    setKoMsg(
      (unplayed > 0 ? `Heads up: ${unplayed} league matches are still unplayed, so this table is not final. ` : "") +
      `Top ${qualCount} qualify.` +
      (rows.some(r => r.tied) ? " Teams marked 'level' are equal on points, GD and GF: order them with the arrows." : "")
    )
  }

  function moveQual(i, dir) {
    setQualList(list => {
      const j = i + dir
      if (j < 0 || j >= list.length) return list
      const next = [...list]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  function koSeedSlots(ids) {
    // standard bracket order: 1v8, 4v5, 2v7, 3v6 (so seeds 1 and 2 can only meet in the final)
    let order = [1]
    while (order.length < ids.length) {
      const n = order.length * 2
      order = order.flatMap(s => [s, n + 1 - s])
    }
    return order.map(s => ids[s - 1])
  }

  async function generateKnockoutBracket(seedIds) {
    const seeded = Array.isArray(seedIds)
    if (!activeSessionId) return setKoMsg("Select a tournament session first.")
    const validSizes = [32, 16, 8, 4, 2]
    const bracketSize = seeded ? seedIds.length : (validSizes.includes(Number(koSize)) ? Number(koSize) : 16)
    if (seeded && !validSizes.includes(bracketSize)) return setKoMsg("Qualifier count must be 2, 4, 8, 16 or 32.")
    if (!seeded && players.length !== bracketSize) {
      return setKoMsg(`This bracket needs exactly ${bracketSize} entrants; this session has ${players.length}.`)
    }
    if (matches.some(m => m.stage === "knockout") && !confirm("Replace existing knockout bracket fixtures?")) return
    setKoMsg("Generating bracket...")
    try {
      const del = await supabase.from("matches").delete().eq("session_id", activeSessionId).eq("stage", "knockout")
      if (del.error) throw del.error
      const rounds = getKoRoundSequence(bracketSize)
      const slots = seeded ? koSeedSlots(seedIds) : players.map(p => p.id)
      const remaining = matches.filter(m => m.stage !== "knockout")
      let mdCursor = remaining.length ? Math.max(...remaining.map(m => Number(m.matchday) || 0)) + 1 : 1
      const inserts = []

      rounds.forEach((roundName, rIdx) => {
        const tieCount = bracketSize / Math.pow(2, rIdx + 1)
        const legs = legsByRound[roundName] === 2 ? 2 : 1
        for (let t = 0; t < tieCount; t++) {
          const first = rIdx === 0 ? slots[t * 2] : null
          const second = rIdx === 0 ? slots[t * 2 + 1] : null
          for (let leg = 1; leg <= legs; leg++) {
            inserts.push({
              session_id: activeSessionId,
              home_id: leg === 1 ? first : second,
              away_id: leg === 1 ? second : first,
              matchday: mdCursor + leg - 1,
              leg,
              slot: t + 1,
              tie_legs: legs,
              stage: "knockout",
              round: roundName,
              status: "scheduled",
              home_score: null,
              away_score: null,
              home_pens: null,
              away_pens: null,
            })
          }
        }
        mdCursor += legs
      })

      const { error } = await supabase.from("matches").insert(inserts)
      if (error) throw error
      setKoMsg(`Created ${bracketSize}-team (${rounds[0]}) knockout bracket.`)
      await load()
    } catch (e) {
      setKoMsg(e.message || "Could not create knockout bracket.")
    }
  }

  function parseEntrantsLocally(raw) {
    return raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map((line, i) => {
        const urlMatch = line.match(/https?:\/\/\S+/i)
        const crestUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, "") : ""
        const withoutUrl = crestUrl ? line.replace(urlMatch[0], "").trim() : line
        const parts = withoutUrl.split(/\s*(?:\||-|–|—|,|\/|\(|\))\s*/).map(s => s.trim()).filter(Boolean)
        return {
          id: `draft-${Date.now()}-${i}`,
          name: parts[0] || `Player ${i + 1}`,
          club_name: parts[1] || "",
          crest_url: crestUrl,
        }
      })
  }

  async function handleParseEntrantsWithAi() {
    if (!entrantRawText.trim()) return setEntrantMsg("Paste entrant sign-ups first.")
    if (activeSessionFormat === "groups_teams" && sessionGroups.length === 0) return setEntrantMsg("Save the teams first (box above), then parse players.")
    const split = activeSessionFormat === "groups_teams" ? splitTeamHeadings(entrantRawText) : { text: entrantRawText, lines: [] }
    const textToParse = split.text
    if (!textToParse.trim()) return setEntrantMsg("No player lines found, only team names.")
    const teamForName = (name) => {
      const n = String(name || "").trim().toLowerCase()
      if (!n) return ""
      const hit = split.lines.find(l => l.text.toLowerCase().includes(n))
      return hit ? hit.groupId : ""
    }
    setEntrantBusy(true)
    setEntrantMsg("Parsing entrants...")
    try {
      const { data, error } = await supabase.functions.invoke("parse-entrants", {
        body: { text: textToParse },
      })
      if (!error && Array.isArray(data?.entrants) && data.entrants.length > 0) {
        setParsedEntrants(
          data.entrants.map((item, i) => ({
            id: `ai-${Date.now()}-${i}`,
            name: String(item.name || item.player_name || "").trim(),
            club_name: String(item.club_name || item.club || item.team || "").trim(),
            crest_url: String(item.crest_url || item.crest || item.logo_url || "").trim() || findPresetCrestByClub(item.club_name || item.club || item.team || ""),
            group_id: activeSessionFormat === "groups_teams" ? teamForName(item.name || item.player_name) : "",
          })).filter(x => x.name)
        )
        setEntrantMsg(`AI parsed ${data.entrants.length} entrants. Review & add to tournament.`)
      } else {
        const localRows = parseEntrantsLocally(textToParse).map((r, i) => ({ ...r, group_id: split.lines[i]?.groupId || "" }))
        setParsedEntrants(localRows)
        setEntrantMsg(`Parsed ${localRows.length} entrants. Check names, clubs & crest URLs before adding.`)
      }
    } catch {
      const localRows = parseEntrantsLocally(textToParse).map((r, i) => ({ ...r, group_id: split.lines[i]?.groupId || "" }))
      setParsedEntrants(localRows)
      setEntrantMsg(`Parsed ${localRows.length} entrants locally. Review & add to tournament.`)
    } finally {
      setEntrantBusy(false)
    }
  }

  async function handleAddParsedEntrants() {
    const cleanRows = parsedEntrants.filter(r => String(r.name || "").trim())
    if (cleanRows.length === 0) return setEntrantMsg("No valid entrant rows to add.")
    if (activeSessionFormat === "groups_teams") {
      if (sessionGroups.length === 0) return setEntrantMsg("Save the teams first.")
      const missing = cleanRows.filter(r => !r.group_id)
      if (missing.length > 0) return setEntrantMsg(`${missing.length} player(s) have no team. Pick a team for each red row.`)
    }
    setEntrantBusy(true)
    try {
      if (!activeSessionId) throw new Error("Select a tournament session first.")
      const exist = await supabase.from("players").select("name,seat").eq("session_id", activeSessionId)
      if (exist.error) throw exist.error
      const have = new Set((exist.data || []).map(p => String(p.name || "").trim().toLowerCase()))
      const fresh = cleanRows.filter(r => !have.has(r.name.trim().toLowerCase()))
      if (fresh.length === 0) { setEntrantMsg("These entrants are already in this session."); return }
      const startSeat = (exist.data || []).reduce((max, p) => Math.max(max, Number(p.seat) || 0), 0) + 1
      let rowsToInsert = fresh.map((r, idx) => ({
        name: r.name.trim(),
        club_name: (r.club_name || "").trim() || null,
        crest_url: (r.crest_url || "").trim() || findPresetCrestByClub(r.club_name) || null,
        seat: startSeat + idx,
        ...(activeSessionId ? { session_id: activeSessionId } : {}),
        ...(activeSessionFormat === "groups_teams" ? { group_id: sessionGroups.find(g => String(g.id) === String(r.group_id))?.id } : {}),
      }))
      if (activeSessionFormat === "groups_teams" && rowsToInsert.some(r => !r.group_id)) throw new Error("A team could not be matched. Reload and try again.")

      // Retry by stripping any column name that Supabase reports missing in the schema cache
      for (let attempt = 0; attempt < 6; attempt++) {
        const { error } = await supabase.from("players").insert(rowsToInsert)
        if (!error) break
        const msg = String(error.message || "")
        const missingColMatch = msg.match(/Could not find the '([^']+)' column of 'players'/i)
        if (missingColMatch && missingColMatch[1]) {
          const badCol = missingColMatch[1]
          if (badCol === "group_id") throw error
          if (badCol === "club_name") {
            rowsToInsert = rowsToInsert.map(({ club_name, ...rest }) => ({ ...rest, ...(club_name ? { club: club_name } : {}) }))
          } else {
            rowsToInsert = rowsToInsert.map(({ [badCol]: _removed, ...rest }) => rest)
          }
          continue
        }
        if (attempt === 0 && rowsToInsert[0] && "club_name" in rowsToInsert[0]) {
          rowsToInsert = rowsToInsert.map(({ club_name, ...rest }) => ({
            ...rest,
            ...(club_name ? { club: club_name } : {}),
          }))
          continue
        }
        throw error
      }

      setParsedEntrants([])
      setEntrantRawText("")
      setEntrantMsg(`Added ${rowsToInsert.length} entrants to the tournament.`)
      await load()
    } catch (e) {
      setEntrantMsg(e.message || "Could not save entrants.")
    } finally {
      setEntrantBusy(false)
    }
  }

  function shuffleArray(list) {
    const arr = [...list]
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }

  const PROTECTED_MATCHDAYS = 3

  function pairKey(aId, bId) {
    const x = Number(aId)
    const y = Number(bId)
    return x < y ? `${x}-${y}` : `${y}-${x}`
  }

  function buildRandomizedReplayFixtures(playerList, replays, existingProtectedMatches = [], protectedDays = PROTECTED_MATCHDAYS) {
    const validPlayers = shuffleArray(playerList || [])
    if (validPlayers.length < 2) return []

    const cycles = Math.max(1, Math.min(3, Number(replays) || 1))
    const working = validPlayers.length % 2 === 0 ? [...validPlayers] : [...validPlayers, null]
    const half = working.length / 2
    const roundsPerCycle = working.length - 1

    const protectedRows = (existingProtectedMatches || []).filter(
      (m) => Number(m.matchday) >= 1 && Number(m.matchday) <= PROTECTED_MATCHDAYS
    )

    const scheduledPairCount = new Map()
    const usedHomeOrientations = new Map()

    for (const m of protectedRows) {
      const key = pairKey(m.home_id, m.away_id)
      scheduledPairCount.set(key, (scheduledPairCount.get(key) || 0) + 1)
      if (!usedHomeOrientations.has(key)) usedHomeOrientations.set(key, new Set())
      usedHomeOrientations.get(key).add(`${m.home_id}->${m.away_id}`)
    }

    const allPairs = []
    for (let i = 0; i < validPlayers.length; i++) {
      for (let j = i + 1; j < validPlayers.length; j++) {
        allPairs.push([validPlayers[i], validPlayers[j]])
      }
    }

    function createCycleRounds() {
      const rotation = [...working]
      const rounds = []
      for (let r = 0; r < roundsPerCycle; r++) {
        const pairs = []
        for (let i = 0; i < half; i++) {
          const a = rotation[i]
          const b = rotation[rotation.length - 1 - i]
          if (a && b) pairs.push([a, b])
        }
        rounds.push(shuffleArray(pairs))
        const fixed = rotation[0]
        const tail = rotation.slice(1)
        tail.unshift(tail.pop())
        rotation.splice(0, rotation.length, fixed, ...tail)
      }
      return shuffleArray(rounds)
    }

    const rows = []
    let matchdayCounter = protectedDays + 1

    for (let rep = 1; rep <= cycles; rep++) {
      const orderedRounds = createCycleRounds()
      const usedInLeg = new Set()

      for (const roundPairs of orderedRounds) {
        const shuffledPairs = shuffleArray(roundPairs)
        const activePlayersInRound = new Set()
        const selectedForRound = []

        for (const [p1, p2] of shuffledPairs) {
          const key = pairKey(p1.id, p2.id)
          const countSoFar = scheduledPairCount.get(key) || 0
          if (usedInLeg.has(key) || countSoFar >= cycles) continue
          if (activePlayersInRound.has(p1.id) || activePlayersInRound.has(p2.id)) continue

          selectedForRound.push([p1, p2])
          usedInLeg.add(key)
          activePlayersInRound.add(p1.id)
          activePlayersInRound.add(p2.id)
        }

        const targetPerRound = Math.floor(validPlayers.length / 2)
        if (selectedForRound.length < targetPerRound) {
          for (const [p1, p2] of shuffleArray([...allPairs])) {
            if (selectedForRound.length >= targetPerRound) break
            const key = pairKey(p1.id, p2.id)
            const countSoFar = scheduledPairCount.get(key) || 0
            if (usedInLeg.has(key) || countSoFar >= cycles) continue
            if (activePlayersInRound.has(p1.id) || activePlayersInRound.has(p2.id)) continue

            selectedForRound.push([p1, p2])
            usedInLeg.add(key)
            activePlayersInRound.add(p1.id)
            activePlayersInRound.add(p2.id)
          }
        }

        for (const [p1, p2] of selectedForRound) {
          const key = pairKey(p1.id, p2.id)
          const countSoFar = scheduledPairCount.get(key) || 0
          const prevDirs = usedHomeOrientations.get(key) || new Set()
          const dirA = `${p1.id}->${p2.id}`
          const dirB = `${p2.id}->${p1.id}`

          let home = p1
          let away = p2

          if (rep % 2 === 0) {
            if (!prevDirs.has(dirB) && prevDirs.has(dirA)) {
              home = p2
              away = p1
            } else if (prevDirs.has(dirB) && !prevDirs.has(dirA)) {
              home = p1
              away = p2
            } else {
              const swap = Math.random() < 0.5
              home = swap ? p2 : p1
              away = swap ? p1 : p2
            }
          } else {
            const swap = Math.random() < 0.5
            home = swap ? p2 : p1
            away = swap ? p1 : p2
          }

          const chosenDir = `${home.id}->${away.id}`
          if (!usedHomeOrientations.has(key)) usedHomeOrientations.set(key, new Set())
          usedHomeOrientations.get(key).add(chosenDir)
          scheduledPairCount.set(key, countSoFar + 1)

          rows.push({
            home_id: home.id,
            away_id: away.id,
            matchday: matchdayCounter,
            leg: rep,
            stage: "league",
            status: "scheduled",
            home_score: null,
            away_score: null,
            home_pens: null,
            away_pens: null,
          })
        }

        matchdayCounter += 1
      }
    }

    return rows
  }

  async function applyLegs() {
    const n = players.length
    if (!activeSessionId) return setFixMsg("Select a tournament session first.")
    if (n < 2) return setFixMsg("Need at least 2 players to generate matchdays.")
    const count = Math.max(1, Math.min(3, Number(replayCount) || Number(legs) || 1))

    const protectedLeagueMatches = matches.filter(
      (m) => m.stage === "league" && Number(m.matchday) <= PROTECTED_MATCHDAYS
    )
    const protectedDays = protectedLeagueMatches.length
      ? Math.min(PROTECTED_MATCHDAYS, Math.max(...protectedLeagueMatches.map((m) => Number(m.matchday) || 0)))
      : 0
    const replaceableCount = matches.filter(
      (m) => m.stage === "league" && Number(m.matchday) > protectedDays
    ).length

    const baseRounds = n % 2 === 0 ? n - 1 : n
    const totalMatchdays = baseRounds * count

    if (
      !confirm(
        (protectedDays > 0
          ? `Preserve Matchdays 1–${protectedDays} (${protectedLeagueMatches.length} fixtures) and regenerate Matchday ${protectedDays + 1}–${totalMatchdays} (${count}x replay; replacing ${replaceableCount} later league matches)? Continue?`
          : `Generate Matchdays 1–${totalMatchdays} (${count}x replay; replacing ${replaceableCount} existing league matches)? Continue?`)
      )
    ) {
      return
    }

    setBusy(true)
    try {
      let delQuery = supabase
        .from("matches")
        .delete()
        .eq("stage", "league")
        .gt("matchday", protectedDays)

      if (activeSessionId) {
        delQuery = delQuery.eq("session_id", activeSessionId)
      }

      const { error: delErr } = await delQuery
      if (delErr) throw delErr

      let generated = buildRandomizedReplayFixtures(players, count, protectedLeagueMatches, protectedDays).map(
        (row) => ({
          ...row,
          ...(activeSessionId ? { session_id: activeSessionId } : {}),
        })
      )

      let insErr = null
      for (let attempt = 0; attempt < 5; attempt++) {
        const res = await supabase.from("matches").insert(generated)
        insErr = res.error
        if (!insErr) break
        const mStr = String(insErr.message || "")
        const badMatch = mStr.match(/Could not find the '([^']+)' column of 'matches'/i)
        if (badMatch && badMatch[1]) {
          const badCol = badMatch[1]
          generated = generated.map(({ [badCol]: _removed, ...rest }) => rest)
          continue
        }
        break
      }
      if (insErr) throw insErr

      setLegs(count)
      setFixMsg(
        `${protectedDays > 0 ? `Preserved Matchdays 1–${protectedDays} and generated` : "Generated"} ${generated.length} fixtures for Matchdays ${protectedDays + 1}–${totalMatchdays} (${count}x replay).`
      )
      await load()
    } catch (e) {
      setFixMsg(e.message || "Failed to generate randomized matchdays.")
    } finally {
      setBusy(false)
    }
  }

  function exportSessionSnapshot(format = "json") {
    const activeSess = sessions.find(s => s.id === activeSessionId) || null
    const snapshot = {
      exportedAt: new Date().toISOString(),
      activeSession: activeSess,
      sessions,
      players,
      matches,
    }
    if (format === "csv") {
      const playerMap = Object.fromEntries((players || []).map(p => [String(p.id), p.name || p.club_name || p.id]))
      const esc = v => `"${String(v ?? "").replace(/"/g, '""')}"`
      const headers = ["match_id", "stage", "leg", "matchday", "home", "away", "home_score", "away_score", "home_pens", "away_pens", "status"]
      const lines = [
        headers.join(","),
        ...(matches || []).map(m => [
          m.id,
          m.stage,
          m.leg,
          m.matchday,
          playerMap[String(m.home_id)] ?? m.home_id,
          playerMap[String(m.away_id)] ?? m.away_id,
          m.home_score,
          m.away_score,
          m.home_pens,
          m.away_pens,
          m.status,
        ].map(esc).join(",")),
      ]
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `efootball-matches-${Date.now()}.csv`
      a.click()
      URL.revokeObjectURL(url)
      setSessionMsg(`Exported ${(matches || []).length} matches as CSV.`)
      return
    }
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `efootball-snapshot-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
    setSessionMsg(`Exported snapshot (${(players || []).length} entrants, ${(matches || []).length} matches).`)
  }

  async function handleWipeTournamentSession() {
    if (!activeSessionId) return setWipeMsg("Select a tournament session first.")
    if (wipeConfirmText.trim().toUpperCase() !== "WIPE") {
      return setWipeMsg("Type WIPE in the confirmation box to clear this tournament session.")
    }
    const label = activeSessionObj?.name || "this session"
    if (!confirm('This permanently deletes the matches and ratings' + (wipeIncludePlayers ? ' and players' : '') + ' of "' + label + '" only. Other sessions are not touched. Continue?')) return
    setWipeBusy(true)
    setWipeMsg('Wiping "' + label + '"...')
    try {
      const sid = activeSessionId
      const r1 = await supabase.from("player_ratings").delete().eq("session_id", sid)
      if (r1.error) throw r1.error
      const r2 = await supabase.from("matches").delete().eq("session_id", sid)
      if (r2.error) throw r2.error
      if (wipeIncludePlayers) {
        const r3 = await supabase.from("players").delete().eq("session_id", sid)
        if (r3.error) throw r3.error
      }
      setWipeConfirmText("")
      setWipeMsg('"' + label + '" wiped. Other sessions were not touched.')
      await load()
    } catch (e) {
      setWipeMsg(e.message || "Failed to wipe tournament session.")
    } finally {
      setWipeBusy(false)
    }
  }

  function setTeamFromPicker(side, selectedVal) {
    const isHome = side === 'home'
    const setTeam = isHome ? setHomeTeamName : setAwayTeamName
    const setCustom = isHome ? setHomeCustomTeam : setAwayCustomTeam
    if (selectedVal === '__CUSTOM__') {
      setCustom(true)
      setTeam('')
    } else {
      setCustom(false)
      setTeam(selectedVal)
    }
  }

  function pickRatingMatch(id) {
    setRatingMatchId(id)
    const m = matches.find(x => x.id === Number(id))
    if (m) {
      const hName = name(m.home_id)
      const aName = name(m.away_id)
      setHomeCustomTeam(false)
      setAwayCustomTeam(false)
      setHomeTeamName(hName)
      setAwayTeamName(aName)
    }
  }

  function onSelectRatingFiles(side, fileList) {
    const chosen = Array.from(fileList || [])
    if (chosen.length > MAX_RATING_PHOTOS) {
      setRatingMsg(`Up to ${MAX_RATING_PHOTOS} screenshots allowed per side; taking the first ${MAX_RATING_PHOTOS}.`)
    }
    const capped = chosen.slice(0, MAX_RATING_PHOTOS)
    if (side === 'home') setHomeFiles(capped)
    else setAwayFiles(capped)
  }

  async function extractSideRatings(side) {
    const targetFiles = side === 'home' ? homeFiles : awayFiles
    const expectedTeam = (side === 'home' ? homeTeamName : awayTeamName).trim()
    if (!targetFiles.length) {
      return setRatingMsg(`Select 1 to ${MAX_RATING_PHOTOS} ${side.toUpperCase()} ratings screenshots first.`)
    }

    setRatingBusy(true)
    let accumulated = []
    let detectedTeam = ''
    let totalExtractedCount = 0

    try {
      for (let i = 0; i < targetFiles.length; i++) {
        setRatingMsg(`Reading ${side.toUpperCase()} screenshot ${i + 1} of ${targetFiles.length}...`)
        const { data, error } = await supabase.functions.invoke('read-ratings', {
          body: { image: await toBase64(targetFiles[i]), mimeType: 'image/jpeg' }
        })
        if (error) {
          const body = await error.context?.json?.().catch(() => null)
          throw new Error(body?.error || body?.message || error.message)
        }
        if (!data?.valid || !Array.isArray(data.players)) {
          throw new Error(`Screenshot ${i + 1} is not a valid player ratings screen.`)
        }
        if (!detectedTeam && data.team_name) detectedTeam = String(data.team_name).trim()
        totalExtractedCount += data.players.length
        accumulated = mergeExtractedPlayers(accumulated, data.players)
      }

      if (!accumulated.length) {
        throw new Error('Could not read any player ratings from the selected screenshots.')
      }

      if (side === 'home') {
        if (!homeTeamName.trim() && detectedTeam) setHomeTeamName(detectedTeam)
        setHomeRows(accumulated)
      } else {
        if (!awayTeamName.trim() && detectedTeam) setAwayTeamName(detectedTeam)
        setAwayRows(accumulated)
      }

      const teamLabel = expectedTeam || detectedTeam || side.toUpperCase()
      setRatingMsg(
        `Processed ${targetFiles.length} ${side.toUpperCase()} screenshot(s) (${totalExtractedCount} readings → ${accumulated.length} unique players for ${teamLabel}). Review and save.`
      )
    } catch (e) {
      setRatingMsg(e.message)
    }
    setRatingBusy(false)
  }

  function addRatingRow(side) {
    const blank = { player_name: '', rating: '6.5', starter: false }
    if (side === 'home') setHomeRows(prev => [...prev, blank])
    else setAwayRows(prev => [...prev, blank])
  }

  function editRatingRow(side, idx, field, val) {
    const setter = side === 'home' ? setHomeRows : setAwayRows
    setter(prev => prev.map((row, i) => i === idx ? { ...row, [field]: val } : row))
  }

  function removeRatingRow(side, idx) {
    const setter = side === 'home' ? setHomeRows : setAwayRows
    setter(prev => prev.filter((_, i) => i !== idx))
  }

  async function saveSideRatings(side) {
    const teamLabel = (side === 'home' ? homeTeamName : awayTeamName).trim()
    const rows = side === 'home' ? homeRows : awayRows
    if (!teamLabel) return setRatingMsg(`Pick or enter the ${side.toUpperCase()} team first.`)

    const validRows = rows
      .map(r => ({
        match_id: ratingMatchId ? Number(ratingMatchId) : null,
        side,
        team_name: teamLabel,
        player_name: String(r.player_name || '').trim(),
        rating: Number(r.rating),
        starter: Boolean(r.starter),
        session_id: activeSessionId,
      }))
      .filter(r => r.player_name && Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 10)

    if (!validRows.length) {
      return setRatingMsg(`Add at least one valid player name and rating (1.0–10.0) for ${teamLabel}.`)
    }

    setRatingBusy(true)
    setRatingMsg(`Saving ${validRows.length} ratings for ${teamLabel}...`)
    try {
      if (ratingMatchId) {
        const { error: delErr } = await supabase
          .from('player_ratings')
          .delete()
          .eq('match_id', Number(ratingMatchId))
          .eq('side', side)
        if (delErr) throw delErr
      }

      const { error: insErr } = await supabase
        .from('player_ratings')
        .insert(validRows)
      if (insErr) throw insErr

      setRatingMsg(`Saved ${validRows.length} player ratings under team "${teamLabel}" (${side.toUpperCase()}).`)
      if (side === 'home') { setHomeRows([]); setHomeFiles([]) }
      else { setAwayRows([]); setAwayFiles([]) }
    } catch (e) {
      setRatingMsg(e.message)
    }
    setRatingBusy(false)
  }

  const legsChooser = size => (
    <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
      <label className="admin-label">Matches per tie</label>
      {getKoRoundSequence(size).map(r => (
        <div className="admin-toggle admin-legs" key={r}>
          <span>{ROUND_NAMES[r]}</span>
          {[1, 2].map(n => (
            <button key={n} type="button" className={`alt ${(legsByRound[r] || 1) === n ? 'is-on' : ''}`}
              onClick={() => setLegsByRound(v => ({ ...v, [r]: n }))}>
              {n === 1 ? '1 match' : 'Home & away'}
            </button>
          ))}
        </div>
      ))}
    </div>
  )

  const poss = Number(form.h.possession || 0) + Number(form.a.possession || 0)
  const formatStatLabel = (k) =>
    k
      .replaceAll("_", " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  const field = (key, sideLabel) => (
    <input
      type="number"
      inputMode="numeric"
      aria-label={`${sideLabel} ${key}`}
      className="admin-stat-input"
      value={form[key] ?? ""}
      onChange={e => setForm({ ...form, [key]: e.target.value })}
    />
  )
  const stat = (side, k, sideLabel) => (
    <input
      type="number"
      inputMode="numeric"
      aria-label={`${sideLabel} ${formatStatLabel(k)}`}
      className="admin-stat-input"
      value={form[side][k] ?? ""}
      onChange={e => setForm({ ...form, [side]: { ...form[side], [k]: num(e.target.value) } })}
    />
  )

  const renderRatingsSide = (
    side,
    label,
    teamVal,
    setTeamVal,
    isCustom,
    filesVal,
    setFilesVal,
    rows
  ) => {
    const matchesList = players.some(p => p.name === teamVal)
    const selectValue = isCustom ? '__CUSTOM__' : (matchesList ? teamVal : '')

    return (
      <div className="admin-subcard">
        <div className="admin-subcard-head">
          <h3>{label} Team Ratings</h3>
          <span className="admin-side-tag">{side.toUpperCase()}</span>
        </div>

        <label className="admin-label">Pick {label} Team from Tournament Players</label>
        <AdminPillSelect
          value={selectValue}
          onChange={val => setTeamFromPicker(side, val)}
          placeholder={`Select ${label.toLowerCase()} player/team...`}
          menuZIndex={130}
          options={[
            { value: "", label: `Select ${label.toLowerCase()} player/team...`, badge: side.toUpperCase() },
            ...players.map(p => ({ value: p.name, label: p.name, badge: "PLAYER" })),
            { value: "__CUSTOM__", label: "Other / Type custom name...", badge: "CUSTOM" },
          ]}
        />

        {isCustom && (
          <input
            type="text"
            className="admin-text-input"
            placeholder={`Custom ${label.toLowerCase()} team name`}
            value={teamVal}
            onChange={e => setTeamVal(e.target.value)}
          />
        )}

        <label className="admin-label">Upload {label} Ratings Screenshots (up to {MAX_RATING_PHOTOS} photos)</label>
        <div className="admin-file-box">
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={e => onSelectRatingFiles(side, e.target.files)}
          />
          {filesVal.length > 0 && (
            <div className="admin-file-meta">
              <span>Selected ({filesVal.length}/{MAX_RATING_PHOTOS}): {filesVal.map(f => f.name).join(', ')}</span>
              <button type="button" className="admin-btn-ghost" onClick={() => setFilesVal([])}>Clear files</button>
            </div>
          )}
        </div>

        <div className="admin-btn-row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="admin-btn-primary"
            disabled={!filesVal.length || ratingBusy}
            onClick={() => extractSideRatings(side)}
          >
            Read {label} Ratings ({filesVal.length || 0} {filesVal.length === 1 ? 'photo' : 'photos'})
          </button>
        </div>

        {rows.length > 0 && (
          <div className="admin-ratings-editor">
            <div className="admin-ratings-summary">
              <b>{rows.length}</b> player{rows.length === 1 ? '' : 's'} ready to save for <b>{teamVal || label}</b>
            </div>
            {rows.map((r, idx) => (
              <div className="admin-rating-row" key={idx}>
                <input
                  type="text"
                  placeholder="Player name"
                  value={r.player_name}
                  onChange={e => editRatingRow(side, idx, 'player_name', e.target.value)}
                />
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="10"
                  className="admin-rating-score"
                  value={r.rating}
                  onChange={e => editRatingRow(side, idx, 'rating', e.target.value)}
                />
                <label className="admin-xi-toggle">
                  <input
                    type="checkbox"
                    checked={r.starter}
                    onChange={e => editRatingRow(side, idx, 'starter', e.target.checked)}
                  />
                  <span>XI</span>
                </label>
                <button type="button" className="admin-btn-icon" onClick={() => removeRatingRow(side, idx)} title="Remove">
                  ×
                </button>
              </div>
            ))}
            <div className="admin-btn-row" style={{ marginTop: 8 }}>
              <button type="button" className="admin-btn-ghost" onClick={() => addRatingRow(side)}>
                + Add player / sub
              </button>
              <button type="button" className="admin-btn-primary" disabled={ratingBusy} onClick={() => saveSideRatings(side)}>
                Save {rows.length} {label} Ratings ({teamVal || side})
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  const announcementSection = (
    <section className="admin-card">
      <div className="admin-card-head">
        <h2>Important League Announcement</h2>
        {activeAnn && <span className="admin-pill-active">Active</span>}
      </div>
      <p className="muted">
        Publish a time-scheduled league notice just below the hero banner, or take it down immediately when done.
      </p>
      <form onSubmit={publishAnnouncement} className="admin-ann-form">
        <label className="admin-label">Announcement Message</label>
        <textarea
          rows={3}
          className="admin-textarea"
          placeholder="Write an important message for players..."
          value={annMessage}
          onChange={(e) => setAnnMessage(e.target.value)}
        />
        <div className="admin-ann-controls">
          <label className="admin-inline-label">
            Duration (hours)
            <input
              type="number"
              step="0.5"
              min="0.5"
              className="admin-num-input"
              value={annHours}
              onChange={(e) => setAnnHours(e.target.value)}
            />
          </label>
          <div className="admin-btn-row">
            <button type="submit" className="admin-btn-primary">Publish Announcement</button>
            {activeAnn && (
              <button type="button" className="admin-btn-danger" onClick={takeDownAnnouncement}>
                Take Down Now
              </button>
            )}
          </div>
        </div>
        {annStatus && <p className="admin-status-msg">{annStatus}</p>}
      </form>
    </section>
  )


  if (!session) {
    return (
      <main className="admin-shell">
        <section className="admin-card" style={{ maxWidth: 440, margin: "40px auto" }}>
          <h1>Admin Login</h1>
          <p className="muted">Sign in to access Tournament Creation, Session Management, and Announcements.</p>
          <label className="admin-label">Email</label>
          <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
          <label className="admin-label">Password</label>
          <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" className="admin-btn-primary" onClick={login} style={{ marginTop: 12 }}>Log in</button>
          {msg && <p className="warn" style={{ marginTop: 10 }}>{msg}</p>}
        </section>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <section className="admin-card" style={{ borderRadius: 10 }}>
        <div className="admin-card-head">
          <h2>Admin Workspace</h2>
          <span className="admin-side-tag" style={{ borderRadius: 6 }}>
            {activeSessionObj?.name || "SESSION"} · {formatLabel(activeSessionFormat)}
          </span>
        </div>
        <div className="admin-tabs" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, marginTop: 12 }}>
          <button
            type="button"
            className={`admin-tab${adminArea === "create" ? " is-active" : ""}`}
            style={{ borderRadius: 8, background: (adminArea === "create") ? "#e3e5e8" : "rgba(255,255,255,0.06)", color: (adminArea === "create") ? "#181a1e" : "#f9fafb", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 14px", fontWeight: 600 }}
            onClick={() => {
              setOpenedSessionId(null);
              setAdminArea("create");
            }}
          >
            Tournament Creation
          </button>
          <button
            type="button"
            className={`admin-tab${adminArea === "sessions" ? " is-active" : ""}`}
            style={{ borderRadius: 8, background: (adminArea === "sessions") ? "#e3e5e8" : "rgba(255,255,255,0.06)", color: (adminArea === "sessions") ? "#181a1e" : "#f9fafb", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 14px", fontWeight: 600 }}
            onClick={() => {
              setOpenedSessionId(null);
              setAdminArea("sessions");
            }}
          >
            Session Management
          </button>
          <button
            type="button"
            className={`admin-tab${adminArea === "announcements" ? " is-active" : ""}`}
            style={{ borderRadius: 8, background: (adminArea === "announcements") ? "#e3e5e8" : "rgba(255,255,255,0.06)", color: (adminArea === "announcements") ? "#181a1e" : "#f9fafb", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 14px", fontWeight: 600 }}
            onClick={() => {
              setOpenedSessionId(null);
              setAdminArea("announcements");
            }}
          >
            Announcements
          </button>
        </div>
        <button type="button" className="admin-btn-danger" style={{ justifySelf: "end" }} onClick={() => supabase.auth.signOut()}>Log out</button>
      </section>

      {adminArea === "create" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>Sessions Dashboard</h2>
              <span className="admin-side-tag">{activeSessionObj?.name || "SESSION"}</span>
            </div>
            <p className="muted">Choose a session to scope match result posting, ratings, and rounds, or create a new tournament with modular features.</p>
            <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
              {sessions.map(s => {
                const isCurr = s.id === activeSessionId;
                const activeMods = [
                  s.modules?.entrants ? "Entrants" : null,
                  s.isGroups ? `${s.groupCount} groups ${s.replays || 1}x` : (s.modules?.league ? `League ${s.replays || 1}x` : null),
                  s.modules?.knockout ? `KO ${s.koSize || 16}` : null,
                ].filter(Boolean).join(" · ");
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSession(s.id)}
                    className={`admin-btn-row admin-session-row${isCurr ? " is-current" : ""}`}
                    style={{
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: isCurr ? "1px solid #e3e5e8" : "1px solid var(--a-rule, rgba(255,255,255,0.14))",
                      background: isCurr ? "rgba(227, 229, 232,0.12)" : "rgba(255,255,255,0.03)",
                      textAlign: "left",
                      width: "100%",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{s.name}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{activeMods || "Standard Session"}</div>
                    </div>
                    <span className="admin-side-tag">{isCurr ? "ACTIVE" : "OPEN"}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.1)" }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Create New Tournament Session</h3>
              <input
                type="text"
                className="admin-input"
                placeholder="New tournament name (e.g. Winter Cup 2026)"
                value={newTourneyName}
                onChange={e => setNewTourneyName(e.target.value)}
              />
              <div style={{ marginTop: 10 }}>
                <label className="admin-label">Tournament Style</label>
                <AdminPillSelect
                  value={newStyle}
                  onChange={val => setNewStyle(val)}
                  placeholder="Select style"
                  menuZIndex={139}
                  options={[
                    { value: "league", label: "League only", badge: "LG" },
                    { value: "league_ko", label: "League + Knockout stage", badge: "LK" },
                    { value: "knockout", label: "Knockout only", badge: "KO" },
                    { value: "groups_teams", label: "Team groups + Knockout (groups never play each other)", badge: "TG" },
                    { value: "groups_classic", label: "Classic group draw + Knockout", badge: "GR" },
                  ]}
                />
              </div>
              {(newStyle === "league" || newStyle === "league_ko") && (
                <div style={{ marginTop: 10 }}>
                  <label className="admin-label">League Replays (1x, 2x, or 3x)</label>
                  <AdminPillSelect
                    value={modReplays}
                    onChange={val => setModReplays(Number(val))}
                    placeholder="Select replays"
                    menuZIndex={138}
                    options={[1, 2, 3].map(n => ({ value: n, label: `${n}x Replays`, badge: `${n}X` }))}
                  />
                </div>
              )}
              {(newStyle === "groups_teams" || newStyle === "groups_classic") && (
                <>
                  <div style={{ marginTop: 10 }}>
                    <label className="admin-label">Group Stage Meetings (1x or 2x)</label>
                    <AdminPillSelect
                      value={modReplays > 2 ? 1 : modReplays}
                      onChange={val => setModReplays(Number(val))}
                      placeholder="Select meetings"
                      menuZIndex={138}
                      options={[1, 2].map(n => ({ value: n, label: n === 1 ? "1x (play once)" : "2x (home and away)", badge: `${n}X` }))}
                    />
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <label className="admin-label">{newStyle === "groups_teams" ? "Number of Teams (groups)" : "Number of Groups"}</label>
                    <AdminPillSelect
                      value={newStyle === "groups_teams" && modGroupCount === "auto" ? 4 : modGroupCount}
                      onChange={val => setModGroupCount(val === "auto" ? "auto" : Number(val))}
                      placeholder="Select count"
                      menuZIndex={137}
                      options={[
                        ...(newStyle === "groups_classic" ? [{ value: "auto", label: "Auto (about 4 per group)", badge: "AUTO" }] : []),
                        ...Array.from({ length: 15 }, (_, i) => i + 2).map(n => ({ value: n, label: `${n} ${newStyle === "groups_teams" ? "teams" : "groups"}`, badge: String(n) })),
                      ]}
                    />
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <label className="admin-label">Qualifiers per {newStyle === "groups_teams" ? "Team" : "Group"}</label>
                    <AdminPillSelect
                      value={modGroupQuals}
                      onChange={val => setModGroupQuals(val === "auto" ? "auto" : Number(val))}
                      placeholder="Select qualifiers"
                      menuZIndex={136}
                      options={[
                        { value: "auto", label: "Auto (best fit for the players)", badge: "AUTO" },
                        ...[1, 2].map(n => ({ value: n, label: `Top ${n}`, badge: `T${n}` })),
                      ]}
                    />
                  </div>
                  {(() => {
                    const autoG = newStyle === "groups_classic" && modGroupCount === "auto";
                    const autoQ = modGroupQuals === "auto";
                    if (autoG || autoQ) {
                      return (
                        <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>
                          Auto: {autoG ? "the number of groups is worked out from the players you add (about 4 per group)" : ""}
                          {autoG && autoQ ? ", and " : ""}
                          {autoQ ? "the qualifiers and knockout size are chosen to fit the number of players" : ""}.
                          You apply it in the Groups screen, before the draw.
                        </p>
                      );
                    }
                    const q = (modGroupCount === "auto" ? 4 : Number(modGroupCount)) * Number(modGroupQuals);
                    const size = koSizeForQualifiers(q);
                    return (
                      <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>
                        {size
                          ? `${q} qualifiers → knockout of ${size}${size > q ? ` (spare ${size - q} place${size - q === 1 ? "" : "s"} filled by the best runners-up)` : ""}.`
                          : `${q} qualifiers is too many (max 32).`}
                      </p>
                    );
                  })()}
                  {newStyle === "groups_classic" && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 13 }}>
                      <input type="checkbox" checked={modUsePots} onChange={e => setModUsePots(e.target.checked)} />
                      <span>Use pots (one player from each pot per group)</span>
                    </label>
                  )}
                  {newStyle === "groups_teams" && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 13 }}>
                      <input type="checkbox" checked={modSingleTable} onChange={e => setModSingleTable(e.target.checked)} />
                      <span>Show one combined table for all players (each row has a team tag)</span>
                    </label>
                  )}
                </>
              )}
              {(newStyle === "league_ko" || newStyle === "knockout") && (
                <div style={{ marginTop: 10 }}>
                  <label className="admin-label">Knockout Starting Round</label>
                  <AdminPillSelect
                    value={modKoSize}
                    onChange={val => setModKoSize(Number(val))}
                    placeholder="Select knockout stage"
                    menuZIndex={137}
                    options={[
                      { value: 32, label: "Round of 32 (RO32) · 32 teams", badge: "32" },
                      { value: 16, label: "Round of 16 (RO16) · 16 teams", badge: "16" },
                      { value: 8, label: "Quarter-Finals (QF) · 8 teams", badge: "8" },
                      { value: 4, label: "Semi-Finals (SF) · 4 teams", badge: "4" },
                      { value: 2, label: "Final · 2 teams", badge: "2" },
                    ]}
                  />
                </div>
              )}
              {newStyle !== "league" && (
                <div style={{ marginTop: 10 }}>
                  <label className="admin-label">Knockout Legs per Tie</label>
                  <AdminPillSelect
                    value={modKoLegs}
                    onChange={val => setModKoLegs(Number(val))}
                    placeholder="Select legs"
                    menuZIndex={135}
                    options={[
                      { value: 1, label: "Single match", badge: "1" },
                      { value: 2, label: "Two legs (home and away)", badge: "2" },
                    ]}
                  />
                </div>
              )}
              <div className="admin-btn-row" style={{ marginTop: 12 }}>
                <button type="button" className="admin-btn-primary" onClick={handleCreateTournamentSession}>
                  Create Tournament Session
                </button>
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <button type="button" className="admin-btn-secondary" onClick={() => exportSessionSnapshot("json")}>
                    Export Snapshot (JSON)
                  </button>
                  <button type="button" className="admin-btn-secondary" onClick={() => exportSessionSnapshot("csv")}>
                    Export Matches (CSV)
                  </button>
                </div>
              </div>
              {sessionMsg && <p className="warn" style={{ marginTop: 10 }}>{sessionMsg}</p>}
            </div>
          </section>
        </>
      )}

      {adminArea === "sessions" && !openedSessionId && (
        <section className="admin-card" style={{ borderRadius: 10 }}>
          <div className="admin-card-head">
            <h2>Active Tournament Sessions</h2>
            <span className="admin-side-tag" style={{ borderRadius: 6 }}>
              {(sessions || []).slice(0, MAX_SESSIONS).length}/{MAX_SESSIONS}
            </span>
          </div>
          <p className="muted">Select a session box below to open its dedicated management page.</p>
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {(sessions || []).slice(0, MAX_SESSIONS).map((s) => {
              const sFmt = normalizeFormat(s.format);
              const desc =
                s.description ||
                (isGroupFormat(sFmt)
                  ? `${sFmt === "groups_teams" ? "Team groups" : "Classic groups"} session (${s.groupCount} ${sFmt === "groups_teams" ? "teams" : "groups"}, top ${s.groupQualifiers} qualify, ${s.replays || 1}x) · Status: ${s.status || "Active"}`
                  : sFmt === "knockout"
                  ? `Knockout bracket session (${s.koSize || 16} entrants) · Status: ${s.status || "Active"}`
                  : (s.hasKnockout
                    ? `League + Knockout session (${s.replays || 1}x replays, top ${s.koSize} qualify) · Status: ${s.status || "Active"}`
                    : `League session (${s.replays || 1}x replays) · Status: ${s.status || "Active"}`));
                return (
                  <div
                    key={s.id}
                    className="admin-session-item"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      borderRadius: 8,
                      padding: "14px 16px",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.16)",
                      color: "#f9fafb",
                    }}
                  >
                    <button
                      type="button"
                      className="admin-session-open"
                      onClick={() => {
                        handleSelectSession(s.id);
                        setAnnTargetSessionId(s.id);
                        setOpenedSessionId(s.id);
                      }}
                      style={{
                        flex: 1,
                        textAlign: "left",
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        color: "#f9fafb",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 16 }}>{s.name}</div>
                      <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>{desc}</div>
                    </button>
                    <button
                      type="button"
                      className="admin-btn-danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSession(s.id);
                      }}
                      style={{
                        borderRadius: 6,
                        padding: "8px 12px",
                        background: "#dc2626",
                        color: "#ffffff",
                        border: "none",
                        fontWeight: 700,
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      Delete
                    </button>
                  </div>
                );
            })}
          </div>
          {sessionMsg && <p className="warn" style={{ marginTop: 10 }}>{sessionMsg}</p>}
        </section>
      )}

      {adminArea === "sessions" && openedSessionId && (
        <>
          <section className="admin-card" style={{ borderRadius: 10 }}>
            <div className="admin-card-head">
              <h2>{activeSessionObj?.name || "Session Workspace"}</h2>
              <span className="admin-side-tag" style={{ borderRadius: 6 }}>
                {formatLabel(activeSessionFormat)}
              </span>
            </div>
            <p className="muted">
              {activeSessionObj?.description ||
                (activeSessionFormat === "knockout"
                  ? "Dedicated knockout tournament operations: match stats, ratings, bracket & rounds."
                  : "Dedicated league tournament operations: match stats, ratings, matchdays & table.")}
            </p>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                style={{
                  borderRadius: 8,
                  padding: "8px 14px",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid var(--a-rule, rgba(255,255,255,0.18))",
                  color: "#f9fafb",
                  fontWeight: 600,
                }}
                onClick={() => setOpenedSessionId(null)}
              >
                ← Back to Sessions
              </button>
            </div>
          </section>

      <section className="admin-card">
        <div className="admin-tiles">
          {[
            ["results", "Results", "Enter or fix a score"],
            ["entrants", "Players", `${players.length} in this session`],
            activeSessionIsGroups && ["groups", activeSessionFormat === "groups_teams" ? "Teams" : "Groups", "Draw and move players"],
            activeSessionFormat !== "knockout" && ["fixtures", "Fixtures", activeSessionIsGroups ? "Generate group matches" : "Generate matchdays"],
            activeSessionHasKo && ["knockout", "Knockout", "Bracket and winners"],
            ["ratings", "Ratings", "Upload player ratings"],
            ["wipe", "Wipe", "Clear this session"],
          ].filter(Boolean).map(([key, title, hint]) => (
            <button key={key} type="button" className={`alt admin-tile ${key === "wipe" ? "is-danger" : ""}`} onClick={() => setPanel(key)}>
              <strong>{title}</strong>
              <span>{hint}</span>
            </button>
          ))}
        </div>
      </section>

      <AdminPopup open={panel === "results"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <h2>Enter or Fix Results</h2>
        <label className="admin-label">Upload the match screenshot</label>
        <input key={shotKey} type="file" accept="image/*" disabled={busy} onChange={e => readShot(e.target.files[0])} />
        {msg && <p className="warn">{msg}</p>}
        {read && <p>Screenshot shows {read.left.name} {read.left.score} : {read.right.score} {read.right.name}</p>}
        {read && !read.full_time && <p className="warn">This may not be a full time screen.</p>}

        <div className="admin-toggle">
          <button type="button" className={`alt ${showPlayed ? '' : 'is-on'}`}
            onClick={() => { setShowPlayed(false); setMatchId(''); setForm(EMPTY); setMsg('') }}>
            To play ({openMatches.length})
          </button>
          <button type="button" className={`alt ${showPlayed ? 'is-on' : ''}`}
            onClick={() => { setShowPlayed(true); setMatchId(''); setForm(EMPTY); setRead(null); setFile(null); setShotKey(k => k + 1); setMsg('') }}>
            Played: fix ({playedMatches.length})
          </button>
        </div>
        <input type="text" className="admin-text-input" placeholder="Search by player name"
          value={fixSearch} onChange={e => { setFixSearch(e.target.value); setFixtureOpen(true) }} />
        <label className="admin-label">Fixture</label>
        <div className="fx-picker" ref={fixturePickerRef}>
          <button
            type="button"
            className={`fx-trigger ${fixtureOpen ? 'is-open' : ''}`}
            onClick={() => setFixtureOpen(o => !o)}
            aria-expanded={fixtureOpen}
          >
            <span className="fx-trigger-main">
              {match ? (
                <>
                  <span className="fx-badge">
                    {tagOf(match)}
                  </span>
                  <span className="fx-pair">{name(match.home_id)} vs {name(match.away_id)}</span>
                </>
              ) : (
                <span className="fx-placeholder">
                  {showPlayed ? 'Choose a played fixture to fix' : 'Choose an unplayed fixture'} ({listMatches.length})
                </span>
              )}
            </span>
            <span className={`fx-chevron ${fixtureOpen ? 'is-open' : ''}`} aria-hidden="true">▾</span>
          </button>

          <div className={`fx-menu ${fixtureOpen ? 'is-open' : ''}`} role="listbox">
            <div className="fx-menu-inner">
              {listMatches.length === 0 ? (
                <div className="fx-empty">No fixtures to show.</div>
              ) : (
                listMatches.map((m, idx) => {
                  const active = String(m.id) === String(matchId)
                  const tag = tagOf(m)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`fx-option ${active ? 'is-selected' : ''}`}
                      style={{ '--i': Math.min(idx, 12) }}
                      onClick={() => {
                        pick(String(m.id))
                        setFixtureOpen(false)
                      }}
                    >
                      <span className="fx-badge">{tag}</span>
                      <span className="fx-option-teams">
                        <b>{name(m.home_id)}</b>
                        <span className="fx-vs">{m.status === 'played' ? `${m.home_score}-${m.away_score}` : 'v'}</span>
                        <b>{name(m.away_id)}</b>
                      </span>
                      <span className="fx-check">{active ? '✓' : '→'}</span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>

        {match && (
          <div className="admin-match-editor">
            <div className="admin-match-teams-bar">
              <div className="admin-team-col admin-team-home">
                <span className="admin-side-pill">HOME</span>
                <strong className="admin-team-heading">{name(match.home_id)}</strong>
              </div>
              <span className="admin-vs-badge">VS</span>
              <div className="admin-team-col admin-team-away">
                <span className="admin-side-pill">AWAY</span>
                <strong className="admin-team-heading">{name(match.away_id)}</strong>
              </div>
            </div>

            <div className="admin-stats-grid">
              <div className="admin-stat-row is-highlight">
                {field('hs', name(match.home_id))}
                <span className="admin-stat-label">Score</span>
                {field('as', name(match.away_id))}
              </div>

              {match.stage !== 'league' && !(match.tie_legs === 2 && match.leg === 1) && (
                <div className="admin-stat-row is-highlight">
                  {field('hp', `${name(match.home_id)} Penalties`)}
                  <span className="admin-stat-label">Pens (if level)</span>
                  {field('ap', `${name(match.away_id)} Penalties`)}
                </div>
              )}

              <details>
              <summary className="admin-label">Match stats ({KEYS.length}), tap to check</summary>
              {KEYS.map((k) => (
                <div className="admin-stat-row" key={k}>
                  {stat('h', k, name(match.home_id))}
                  <span className="admin-stat-label">{formatStatLabel(k)}</span>
                  {stat('a', k, name(match.away_id))}
                </div>
              ))}
              </details>
            </div>

            {poss > 0 && Math.abs(poss - 100) > 1 && (
              <p className="warn admin-inline-warn">Possession totals {poss}% (expected 100%).</p>
            )}
            {match.status === 'played' && (
              <p className="warn admin-inline-warn">This fixture already has a saved result.</p>
            )}

            <div className="admin-btn-row admin-match-actions">
              <button type="button" className="alt admin-btn-secondary" onClick={swap}>
                Swap sides
              </button>
              <button type="button" className="admin-btn-primary" disabled={busy} onClick={save}>
                {busy ? 'Saving...' : 'Save result'}
              </button>
              {match.status === 'played' && (
                <button type="button" className="alt admin-btn-danger" onClick={clearResult}>
                  Clear result
                </button>
              )}
            </div>
          </div>
        )}
      </section>
      </AdminPopup>

      <AdminPopup open={panel === "entrants"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <div className="admin-card-head">
          <h2>AI Entrant &amp; Crest Parser ({activeSessionObj?.name || "Session"})</h2>
          <span className="admin-side-tag">AI INTAKE</span>
        </div>
        <p className="muted">Drop player names and clubs (one per line), then pick each player's club crest from the selector below before adding.</p>
        {activeSessionFormat === "groups_classic" && (
          <p className="muted" style={{ margin: "0 0 12px", fontSize: 12 }}>
            Classic group draw: just add the players. No team is needed. You draw them into groups afterwards in the Groups screen.
          </p>
        )}
        {activeSessionFormat === "groups_teams" && (
          <div style={{ display: "grid", gap: 8, padding: 10, marginBottom: 12, borderRadius: 8, border: "1px solid var(--a-rule, rgba(255,255,255,0.14))" }}>
            <strong>{activeSessionFormat === "groups_teams" ? "Step 1: Name the teams" : "Step 1: Groups"}</strong>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {activeSessionFormat === "groups_teams"
                ? "Rename the teams, then tap Save teams. After that, you can paste players under a team name like Team Lions: and they are placed for you."
                : "Group names are fixed. Tap Save groups once, then assign each player to a group."}
            </p>
            {teamDraft.map((t, idx) => (
              <input
                key={t.id || `new-${idx}`}
                className="admin-input"
                value={t.name}
                disabled={activeSessionFormat !== "groups_teams"}
                onChange={e => {
                  const next = [...teamDraft]; next[idx] = { ...next[idx], name: e.target.value }; setTeamDraft(next)
                }}
              />
            ))}
            <div className="admin-btn-row">
              <button type="button" className="admin-btn-primary" disabled={teamBusy || teamDraft.length === 0} onClick={handleSaveTeams}>
                {sessionGroups.length === 0 ? (activeSessionFormat === "groups_teams" ? "Save teams" : "Save groups") : "Update names"}
              </button>
            </div>
            {teamMsg && <p className="warn" style={{ margin: 0 }}>{teamMsg}</p>}
            <strong style={{ marginTop: 4 }}>Step 2: Paste players</strong>
          </div>
        )}
        <textarea
          className="admin-input"
          rows={4}
          placeholder={"Example:\nTunde - Arsenal\nChinedu - Real Madrid\nAmina - Barcelona"}
          value={entrantRawText}
          onChange={e => setEntrantRawText(e.target.value)}
        />
        <div className="admin-btn-row" style={{ marginTop: 10 }}>
          <button type="button" className="admin-btn-primary" disabled={entrantBusy} onClick={handleParseEntrantsWithAi}>
            Parse Entrants
          </button>
          {parsedEntrants.length > 0 && (
            <button type="button" className="admin-btn-primary" disabled={entrantBusy} onClick={handleAddParsedEntrants}>
              Add {parsedEntrants.length} to Tournament
            </button>
          )}
        </div>
        {parsedEntrants.length > 0 && (
          <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
            {parsedEntrants.map((row, idx) => (
              <div key={row.id} style={{ display: "grid", gap: 6, padding: 8, borderRadius: 8, border: activeSessionFormat === "groups_teams" && !row.group_id ? "1px solid #ff5a5a" : "1px solid var(--a-rule, rgba(255,255,255,0.14))" }}>
                <input
                  className="admin-input"
                  value={row.name}
                  placeholder="Player name"
                  onChange={e => {
                    const next = [...parsedEntrants]; next[idx] = { ...next[idx], name: e.target.value }; setParsedEntrants(next);
                  }}
                />
                {activeSessionFormat === "groups_teams" && (
                  <select
                    className="admin-input"
                    style={{ borderRadius: 6 }}
                    value={row.group_id || ""}
                    onChange={e => {
                      const next = [...parsedEntrants]; next[idx] = { ...next[idx], group_id: e.target.value }; setParsedEntrants(next);
                    }}
                  >
                    <option value="">{activeSessionFormat === "groups_teams" ? "Pick a team" : "Pick a group"}</option>
                    {sessionGroups.map(g => (
                      <option key={g.id} value={String(g.id)}>{g.name}</option>
                    ))}
                  </select>
                )}
                <input
                  className="admin-input"
                  value={row.club_name}
                  placeholder="Team / Club"
                  onChange={e => {
                    const nextClub = e.target.value;
                    const autoCrest = !String(parsedEntrants[idx].crest_url || "").trim()
                      ? findPresetCrestByClub(nextClub)
                      : parsedEntrants[idx].crest_url;
                    const next = [...parsedEntrants];
                    next[idx] = { ...next[idx], club_name: nextClub, crest_url: autoCrest };
                    setParsedEntrants(next);
                  }}
                />
                <div style={{ display: "grid", gap: 6 }}>
                  <label className="muted" style={{ fontSize: 12 }}>Pick Club Crest</label>
                  <select
                    className="admin-input"
                    style={{ borderRadius: 6 }}
                    value={CLUB_CREST_PRESETS.some(p => p.url === row.crest_url) ? row.crest_url : "__custom__"}
                    onChange={e => {
                      const val = e.target.value;
                      const next = [...parsedEntrants];
                      if (val === "__custom__") {
                        setParsedEntrants(next);
                        return;
                      }
                      const chosen = CLUB_CREST_PRESETS.find(p => p.url === val);
                      next[idx] = {
                        ...next[idx],
                        club_name: next[idx].club_name || (chosen ? chosen.label : ""),
                        crest_url: val,
                      };
                      setParsedEntrants(next);
                    }}
                  >
                    <option value="">No crest / Custom URL</option>
                    {CLUB_CREST_PRESETS.map(p => (
                      <option key={p.label} value={p.url}>{p.label}</option>
                    ))}
                    {!CLUB_CREST_PRESETS.some(p => p.url === row.crest_url) && row.crest_url && (
                      <option value="__custom__">Custom Crest Link</option>
                    )}
                  </select>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {row.crest_url ? (
                      <img
                        src={row.crest_url}
                        alt={row.club_name || "Club crest"}
                        style={{ width: 28, height: 28, objectFit: "contain", borderRadius: 4, background: "rgba(255,255,255,0.06)", padding: 2, flexShrink: 0 }}
                      />
                    ) : null}
                    {row.crest_url ? <CrestCheck url={row.crest_url} /> : null}
                    <input
                      className="admin-input"
                      style={{ borderRadius: 6 }}
                      value={row.crest_url}
                      placeholder="Crest image URL (optional)"
                      onChange={e => {
                        const next = [...parsedEntrants];
                        next[idx] = { ...next[idx], crest_url: e.target.value };
                        setParsedEntrants(next);
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {entrantMsg && <p className="warn" style={{ marginTop: 10 }}>{entrantMsg}</p>}
        <CrestFixer players={players} sessionId={activeSessionId} presets={CLUB_CREST_PRESETS} onSaved={() => load(activeSessionId)} />
      </section>
      </AdminPopup>

      {activeSessionIsGroups && (
      <AdminPopup open={panel === "fixtures"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <div className="admin-card-head">
          <h2>Group Stage Fixtures ({activeSessionObj?.name || "Session"})</h2>
          <span className="admin-side-tag">{activeSessionFormat === "groups_teams" ? "TEAMS" : "GROUPS"}</span>
        </div>
        <GroupFixtures
          session={activeSessionObj}
          groups={sessionGroups}
          players={players}
          matches={matches}
          onSaved={async () => { await load(activeSessionId) }}
        />
        </section>
      </AdminPopup>
      )}

      {activeSessionFormat !== "knockout" && !activeSessionIsGroups && (
      <AdminPopup open={panel === "fixtures"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <div className="admin-card-head">
          <h2>Randomized Matchdays &amp; Replays</h2>
          <span className="admin-side-tag">{replayCount}X</span>
        </div>
        <p className="muted">Choose how many times teams play each other (1, 2, or 3 times) to generate randomized matchdays tailored to that replay count.</p>
        <label className="admin-label">Team Replays (1, 2, or 3 Games)</label>
        <AdminPillSelect
          value={replayCount}
          onChange={val => { const v = Number(val); setReplayCount(v); setLegs(v); }}
          placeholder="Select replay count"
          menuZIndex={135}
          options={[1, 2, 3].map(n => ({
            value: n,
            label: `${n}x (${n} ${n === 1 ? "Game" : "Games"} vs each opponent)`,
            badge: `${n}X`,
          }))}
        />
        <div className="admin-btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="admin-btn-primary" disabled={busy} onClick={applyLegs}>
            Generate Randomized Matchdays
          </button>
        </div>
        {fixMsg && <p className="warn">{fixMsg}</p>}
      </section>
      </AdminPopup>

      )}

      {activeSessionHasKo && (
      <AdminPopup open={panel === "knockout"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <div className="admin-card-head">
          <h2>Knockout Bracket (RO32 / RO16 / KO8 / QF / SF)</h2>
          <span className="admin-side-tag">KO</span>
        </div>
        <p className="muted">Choose starting round (RO32, RO16, KO 8, Quarter-Finals, or Semi-Finals), create ties, enter scores/pens, and advance winners.</p>
        {activeSessionFormat === "knockout" ? (<>
        <label className="admin-label">Bracket Starting Round</label>
        <AdminPillSelect
          value={koSize}
          onChange={val => setKoSize(Number(val))}
          placeholder="Choose starting round"
          menuZIndex={134}
          options={[
            { value: 32, label: "Round of 32 (RO32) · 32 teams", badge: "32" },
            { value: 16, label: "Round of 16 (RO16) · 16 teams", badge: "16" },
            { value: 8, label: "Quarter-Finals (QF) · 8 teams", badge: "8" },
            { value: 4, label: "Semi-Finals (SF) · 4 teams", badge: "4" },
            { value: 2, label: "Final · 2 teams", badge: "2" },
          ]}
        />
        {legsChooser(koSize)}
        <div className="admin-btn-row" style={{ marginTop: 10 }}>
          <button type="button" className="admin-btn-primary" onClick={generateKnockoutBracket}>
            Create Bracket
          </button>
        </div>
        </>) : (
          <div style={{ marginTop: 12 }}>
            <p className="muted">
              The top {qualCount} of the league table qualify (points, then goal difference, then goals scored).
              Use the arrows to settle any teams that are level before creating the bracket.
            </p>
            <div className="admin-btn-row" style={{ marginTop: 10 }}>
              <button type="button" className="admin-btn-secondary" onClick={loadQualifiers}>
                Load qualifiers from league table
              </button>
            </div>
            {qualList.length > 0 && (
              <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
                {qualList.map((q, i) => (
                  <div
                    key={q.id}
                    style={{
                      display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 8,
                      background: i < qualCount ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.03)",
                      opacity: i < qualCount ? 1 : 0.55,
                    }}
                  >
                    <strong style={{ minWidth: 24 }}>{i + 1}</strong>
                    <span style={{ flex: 1 }}>
                      {q.name} <span className="muted">· {q.pts} pts · GD {q.gd} · GF {q.gf}{q.tied ? " · level" : ""}</span>
                    </span>
                    <button type="button" className="admin-btn-secondary" disabled={i === 0} onClick={() => moveQual(i, -1)}>↑</button>
                    <button type="button" className="admin-btn-secondary" disabled={i === qualList.length - 1} onClick={() => moveQual(i, 1)}>↓</button>
                  </div>
                ))}
                {legsChooser(qualCount)}
                <div className="admin-btn-row" style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className="admin-btn-primary"
                    onClick={() => generateKnockoutBracket(qualList.slice(0, qualCount).map(q => q.id))}
                  >
                    Create {qualCount}-team bracket from these
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {koMsg && <p className="warn" style={{ marginTop: 10 }}>{koMsg}</p>}

        {knockoutRounds(matches).map(({ key, ties }) => (
          <div key={key} style={{ display: "grid", gap: 8, marginTop: 14 }}>
            <label className="admin-label">{ROUND_NAMES[key] || key}</label>
            {ties.map(legs => {
              const [x, y] = [legs[0].home_id, legs[0].away_id]
              const winner = tieWinner(legs)
              const played = legs.some(m => m.status === 'played')
              return (
                <div className="admin-tie" key={legs[0].id}>
                  <div className="admin-tie-head">
                    <strong>{name(x) || "TBD"} v {name(y) || "TBD"}</strong>
                    <span>
                      {legs[0].tie_legs === 2 && played ? `Total ${goalsFor(legs, x)}-${goalsFor(legs, y)}` : ""}
                      {winner ? ` · ${name(winner)} through` : ""}
                    </span>
                  </div>
                  {legs.map(m => (
                    <button key={m.id} type="button" className="alt admin-leg" disabled={!m.home_id || !m.away_id} onClick={() => openResult(m)}>
                      <span>{m.tie_legs === 2 ? `Leg ${m.leg}: ` : ""}{name(m.home_id) || "TBD"} v {name(m.away_id) || "TBD"}</span>
                      <b>{m.status === 'played' ? `${m.home_score}-${m.away_score} · Edit` : !m.home_id || !m.away_id ? "Waiting" : "Add result"}</b>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        ))}
      </section>
      </AdminPopup>

      )}

      <AdminPopup open={panel === "ratings"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <h2>Player Ratings Upload (Home &amp; Away)</h2>
        <p className="muted">
          Pick a fixture or choose Home and Away teams from the tournament player list, then upload up to {MAX_RATING_PHOTOS} ratings screenshots per side.
        </p>

        <label className="admin-label">Link to Match Fixture (Optional)</label>
        <AdminPillSelect
          value={ratingMatchId}
          onChange={val => pickRatingMatch(val)}
          placeholder="Optional: Link to a match fixture"
          menuZIndex={125}
          options={[
            { value: "", label: "Optional: Link to a match fixture", badge: "NONE" },
            ...matches.map(m => ({
              value: String(m.id),
              label: `${name(m.home_id)} v ${name(m.away_id)}`,
              badge: tagOf(m),
            })),
          ]}
        />

        {renderRatingsSide('home', 'Home', homeTeamName, setHomeTeamName, homeCustomTeam, homeFiles, setHomeFiles, homeRows)}
        {renderRatingsSide('away', 'Away', awayTeamName, setAwayTeamName, awayCustomTeam, awayFiles, setAwayFiles, awayRows)}

        {ratingMsg && <p className="warn" style={{ marginTop: 10 }}>{ratingMsg}</p>}
      </section>
      </AdminPopup>

      {activeSessionIsGroups && (
      <AdminPopup open={panel === "groups"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <div className="admin-card-head">
          <h2>{activeSessionFormat === "groups_teams" ? "Draw Teams" : "Draw Groups"} ({activeSessionObj?.name || "Session"})</h2>
          <span className="admin-side-tag">{activeSessionFormat === "groups_teams" ? "TEAMS" : "GROUPS"}</span>
        </div>
        <GroupDraw
          session={activeSessionObj}
          groups={sessionGroups}
          players={players}
          locked={(matches || []).some(m => m.status === 'played')}
          onSaved={async () => { await load(activeSessionId); await loadSessionGroups(activeSessionId); await reloadSessions(activeSessionId) }}
        />
        </section>
      </AdminPopup>
      )}

      <AdminPopup open={panel === "wipe"} onClose={() => setPanel(null)}>
        <section className="admin-card">
        <div className="admin-card-head">
          <h2>Wipe Tournament Session</h2>
          <span className="admin-side-tag">STORAGE</span>
        </div>
        <p className="muted">Clear finished tournament data to free database storage space before hosting a fresh tournament.</p>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={wipeIncludePlayers}
            onChange={e => setWipeIncludePlayers(e.target.checked)}
          />
          <span>Also clear registered players for this session</span>
        </label>
        <input
          type="text"
          className="admin-input"
          style={{ marginTop: 10 }}
          placeholder="Type WIPE to unlock session reset"
          value={wipeConfirmText}
          onChange={e => setWipeConfirmText(e.target.value)}
        />
        <div className="admin-btn-row" style={{ marginTop: 10 }}>
          <button type="button" className="admin-btn-danger" disabled={wipeBusy} onClick={handleWipeTournamentSession}>
            Wipe Tournament Session
          </button>
        </div>
        {wipeMsg && <p className="warn" style={{ marginTop: 10 }}>{wipeMsg}</p>}
      </section>
      </AdminPopup>

        </>
      )}

      {adminArea === "announcements" && (
        <>
          <section className="admin-card" style={{ borderRadius: 10 }}>
            <div className="admin-card-head">
              <h2>Announcement Scope</h2>
              <span className="admin-side-tag" style={{ borderRadius: 6 }}>
                {annScope === "global" ? "GLOBAL HUB" : "SESSION"}
              </span>
            </div>
            <p className="muted">
              Global announcements appear on the public tournament-selection homepage. Session announcements only appear inside their selected session.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
              <button
                type="button"
                style={{ borderRadius: 8, background: (annScope === "global") ? "#e3e5e8" : "rgba(255,255,255,0.06)", color: (annScope === "global") ? "#181a1e" : "#f9fafb", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 14px", fontWeight: 600 }}
                onClick={() => setAnnScope("global")}
              >
                Global Announcements
              </button>
              <button
                type="button"
                style={{ borderRadius: 8, background: (annScope === "session") ? "#e3e5e8" : "rgba(255,255,255,0.06)", color: (annScope === "session") ? "#181a1e" : "#f9fafb", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 14px", fontWeight: 600 }}
                onClick={() => setAnnScope("session")}
              >
                Session Announcements
              </button>
            </div>
            {annScope === "session" && (
              <div style={{ marginTop: 12 }}>
                <label className="admin-label">Select Session</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {(sessions || []).slice(0, MAX_SESSIONS).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      style={{ borderRadius: 8, background: (annTargetSessionId === s.id) ? "#e3e5e8" : "rgba(255,255,255,0.06)", color: (annTargetSessionId === s.id) ? "#181a1e" : "#f9fafb", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 14px", fontWeight: 600 }}
                      onClick={() => setAnnTargetSessionId(s.id)}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="admin-card" style={{ borderRadius: 10 }}>
            <div className="admin-card-head">
              <h2>
                {annScope === "global"
                  ? "Global Homepage Announcement"
                  : `Session Announcement (${(sessions || []).find((s) => s.id === annTargetSessionId)?.name || "Session"})`}
              </h2>
              {activeAnn && <span className="admin-pill-active" style={{ borderRadius: 6 }}>Active</span>}
            </div>
            <form onSubmit={publishAnnouncement} className="admin-ann-form">
              <label className="admin-label">Announcement Message</label>
              <textarea
                rows={3}
                className="admin-textarea"
                style={{ borderRadius: 8 }}
                placeholder={
                  annScope === "global"
                    ? "Write a global notice for the public tournament-selection homepage..."
                    : "Write a session-specific notice..."
                }
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
              />
              <div className="admin-ann-controls">
                <label className="admin-inline-label">
                  Duration (hours)
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    className="admin-num-input"
                    style={{ borderRadius: 6 }}
                    value={annHours}
                    onChange={(e) => setAnnHours(e.target.value)}
                  />
                </label>
                <div className="admin-btn-row">
                  <button type="submit" className="admin-btn-primary" style={{ borderRadius: 8 }}>Publish Announcement</button>
                  {activeAnn && (
                    <button type="button" className="admin-btn-danger" style={{ borderRadius: 8 }} onClick={takeDownAnnouncement}>
                      Take Down Now
                    </button>
                  )}
                </div>
              </div>
              {annStatus && <p className="admin-status-msg">{annStatus}</p>}
            </form>
          </section>
        </>
      )}

    </main>
  );
}
