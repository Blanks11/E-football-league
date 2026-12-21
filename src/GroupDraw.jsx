import React, { useEffect, useMemo, useState } from "react"
import { supabase } from "./supabase.js"
import { autoGroupCount, autoGroupSizes, autoKnockoutPlan } from "./autoGroups.js"
import { updateSessionGroupSetup, updateSessionTableMode } from "./sessionsApi.js"

// Admin screen: random draw into groups, manual moves, pots, editable via one Save.
// Groups can change until the first result is saved (database trigger enforces it too).

const shuffle = (list) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function GroupDraw({ session, groups, players, locked, onSaved }) {
  const isTeams = session?.format === "groups_teams"
  const usePots = !!session?.usePots && !isTeams
  const noun = isTeams ? "team" : "group"
  const prefix = isTeams ? "Team" : "Group"

  const [assign, setAssign] = useState({}) // playerId -> groupId (string, "" = none)
  const [pots, setPots] = useState({}) // playerId -> pot number (string, "" = none)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  // Reset the draft whenever saved data changes.
  useEffect(() => {
    const a = {}
    const p = {}
    for (const pl of players || []) {
      a[pl.id] = pl.group_id == null ? "" : String(pl.group_id)
      p[pl.id] = pl.pot == null ? "" : String(pl.pot)
    }
    setAssign(a)
    setPots(p)
  }, [players, groups])

  const counts = useMemo(() => {
    const c = {}
    for (const g of groups || []) c[g.id] = 0
    for (const pl of players || []) {
      const gid = assign[pl.id]
      if (gid && c[gid] !== undefined) c[gid] += 1
    }
    return c
  }, [assign, groups, players])

  const unassigned = (players || []).filter((pl) => !assign[pl.id]).length

  const dirty = (players || []).some((pl) => {
    const g = pl.group_id == null ? "" : String(pl.group_id)
    if ((assign[pl.id] ?? "") !== g) return true
    if (usePots) {
      const p = pl.pot == null ? "" : String(pl.pot)
      if ((pots[pl.id] ?? "") !== p) return true
    }
    return false
  })

  // ---- Auto option: work out groups and qualifiers from the number of players
  const autoGroups = !isTeams && !!session?.groupCountAuto
  const autoQuals = !!session?.groupQualsAuto
  const isAuto = autoGroups || autoQuals
  const n = (players || []).length

  const plan = useMemo(() => {
    if (!isAuto) return null
    if (n < 4) return { tooFew: true }
    const g = autoGroups ? autoGroupCount(n) : (groups?.length || Number(session?.groupCount) || 0)
    const fixed = autoQuals ? null : Number(session?.groupQualifiers) || 2
    const ko = autoKnockoutPlan(g, n, fixed)
    return { g, sizes: autoGroupSizes(n, g || 1), ...ko }
  }, [isAuto, autoGroups, autoQuals, n, groups?.length, session?.groupCount, session?.groupQualifiers])

  const needsApply =
    !!plan && !plan.tooFew && plan.koSize > 0 &&
    ((autoGroups && (groups?.length !== plan.g || Number(session?.groupCount) !== plan.g)) ||
      (autoQuals && Number(session?.groupQualifiers) !== plan.quals) ||
      Number(session?.koSize) !== plan.koSize)

  async function applyAutoSetup() {
    if (!plan || plan.tooFew) return
    setBusy(true)
    setMsg("Applying...")
    try {
      const have = groups || []
      if (autoGroups && have.length !== plan.g) {
        if (have.length > plan.g) {
          const removed = have.slice(plan.g).map((g) => g.id)
          const r1 = await supabase.from("players").update({ group_id: null }).eq("session_id", session.id).in("group_id", removed)
          if (r1.error) throw r1.error
          const r2 = await supabase.from("session_groups").delete().in("id", removed)
          if (r2.error) throw r2.error
        } else {
          const rows = []
          for (let i = have.length + 1; i <= plan.g; i++) {
            rows.push({ session_id: session.id, name: `${prefix} ${String.fromCharCode(64 + i)}`, position: i })
          }
          const r3 = await supabase.from("session_groups").insert(rows)
          if (r3.error) throw r3.error
        }
      }
      await updateSessionGroupSetup(session.id, {
        groupCount: autoGroups ? plan.g : null,
        groupQualifiers: autoQuals ? plan.quals : null,
        koSize: plan.koSize,
      })
      setMsg("Auto setup applied. Now tap Random draw.")
      await onSaved?.()
    } catch (e) {
      setMsg(e.message || "Could not apply the auto setup.")
    } finally {
      setBusy(false)
    }
  }

  async function setTableMode(single) {
    setBusy(true)
    setMsg("Saving...")
    try {
      await updateSessionTableMode(session.id, single)
      setMsg(single ? "The public Groups tab now opens on one combined table." : "The public Groups tab now opens on one table per team.")
      await onSaved?.()
    } catch (e) {
      setMsg(e.message || "Could not save this setting. Has the database change been run?")
    } finally {
      setBusy(false)
    }
  }

  const tableModePanel = isTeams ? (
    <div style={{ display: "grid", gap: 6 }}>
      <strong>Public table</strong>
      <div className="admin-toggle">
        <button type="button" className={`alt${session?.groupSingleTable ? "" : " is-on"}`} disabled={busy} onClick={() => setTableMode(false)}>One table per team</button>
        <button type="button" className={`alt${session?.groupSingleTable ? " is-on" : ""}`} disabled={busy} onClick={() => setTableMode(true)}>One table for all players</button>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>This is what visitors see first. They can switch between the two views on the page.</p>
    </div>
  ) : null

  const autoPanel = plan ? (
    <div style={{ display: "grid", gap: 8, padding: 10, borderRadius: 0, border: "1px solid var(--a-rule, rgba(255,255,255,0.14))" }}>
      <strong>Auto setup</strong>
      {plan.tooFew ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Add at least 4 players first. Auto works out the {noun}s from the number of players.</p>
      ) : plan.koSize === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>This many {noun}s is too many for a knockout of 32 or less.</p>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {n} players: {plan.g} {noun}s{autoGroups ? ` (${plan.sizes.join(", ")} players)` : ""}, top {plan.quals} from each {noun} qualify, knockout of {plan.koSize}
          {plan.spare > 0 ? `, ${plan.spare} spare place${plan.spare === 1 ? "" : "s"} filled by the best next placed players` : ""}.
        </p>
      )}
      {!plan.tooFew && plan.koSize > 0 && (
        needsApply ? (
          <div className="admin-btn-row">
            <button type="button" className="admin-btn-primary" disabled={busy || locked} onClick={applyAutoSetup}>Apply auto setup</button>
          </div>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>Auto setup is up to date. If you add or remove players, open this screen again.</p>
        )
      )}
    </div>
  ) : null

  async function createDefaultGroups() {
    const count = Number(session?.groupCount) || 0
    if (!session?.id || count < 2) return setMsg("This session has no group count.")
    setBusy(true)
    setMsg("Creating...")
    try {
      const rows = Array.from({ length: count }, (_, i) => ({
        session_id: session.id,
        name: `${prefix} ${String.fromCharCode(65 + i)}`,
        position: i + 1,
      }))
      const { error } = await supabase.from("session_groups").insert(rows)
      if (error) throw error
      setMsg(`${prefix}s created.`)
      await onSaved?.()
    } catch (e) {
      setMsg(e.message || "Could not create.")
    } finally {
      setBusy(false)
    }
  }

  function randomDraw() {
    if (!groups?.length) return
    const next = {}
    const list = players || []
    if (usePots) {
      const potted = list.filter((pl) => pots[pl.id])
      const loose = list.filter((pl) => !pots[pl.id])
      const potNumbers = [...new Set(potted.map((pl) => Number(pots[pl.id])))].sort((a, b) => a - b)
      let offset = Math.floor(Math.random() * groups.length)
      const order = shuffle(groups)
      for (const n of potNumbers) {
        const inPot = shuffle(potted.filter((pl) => Number(pots[pl.id]) === n))
        inPot.forEach((pl, i) => {
          next[pl.id] = String(order[(offset + i) % order.length].id)
        })
        offset += inPot.length
      }
      shuffle(loose).forEach((pl, i) => {
        next[pl.id] = String(order[(offset + i) % order.length].id)
      })
    } else {
      const order = shuffle(groups)
      shuffle(list).forEach((pl, i) => {
        next[pl.id] = String(order[i % order.length].id)
      })
    }
    setAssign(next)
    setMsg("Draw done. Tap Save to keep it, or Draw again.")
  }

  function clearAll() {
    const next = {}
    for (const pl of players || []) next[pl.id] = ""
    setAssign(next)
    setMsg("")
  }

  async function save() {
    setBusy(true)
    setMsg("Saving...")
    try {
      for (const pl of players || []) {
        const wantGroup = assign[pl.id] ? assign[pl.id] : null
        const haveGroup = pl.group_id == null ? null : String(pl.group_id)
        const wantPot = usePots && pots[pl.id] ? Number(pots[pl.id]) : null
        const havePot = pl.pot == null ? null : Number(pl.pot)
        const changeGroup = wantGroup !== haveGroup
        const changePot = usePots && wantPot !== havePot
        if (!changeGroup && !changePot) continue
        const patch = {}
        if (changeGroup) patch.group_id = wantGroup
        if (changePot) patch.pot = wantPot
        const { error } = await supabase.from("players").update(patch).eq("id", pl.id).eq("session_id", session.id)
        if (error) throw error
      }
      setMsg("Saved.")
      await onSaved?.()
    } catch (e) {
      setMsg(e.message || "Could not save.")
    } finally {
      setBusy(false)
    }
  }

  if (!groups || groups.length === 0) {
    return (
      <div style={{ display: "grid", gap: 10 }}>
        {autoGroups ? (
          <p className="muted">No groups exist yet. Add your players first, then apply the auto setup to create them.</p>
        ) : (
          <>
            <p className="muted">
              No {noun}s exist yet. {isTeams ? "You can name the teams in the Players panel first, or " : ""}
              create them now with default names.
            </p>
            <div className="admin-btn-row">
              <button type="button" className="admin-btn-primary" disabled={busy} onClick={createDefaultGroups}>
                Create {Number(session?.groupCount) || 0} {noun}s
              </button>
            </div>
          </>
        )}
        {autoPanel}
        {msg && <p className="warn" style={{ margin: 0 }}>{msg}</p>}
      </div>
    )
  }

  const small = !isTeams ? groups.filter((g) => counts[g.id] < 4 && counts[g.id] > 0) : []

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {locked && (
        <p className="warn" style={{ margin: 0 }}>
          Results have been saved, so the {noun}s are locked. Wipe the results first if you need to change them.
        </p>
      )}

      {tableModePanel}
      {autoPanel}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {groups.map((g) => (
          <span key={g.id} className="admin-side-tag">{g.name}: {counts[g.id] ?? 0}</span>
        ))}
        {unassigned > 0 && <span className="admin-side-tag">No {noun}: {unassigned}</span>}
      </div>

      {small.length > 0 && (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {small.map((g) => g.name).join(", ")} has fewer than 4 players. Classic tables should have at least 4.
        </p>
      )}

      <div className="admin-btn-row">
        <button type="button" className="admin-btn-primary" disabled={busy || locked || (isAuto && (!plan || plan.tooFew || needsApply))} onClick={randomDraw}>
          Random draw
        </button>
        <button type="button" className="alt" disabled={busy || locked} onClick={clearAll}>
          Clear all
        </button>
        <button type="button" className="admin-btn-primary" disabled={busy || locked || !dirty} onClick={save}>
          Save
        </button>
      </div>
      {msg && <p className="warn" style={{ margin: 0 }}>{msg}</p>}

      {usePots && (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          Set each player's pot (1 is the strongest), then Random draw puts one player from each pot in each group.
        </p>
      )}

      <div style={{ display: "grid", gap: 6 }}>
        {(players || []).map((pl) => (
          <div
            key={pl.id}
            style={{
              display: "grid",
              gridTemplateColumns: usePots ? "1fr 90px 1fr" : "1fr 1fr",
              gap: 6,
              alignItems: "center",
              padding: 6,
              borderRadius: 0,
              border: assign[pl.id] ? "1px solid var(--a-rule, rgba(255,255,255,0.14))" : "1px solid #ff5a5a",
            }}
          >
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pl.name}</span>
            {usePots && (
              <select
                className="admin-input"
                style={{ borderRadius: 0 }}
                disabled={busy || locked}
                value={pots[pl.id] ?? ""}
                onChange={(e) => setPots({ ...pots, [pl.id]: e.target.value })}
              >
                <option value="">Pot</option>
                {Array.from({ length: 16 }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>Pot {i + 1}</option>
                ))}
              </select>
            )}
            <select
              className="admin-input"
              style={{ borderRadius: 0 }}
              disabled={busy || locked}
              value={assign[pl.id] ?? ""}
              onChange={(e) => setAssign({ ...assign, [pl.id]: e.target.value })}
            >
              <option value="">Pick a {noun}</option>
              {groups.map((g) => (
                <option key={g.id} value={String(g.id)}>{g.name}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  )
}
