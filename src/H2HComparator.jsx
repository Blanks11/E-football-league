import React, { useEffect, useMemo, useRef, useState } from "react";
import { crestInitials } from "./crests.js";

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const H2H_FONT = '"Space Grotesk", system-ui, -apple-system, sans-serif';

function h2hPalette() {
  const dark = document.documentElement.dataset.theme === "dark";
  return dark
    ? { bg: "#111318", head: "#2b303c", headInk: "#ffffff", card: "#1d2129", ink: "#f3f4f6", soft: "#9ca3af", line: "rgba(255,255,255,0.1)", altRow: "rgba(255,255,255,0.04)", ringA: "#ffd21f", textA: "#ffd21f", ringB: "#e5e7eb", textB: "#e5e7eb", pill: "#e5e7eb", pillInk: "#111318", win: "#4ade80", crestBg: "#111318" }
    : { bg: "#c7cbd7", head: "#06066b", headInk: "#ffffff", card: "#dde0e9", ink: "#06066b", soft: "rgba(6,6,107,0.7)", line: "rgba(6,6,107,0.16)", altRow: "rgba(6,6,107,0.06)", ringA: "#ffd21f", textA: "#06066b", ringB: "#06066b", textB: "#06066b", pill: "#ffd21f", pillInk: "#06066b", win: "#15803d", crestBg: "#dde0e9" };
}

