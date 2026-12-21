import React, { useMemo, useState } from "react"

// Public group tables. Ranking inside a group, as agreed:
// points per game, then goal difference per game, then goals scored per game, then name.
// Uneven groups are fair because everything is per game.
//
// Team groups can also be shown as one combined table of all players. Each row then has a team tag.
// Qualification stays "top N of each team": the rank inside the team decides, not the rank in the big table.

const per = (total, games) => (games > 0 ? total / games : 0)
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(2) : "0.00")
const TEAM_COLORS = ["#e5e7eb", "#2f7dd1", "#f2a900", "#2fb36b", "#9b5de5", "#00b7c2", "#ff7a45", "#7a8190"]
const compare = (a, b) =>
  b.ppg - a.ppg ||
  b.gdpg - a.gdpg ||
  b.gfpg - a.gfpg ||
  String(a.name).localeCompare(String(b.name))

export default function GroupsView({ session, groups, players, standings, CrestIcon }) {
  const [pick, setPick] = useState("all")
  const [view, setView] = useState(null) // null follows the session setting, otherwise "single" or "teams"
  const isTeams = session?.format === "groups_teams"
  const quals = Number(session?.groupQualifiers) || 0
  const single = isTeams && (view ? view === "single" : !!session?.groupSingleTable)

  const { tables, loose, combined } = useMemo(() => {
    const groupOf = new Map((players || []).map((p) => [p.id, p.group_id == null ? "" : String(p.group_id)]))
    const buckets = new Map((groups || []).map((g) => [String(g.id), []]))
    const unassigned = []
    for (const row of standings || []) {
      const gid = groupOf.get(row.id) || ""
      const enriched = {
        ...row,
        ppg: per(row.pts, row.mp),
        gdpg: per(row.gd, row.mp),
        gfpg: per(row.gf, row.mp),
      }
      if (buckets.has(gid)) buckets.get(gid).push(enriched)
      else unassigned.push(enriched)
    }
    const sorted = (groups || []).map((g) => {
      const rows = buckets.get(String(g.id)).sort(compare)
      return { group: g, rows, started: rows.some((r) => r.mp > 0) }
    })
    const all = sorted
      .flatMap((t, ti) => t.rows.map((r, idx) => ({ ...r, teamName: t.group.name, teamIdx: ti, teamRank: idx, teamStarted: t.started })))
      .sort(compare)
    return { tables: sorted, loose: unassigned, combined: all }
  }, [groups, players, standings])

  if (!groups || groups.length === 0) {
    return <p className="muted">Groups have not been set up yet.</p>
  }

  const shown = pick === "all" ? tables : tables.filter((t) => String(t.group.id) === pick)
  const head = (minWidth) => (
    <tr>
      <th>#</th>
      <th className="sticky-col" style={{ minWidth }}>Player</th>
      <th className="num">MP</th>
      <th className="num">W</th>
      <th className="num">D</th>
      <th className="num">L</th>
      <th className="num">GF</th>
      <th className="num">GA</th>
      <th className="num">GD</th>
      <th className="num">Pts</th>
      <th className="num">PPG</th>
    </tr>
  )
  const stats = (row) => (
    <>
      <td className="num">{row.mp}</td>
      <td className="num">{row.w}</td>
      <td className="num">{row.d}</td>
      <td className="num">{row.l}</td>
      <td className="num">{row.gf}</td>
      <td className="num">{row.ga}</td>
      <td className="num">{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
      <td className="num"><b>{row.pts}</b></td>
      <td className="num">{fmt(row.ppg)}</td>
    </>
  )

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {isTeams && (
        <div className="gv-switch">
          <button type="button" className={`nav-pill${single ? "" : " active"}`} onClick={() => setView("teams")}>By team</button>
          <button type="button" className={`nav-pill${single ? " active" : ""}`} onClick={() => setView("single")}>One table</button>
        </div>
      )}

      {!single && groups.length > 1 && (
        <div className="gv-switch">
          <button type="button" className={`nav-pill${pick === "all" ? " active" : ""}`} onClick={() => setPick("all")}>All</button>
          {groups.map((g) => (
            <button key={g.id} type="button" className={`nav-pill${pick === String(g.id) ? " active" : ""}`} onClick={() => setPick(String(g.id))}>
              {g.name}
            </button>
          ))}
        </div>
      )}

      {quals > 0 && (
        <div className="zone-bar">
          <span><i className="zone-dot-g" />Top {quals} in each {isTeams ? "team" : "group"} qualify{single ? " (red edge)" : ""}</span>
        </div>
      )}

      {single ? (
        <div style={{ display: "grid", gap: 10 }}>
          <div className="gv-legend">
            {tables.map((t, i) => (
              <span key={t.group.id} className="gv-legend-item">
                <i className="gv-dot" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                {t.group.name}
              </span>
            ))}
          </div>
          {combined.length === 0 ? (
            <p className="muted">No players yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>{head(single ? 175 : 140)}</thead>
                <tbody>
                  {combined.map((row, idx) => {
                    const isQual = row.teamStarted && quals > 0 && row.teamRank < quals
                    return (
                      <tr key={row.id} className={isQual ? "qual-row" : ""}>
                        <td><span className="pos-num">{idx + 1}</span></td>
                        <td className="sticky-col">
                          <span className="team-cell-inline">
                            <CrestIcon player={row} />
                            <span className="gv-name">
                              <span className="team-name-bold">{row.name}</span>
                              <span className="gv-team">
                                <i className="gv-dot" style={{ background: TEAM_COLORS[row.teamIdx % TEAM_COLORS.length] }} />
                                <span className="gv-team-name">{row.teamName}</span>
                                {isQual && <span className="gv-qual">Qual</span>}
                              </span>
                            </span>
                          </span>
                        </td>
                        {stats(row)}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        shown.map(({ group, rows, started }) => (
          <div key={group.id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
              <h3 style={{ margin: 0 }}>{group.name}</h3>
              <span className="muted" style={{ fontSize: 12 }}>{rows.length} {rows.length === 1 ? "player" : "players"}</span>
            </div>
            {rows.length === 0 ? (
              <p className="muted">No players yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>{head(140)}</thead>
                  <tbody>
                    {rows.map((row, idx) => {
                      const isQual = started && quals > 0 && idx < quals
                      return (
                        <tr key={row.id} className={isQual ? "qual-row" : ""}>
                          <td><span className="pos-num">{idx + 1}</span></td>
                          <td className="sticky-col">
                            <span className="team-cell-inline">
                              <CrestIcon player={row} />
                              <span className="team-name-bold">{row.name}</span>
                              {isQual && <span className="zone-tag-g qual-tag">Qual</span>}
                            </span>
                          </td>
                          {stats(row)}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))
      )}

      {(single || pick === "all") && loose.length > 0 && (
        <p className="muted" style={{ fontSize: 12 }}>
          {loose.length} {loose.length === 1 ? "player is" : "players are"} not in a {isTeams ? "team" : "group"} yet.
        </p>
      )}
    </div>
  )
}
