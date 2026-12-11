import React, { useEffect, useMemo, useRef, useState } from "react";

function ManagerPicker({ label, players, value, excludeId, onChange }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onOutside, { passive: true });
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [open]);

  const selected = players.find((p) => String(p.id) === String(value));

  return (
    <div className="h2h-picker" ref={boxRef}>
      <span className="h2h-picker-label">{label}</span>
      <button
        type="button"
        className={`h2h-select-btn ${open ? "is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="h2h-select-name">
          {selected ? selected.name : "Select manager"}
          {selected && (selected.club_name || selected.club) ? (
            <small>{selected.club_name || selected.club}</small>
          ) : null}
        </span>
        <span className="h2h-select-caret" aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="h2h-select-menu" role="listbox">
          {players
            .filter((p) => String(p.id) !== String(excludeId))
            .map((p) => {
              const active = String(p.id) === String(value);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`h2h-select-opt ${active ? "is-active" : ""}`}
                  onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                  }}
                >
                  <span>{p.name}</span>
                  {(p.club_name || p.club) && (
                    <small>{p.club_name || p.club}</small>
                  )}
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}

export default function H2HComparator({
  players = [],
  standings = [],
  matches = [],
  getCrest,
  onDownloadPng,
}) {
  const orderedPlayers = useMemo(() => {
    if (Array.isArray(standings) && standings.length > 0) return standings;
    return Array.isArray(players) ? players : [];
  }, [standings, players]);

  const [idA, setIdA] = useState("");
  const [idB, setIdB] = useState("");

  useEffect(() => {
    if (orderedPlayers.length >= 2) {
      if (!idA || !orderedPlayers.some((p) => String(p.id) === String(idA))) {
        setIdA(orderedPlayers[0].id);
      }
      if (
        !idB ||
        String(idB) === String(idA) ||
        !orderedPlayers.some((p) => String(p.id) === String(idB))
      ) {
        const alt =
          orderedPlayers.find((p) => String(p.id) !== String(idA || orderedPlayers[0].id)) ||
          orderedPlayers[1];
        if (alt) setIdB(alt.id);
      }
    }
  }, [orderedPlayers]);

  const playerA = orderedPlayers.find((p) => String(p.id) === String(idA));
  const playerB = orderedPlayers.find((p) => String(p.id) === String(idB));

  const h2hSummary = useMemo(() => {
    if (!playerA || !playerB) return null;
    const aStr = String(playerA.id);
    const bStr = String(playerB.id);

    const meetings = (matches || [])
      .filter((m) => {
        const h = String(m.home_id);
        const a = String(m.away_id);
        return (h === aStr && a === bStr) || (h === bStr && a === aStr);
      })
      .slice()
      .sort((x, y) => Number(x.matchday ?? 0) - Number(y.matchday ?? 0));

    let winsA = 0;
    let winsB = 0;
    let draws = 0;
    let goalsA = 0;
    let goalsB = 0;
    let biggestA = null;
    let biggestB = null;

    const playedMeetings = [];

    for (const m of meetings) {
      const played =
        m.status === "played" && m.home_score != null && m.away_score != null;
      if (!played) continue;

      const isAHome = String(m.home_id) === aStr;
      const scA = Number(isAHome ? m.home_score : m.away_score);
      const scB = Number(isAHome ? m.away_score : m.home_score);
      if (Number.isNaN(scA) || Number.isNaN(scB)) continue;

      goalsA += scA;
      goalsB += scB;

      if (scA > scB) {
        winsA += 1;
        const margin = scA - scB;
        if (!biggestA || margin > biggestA.margin) {
          biggestA = { margin, score: `${scA}-${scB}` };
        }
      } else if (scB > scA) {
        winsB += 1;
        const margin = scB - scA;
        if (!biggestB || margin > biggestB.margin) {
          biggestB = { margin, score: `${scB}-${scA}` };
        }
      } else {
        draws += 1;
      }

      playedMeetings.push({
        ...m,
        scA,
        scB,
        winner: scA > scB ? "A" : scB > scA ? "B" : "D",
      });
    }

    const totalPlayed = playedMeetings.length;
    const pctA = totalPlayed ? Math.round((winsA / totalPlayed) * 100) : 33;
    const pctD = totalPlayed ? Math.round((draws / totalPlayed) * 100) : 34;
    const pctB = totalPlayed ? Math.max(0, 100 - pctA - pctD) : 33;

    return {
      meetings,
      playedMeetings,
      totalPlayed,
      winsA,
      winsB,
      draws,
      goalsA,
      goalsB,
      biggestA: biggestA ? biggestA.score : "—",
      biggestB: biggestB ? biggestB.score : "—",
      pctA,
      pctD,
      pctB,
    };
  }, [playerA, playerB, matches]);

  if (orderedPlayers.length < 2 || !playerA || !playerB || !h2hSummary) {
    return null;
  }

  const crestA = getCrest ? getCrest(playerA) : "";
  const crestB = getCrest ? getCrest(playerB) : "";

  const handleSwap = () => {
    const prevA = idA;
    setIdA(idB);
    setIdB(prevA);
  };

  return (
    <section className="section-card h2h-card">
      <div className="card-header">
        <div>
          <h2>Head-to-Head Rivalry</h2>
          <p className="h2h-sub">Compare direct matchups, goals &amp; rivalry edge</p>
        </div>
        {onDownloadPng && (
          <button
            type="button"
            className="link-btn"
            onClick={() =>
              onDownloadPng({
                filename: `h2h-${playerA.name}-vs-${playerB.name}.png`
                  .toLowerCase()
                  .replace(/[^a-z0-9.-]+/g, "-"),
                title: `${playerA.name} vs ${playerB.name}`,
                subtitle: `Head-to-Head Rivalry (${h2hSummary.totalPlayed} Played)`,
                cards: [
                  {
                    k: `${playerA.name} Wins`,
                    v: String(h2hSummary.winsA),
                    m: `Goals: ${h2hSummary.goalsA} · Best: ${h2hSummary.biggestA}`,
                    crest: crestA,
                  },
                  {
                    k: "Draws",
                    v: String(h2hSummary.draws),
                    m: `Total Meetings: ${h2hSummary.meetings.length}`,
                  },
                  {
                    k: `${playerB.name} Wins`,
                    v: String(h2hSummary.winsB),
                    m: `Goals: ${h2hSummary.goalsB} · Best: ${h2hSummary.biggestB}`,
                    crest: crestB,
                  },
                ],
              })
            }
          >
            Download H2H PNG
          </button>
        )}
      </div>

      <div className="h2h-controls">
        <ManagerPicker
          label="Manager A"
          players={orderedPlayers}
          value={idA}
          excludeId={idB}
          onChange={setIdA}
        />
        <button
          type="button"
          className="h2h-swap-btn"
          onClick={handleSwap}
          title="Swap managers"
          aria-label="Swap managers"
        >
          ⇄
        </button>
        <ManagerPicker
          label="Manager B"
          players={orderedPlayers}
          value={idB}
          excludeId={idA}
          onChange={setIdB}
        />
      </div>

      <div className="h2h-scoreboard">
        <div className="h2h-side">
          {crestA && <img src={crestA} alt="" className="h2h-crest" />}
          <strong className="h2h-name">{playerA.name}</strong>
          <span className="h2h-wins">{h2hSummary.winsA}</span>
          <span className="h2h-tag">Wins</span>
        </div>

        <div className="h2h-center">
          <span className="h2h-draws-num">{h2hSummary.draws}</span>
          <span className="h2h-tag">Draws</span>
          <span className="h2h-played-badge">{h2hSummary.totalPlayed} Played</span>
        </div>

        <div className="h2h-side">
          {crestB && <img src={crestB} alt="" className="h2h-crest" />}
          <strong className="h2h-name">{playerB.name}</strong>
          <span className="h2h-wins">{h2hSummary.winsB}</span>
          <span className="h2h-tag">Wins</span>
        </div>
      </div>

      <div className="h2h-bar" aria-label="Win distribution bar">
        <div className="h2h-bar-a" style={{ width: `${h2hSummary.pctA}%` }} />
        <div className="h2h-bar-d" style={{ width: `${h2hSummary.pctD}%` }} />
        <div className="h2h-bar-b" style={{ width: `${h2hSummary.pctB}%` }} />
      </div>

      <div className="h2h-metrics-grid">
        <div className="h2h-metric">
          <span>H2H Goals</span>
          <strong>
            {h2hSummary.goalsA} : {h2hSummary.goalsB}
          </strong>
        </div>
        <div className="h2h-metric">
          <span>Biggest Win</span>
          <strong>
            {h2hSummary.biggestA} / {h2hSummary.biggestB}
          </strong>
        </div>
        <div className="h2h-metric">
          <span>Table Points</span>
          <strong>
            {playerA.pts ?? 0} vs {playerB.pts ?? 0}
          </strong>
        </div>
      </div>

      <div className="h2h-history">
        <div className="h2h-history-title">
          Direct Fixtures ({h2hSummary.meetings.length})
        </div>
        {h2hSummary.meetings.length === 0 ? (
          <div className="h2h-empty">
            No scheduled or played matches between {playerA.name} and {playerB.name} yet.
          </div>
        ) : (
          <div className="h2h-meeting-list">
            {h2hSummary.meetings.map((m) => {
              const played =
                m.status === "played" && m.home_score != null && m.away_score != null;
              const homeName =
                String(m.home_id) === String(playerA.id) ? playerA.name : playerB.name;
              const awayName =
                String(m.away_id) === String(playerA.id) ? playerA.name : playerB.name;
              return (
                <div className="h2h-meeting-row" key={m.id}>
                  <span className="h2h-md-badge">
                    {!m.stage || m.stage === "league"
                      ? `MD${m.matchday || "-"}`
                      : String(m.stage).toUpperCase()}
                  </span>
                  <span className="h2h-meeting-teams">
                    {homeName} <b>vs</b> {awayName}
                  </span>
                  <span className={`h2h-meeting-score ${played ? "is-played" : "is-upcoming"}`}>
                    {played ? `${m.home_score} - ${m.away_score}` : "Upcoming"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