function drawCrestCircle(ctx, img, fallbackText, cx, cy, radius, ring, P) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = P.crestBg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = ring;
  ctx.stroke();

  if (img) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 5, 0, Math.PI * 2);
    ctx.clip();
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const size = (radius - 8) * 2;
    const k = Math.min(size / iw, size / ih);
    ctx.drawImage(img, cx - (iw * k) / 2, cy - (ih * k) / 2, iw * k, ih * k);
  } else {
    ctx.fillStyle = P.ink;
    ctx.font = `800 28px ${H2H_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(crestInitials(fallbackText), cx, cy + 1);
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function exportEfootballH2hPng({
  playerA,
  playerB,
  crestA,
  crestB,
  h2hSummary,
}) {
  const P = h2hPalette();
  const F = (weight, size) => `${weight} ${size}px ${H2H_FONT}`;
  const width = 1280;
  const fixturesCount = Math.min(h2hSummary.meetings.length, 6);
  const height = 750 + (fixturesCount > 0 ? 100 + fixturesCount * 42 : 46);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const [imgA, imgB, logoImg] = await Promise.all([
    loadImageSafe(crestA),
    loadImageSafe(crestB),
    loadImageSafe("/hero-logo.png"),
  ]);
  await document.fonts?.ready;

  // Page and header band (same look as the other downloads)
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = P.head;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 150, [0, 0, 44, 44]);
  ctx.fill();
  roundRectPath(ctx, 56, 24, 120, 10, 5);
  ctx.fillStyle = "#ffd21f";
  ctx.fill();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd21f";
  ctx.font = F(800, 18);
  ctx.fillText("EFOOTBALL LEAGUE HUB · HEAD-TO-HEAD", 56, 64);

  ctx.fillStyle = P.headInk;
  ctx.font = F(900, 38);
  ctx.fillText(`${playerA.name}  VS  ${playerB.name}`, 56, 106, width - 112);

  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.font = F(600, 20);
  ctx.fillText(
    `${h2hSummary.totalPlayed} Played · ${h2hSummary.draws} Draws · ${h2hSummary.meetings.length} Total Direct Meetings`,
    56,
    136
  );

  // Main comparison banner with both crests and the H2H record
  roundRectPath(ctx, 56, 164, width - 112, 232, 28);
  ctx.fillStyle = P.card;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = P.line;
  ctx.stroke();

  const clubA = playerA.club_name || playerA.club || "Club A";
  const clubB = playerB.club_name || playerB.club || "Club B";

  // Left side
  drawCrestCircle(ctx, imgA, clubA, 175, 280, 54, P.ringA, P);
  ctx.textAlign = "left";
  ctx.fillStyle = P.ink;
  ctx.font = F(800, 28);
  ctx.fillText(playerA.name, 248, 258, 300);
  ctx.fillStyle = P.textA;
  ctx.font = F(700, 18);
  ctx.fillText(clubA, 248, 286, 300);
  ctx.fillStyle = P.ink;
  ctx.font = F(800, 22);
  ctx.fillText(`${h2hSummary.winsA} Wins`, 248, 322);

  // Centre tally
  ctx.textAlign = "center";
  ctx.fillStyle = P.ink;
  ctx.font = F(900, 42);
  ctx.fillText(`${h2hSummary.winsA} - ${h2hSummary.draws} - ${h2hSummary.winsB}`, width / 2, 262);
  ctx.fillStyle = P.soft;
  ctx.font = F(700, 15);
  ctx.fillText("WINS · DRAWS · WINS", width / 2, 292);
  roundRectPath(ctx, width / 2 - 84, 310, 168, 34, 17);
  ctx.fillStyle = P.pill;
  ctx.fill();
  ctx.fillStyle = P.pillInk;
  ctx.font = F(800, 16);
  ctx.fillText(`${h2hSummary.totalPlayed} PLAYED`, width / 2, 332);

  // Right side
  drawCrestCircle(ctx, imgB, clubB, width - 175, 280, 54, P.ringB, P);
  ctx.textAlign = "right";
  ctx.fillStyle = P.ink;
  ctx.font = F(800, 28);
  ctx.fillText(playerB.name, width - 248, 258, 300);
  ctx.fillStyle = P.textB;
  ctx.font = F(700, 18);
  ctx.fillText(clubB, width - 248, 286, 300);
  ctx.fillStyle = P.ink;
  ctx.font = F(800, 22);
  ctx.fillText(`${h2hSummary.winsB} Wins`, width - 248, 322);

  // Head-to-head stat rows
  const statRows = [
    ["H2H Goals Scored", String(h2hSummary.goalsA), String(h2hSummary.goalsB)],
    ["Biggest Win", h2hSummary.biggestA, h2hSummary.biggestB],
    ["League Table Points", String(playerA.pts ?? 0), String(playerB.pts ?? 0)],
    ["Goals For (Season)", String(playerA.gf ?? 0), String(playerB.gf ?? 0)],
    ["Goals Against (Season)", String(playerA.ga ?? 0), String(playerB.ga ?? 0)],
  ];

  const tableTop = 420;
  const rowH = 54;
  roundRectPath(ctx, 56, tableTop, width - 112, statRows.length * rowH + 16, 22);
  ctx.fillStyle = P.card;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = P.line;
  ctx.stroke();

  statRows.forEach(([label, valA, valB], idx) => {
    const y = tableTop + 10 + idx * rowH;
    if (idx % 2 === 0) {
      roundRectPath(ctx, 68, y, width - 136, rowH - 4, 14);
      ctx.fillStyle = P.altRow;
      ctx.fill();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = P.textA;
    ctx.font = F(800, 24);
    ctx.fillText(valA, 100, y + 33);

    ctx.textAlign = "center";
    ctx.fillStyle = P.ink;
    ctx.font = F(700, 20);
    ctx.fillText(label, width / 2, y + 32);

    ctx.textAlign = "right";
    ctx.fillStyle = P.textB;
    ctx.font = F(800, 24);
    ctx.fillText(valB, width - 100, y + 33);
  });

  // Direct fixtures
  const fixTop = tableTop + statRows.length * rowH + 34;
  ctx.textAlign = "left";
  ctx.fillStyle = P.ink;
  ctx.font = F(800, 20);
  ctx.fillText(`DIRECT FIXTURES (${h2hSummary.meetings.length})`, 56, fixTop);

  if (h2hSummary.meetings.length === 0) {
    ctx.fillStyle = P.soft;
    ctx.font = F(600, 18);
    ctx.fillText("No scheduled or played meetings between these managers yet.", 56, fixTop + 34);
  } else {
    h2hSummary.meetings.slice(0, 6).forEach((m, i) => {
      const fy = fixTop + 16 + i * 42;
      const played = m.status === "played" && m.home_score != null && m.away_score != null;
      const homeName = String(m.home_id) === String(playerA.id) ? playerA.name : playerB.name;
      const awayName = String(m.away_id) === String(playerA.id) ? playerA.name : playerB.name;
      const mdLabel = !played
        ? "H2H"
        : (!m.stage || m.stage === "league"
          ? `MD${m.matchday || "-"}`
          : String(m.stage).toUpperCase());
      const scoreText = played ? `${m.home_score} - ${m.away_score}` : "Upcoming";

      roundRectPath(ctx, 56, fy, width - 112, 36, 18);
      ctx.fillStyle = P.card;
      ctx.fill();

      ctx.textAlign = "left";
      ctx.fillStyle = P.textA;
      ctx.font = F(800, 15);
      ctx.fillText(mdLabel, 80, fy + 23);

      ctx.fillStyle = P.ink;
      ctx.font = F(700, 17);
      ctx.fillText(`${homeName}  vs  ${awayName}`, 165, fy + 23, 700);

      ctx.textAlign = "right";
      ctx.fillStyle = played ? P.win : P.soft;
      ctx.font = F(800, 16);
      ctx.fillText(scoreText, width - 80, fy + 23);
    });
  }

  // Footer
  const footerY = height - 30;
  ctx.textAlign = "left";
  ctx.fillStyle = P.soft;
  ctx.font = F(700, 18);
  ctx.fillText("eFootball League Hub", 56, footerY);

  if (logoImg) {
    roundRectPath(ctx, width - 200, height - 88, 144, 66, 22);
    ctx.fillStyle = "#06066b";
    ctx.fill();
    const lk = Math.min(110 / logoImg.width, 44 / logoImg.height);
    ctx.drawImage(logoImg, width - 128 - (logoImg.width * lk) / 2, height - 55 - (logoImg.height * lk) / 2, logoImg.width * lk, logoImg.height * lk);
  }

  const link = document.createElement("a");
  link.download = `h2h-${playerA.name}-vs-${playerB.name}.png`
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-");
  link.href = canvas.toDataURL("image/png");
  link.click();
}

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
        <button
          type="button"
          className="link-btn"
          onClick={() =>
            exportEfootballH2hPng({
              playerA,
              playerB,
              crestA,
              crestB,
              h2hSummary,
            })
          }
        >
          Download H2H PNG
        </button>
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
                  {played && (
                    <span className="h2h-md-badge">
                      {!m.stage || m.stage === "league"
                        ? `MD${m.matchday || "-"}`
                        : String(m.stage).toUpperCase()}
                    </span>
                  )}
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
