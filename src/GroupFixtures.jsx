import React, { useMemo, useState } from "react"
import { supabase } from "./supabase.js"
import { buildGroupFixtures } from "./groupFixtures.js"

// Admin screen: generate the group stage matches for groups_teams and groups_classic sessions.

export default function GroupFixtures({ session, groups, players, matches, onSaved }) {
  const isTeams = session?.format === "groups_teams"
  const legs = Math.max(1, Math.min(2, Number(session?.replays) || 1))
  const noun = isTeams ? "team" : "group"

  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  const leagueMatches = (matches || []).filter((m) => m.stage === "league")
  const played = leagueMatches.filter((m) => m.status === "played").length
  const locked = played > 0

  const unassigned = (players || []).filter((p) => p.group_id == null || p.group_id === "").length
  const smallGroups = (groups || []).filter(
    (g) => (players || []).filter((p) => String(p.group_id) === String(g.id)).length < 2
  )

  const preview = useMemo(() => {
    if (unassigned > 0 || !(players || []).length) return null
    return buildGroupFixtures({ players, style: session?.format, legs })
  }, [players, session?.format, legs, unassigned])

  const problem =
    !groups?.length ? `No ${noun}s exist yet. Create and draw them first.`
    : unassigned > 0 ? `${unassigned} player${unassigned === 1 ? " has" : "s have"} no ${noun} yet. Finish the draw first.`
    : !isTeams && smallGroups.length ? `${smallGroups.map((g) => g.name).join(", ")} has fewer than 2 players.`
    : isTeams && new Set((players || []).map((p) => String(p.group_id))).size < 2 ? "Need players in at least 2 teams."
    : !preview || preview.rows.length === 0 ? "No matches could be made."
    : ""

  async function generate() {
    if (problem || !preview) return
    if (locked) return setMsg("Results are saved, so fixtures are locked.")
    const existing = leagueMatches.length
    const ok = confirm(
      `${existing ? `Replace ${existing} existing group matches with ` : "Create "}${preview.rows.length} matches over ${preview.matchdays} matchdays (${legs}x)? Continue?`
    )
    if (!ok) return
    setBusy(true)
    setMsg("Working...")
    try {
      // Fresh random order each time the button is used.
      const fresh = buildGroupFixtures({ players, style: session.format, legs })
      const { error: delErr } = await supabase
        .from("matches")
        .delete()
        .eq("session_id", session.id)
        .eq("stage", "league")
      if (delErr) throw delErr
      const rows = fresh.rows.map((r) => ({ ...r, session_id: session.id }))
      const { error: insErr } = await supabase.from("matches").insert(rows)
      if (insErr) throw insErr
      setMsg(`Created ${rows.length} matches over ${fresh.matchdays} matchdays.`)
      await onSaved?.()
    } catch (e) {
      setMsg(e.message || "Could not create the matches.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <p className="muted" style={{ margin: 0 }}>
        {isTeams
          ? `Every player meets every player from a different team, never a teammate. Meetings: ${legs}x.`
          : `Round robin inside each group. Meetings: ${legs}x. All groups play on the same matchdays.`}
      </p>

      {locked && (
        <p className="warn" style={{ margin: 0 }}>
          {played} result{played === 1 ? " is" : "s are"} saved, so the fixtures are locked.
        </p>
      )}
      {!locked && problem && <p className="warn" style={{ margin: 0 }}>{problem}</p>}

      {!locked && !problem && preview && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span className="admin-side-tag">{preview.rows.length} matches</span>
          <span className="admin-side-tag">{preview.matchdays} matchdays</span>
          {leagueMatches.length > 0 && <span className="admin-side-tag">{leagueMatches.length} existing will be replaced</span>}
        </div>
      )}

      <div className="admin-btn-row">
        <button type="button" className="admin-btn-primary" disabled={busy || locked || !!problem} onClick={generate}>
          {leagueMatches.length ? "Regenerate group matches" : "Generate group matches"}
        </button>
      </div>
      {msg && <p className="warn" style={{ margin: 0 }}>{msg}</p>}
    </div>
  )
}
