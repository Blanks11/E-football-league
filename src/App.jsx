import React, { useEffect, useMemo, useState, useRef } from "react"
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { supabase } from './supabase.js'
import Admin from './Admin.jsx'
import BgMusicPlayer from './BgMusicPlayer.jsx'
import PwaInstallWidget from './PwaInstallWidget.jsx'
import H2HComparator from './H2HComparator.jsx'
import { subscribeConnection } from './netGuard.js'
import {
  MAX_SESSIONS,
  loadSessions,
  getPublicSelectedSessionId,
  setPublicSelectedSessionId,
  normalizeFormat,
  normalizeStatus,
  filterRowsBySession,
} from './sessionStore.js'


function loadCanvasImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null)
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}


function resolveCrestForEntity({ playerObj, name, teamName, playersList }) {
  if (playerObj) {
    const direct = getPlayerCrest(playerObj)
    if (direct) return direct
  }
  const list = Array.isArray(playersList) ? playersList : []
  const cleanName = String(name || "").trim().toLowerCase()
  const cleanTeam = String(teamName || "").trim().toLowerCase()

  if (cleanName) {
    const byName = list.find((pl) => String(pl.name || "").trim().toLowerCase() === cleanName)
    if (byName) {
      const c = getPlayerCrest(byName)
      if (c) return c
    }
    if (PLAYER_CLUB_INFO[cleanName]?.crest) return PLAYER_CLUB_INFO[cleanName].crest
  }

  if (cleanTeam) {
    const byTeamPlayer = list.find(
      (pl) =>
        String(pl.name || "").trim().toLowerCase() === cleanTeam ||
        String(pl.club_name || pl.club || "").trim().toLowerCase() === cleanTeam
    )
    if (byTeamPlayer) {
      const c = getPlayerCrest(byTeamPlayer)
      if (c) return c
    }
    if (PLAYER_CLUB_INFO[cleanTeam]?.crest) return PLAYER_CLUB_INFO[cleanTeam].crest
  }

  return ""
}

async function downloadStatPng({ filename, title, subtitle, columns, rows, cards, fixtureRows }) {
  const watermark = await loadCanvasImage("/hero-logo.png")
  const safeRows = rows && rows.length > 0 ? rows : null

  const crestMap = new Map()
  const cardCrests = Array.isArray(cards) ? cards.map((c) => c.crest).filter(Boolean) : []
  const rowCrests = safeRows ? safeRows.map((r) => r.crest).filter(Boolean) : []
  const allCrests = [...new Set([...rowCrests, ...cardCrests])]
  if (allCrests.length > 0) {
    const uniqueCrests = allCrests
    await Promise.all(
      uniqueCrests.map(async (url) => {
        const img = await loadCanvasImage(url)
        if (img) crestMap.set(url, img)
      })
    )
  }

  const width = 960
  const padX = 36
  const topH = 112
  const footerH = 74

  let bodyH = 120
  if (Array.isArray(fixtureRows)) {
    bodyH = Math.max(fixtureRows.length, 1) * 98 + 16
  } else if (Array.isArray(cards) && cards.length > 0) {
    const cols = 2
    const rCount = Math.ceil(cards.length / cols)
    bodyH = rCount * 104 + 24
  } else {
    const count = safeRows ? safeRows.length : 1
    bodyH = 44 + Math.max(count, 1) * 44 + 20
  }

  const height = topH + bodyH + footerH
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) return

  // Background navy gradient
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, "#071B54")
  bg.addColorStop(1, "#030D2E")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // Gold top accent bar
  ctx.fillStyle = "#FFE600"
  ctx.fillRect(0, 0, width, 6)

  // Title & subtitle
  ctx.fillStyle = "#FFFFFF"
  ctx.font = "800 28px system-ui, -apple-system, sans-serif"
  ctx.fillText(title, padX, 52)

  ctx.fillStyle = "rgba(226, 232, 240, 0.8)"
  ctx.font = "500 15px system-ui, -apple-system, sans-serif"
  ctx.fillText(subtitle || "eFootball League Hub", padX, 80)

  const contentTop = topH

  if (Array.isArray(cards) && cards.length > 0) {
    const gap = 16
    const cardW = (width - padX * 2 - gap) / 2
    const cardH = 88
    cards.forEach((c, idx) => {
      const col = idx % 2
      const row = Math.floor(idx / 2)
      const x = padX + col * (cardW + gap)
      const y = contentTop + row * (cardH + gap)

      ctx.fillStyle = "rgba(255, 255, 255, 0.07)"
      ctx.fillRect(x, y, cardW, cardH)
      ctx.strokeStyle = "rgba(255, 230, 0, 0.35)"
      ctx.lineWidth = 1.5
      ctx.strokeRect(x, y, cardW, cardH)

      ctx.fillStyle = "#FFE600"
      ctx.font = "700 12px system-ui, -apple-system, sans-serif"
      ctx.fillText(String(c.k || "").toUpperCase(), x + 16, y + 26)

      const cardCrest = c.crest ? crestMap.get(c.crest) : null
      let cardTextX = x + 16
      if (cardCrest) {
        const cSize = 24
        ctx.drawImage(cardCrest, x + 16, y + 34, cSize, cSize)
        cardTextX = x + 16 + cSize + 8
      }
      ctx.fillStyle = "#FFFFFF"
      ctx.font = "700 19px system-ui, -apple-system, sans-serif"
      ctx.fillText(String(c.v || "—"), cardTextX, y + 53)

      if (c.m) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.78)"
        ctx.font = "600 13px system-ui, -apple-system, sans-serif"
        ctx.fillText(String(c.m), x + 16, y + 75)
      }
    })
  } else if (Array.isArray(fixtureRows)) {
    const safeFixtures = fixtureRows.length > 0 ? fixtureRows : []
    const cardH = 88
    const cardGap = 10
    const tableW = width - padX * 2
    const matchCrests = [
      ...new Set(safeFixtures.flatMap((f) => [f.homeCrest, f.awayCrest]).filter(Boolean)),
    ]
    await Promise.all(
      matchCrests.map(async (url) => {
        if (!crestMap.has(url)) {
          const img = await loadCanvasImage(url)
          if (img) crestMap.set(url, img)
        }
      })
    )

    if (safeFixtures.length === 0) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)"
      ctx.fillRect(padX, contentTop, tableW, 56)
      ctx.fillStyle = "rgba(226, 232, 240, 0.85)"
      ctx.font = "600 17px system-ui, -apple-system, sans-serif"
      ctx.textAlign = "center"
      ctx.fillText("No fixtures available for this matchday.", width / 2, contentTop + 34)
      ctx.textAlign = "left"
    } else {
      safeFixtures.forEach((f, idx) => {
        const y = contentTop + idx * (cardH + cardGap)
        const midY = y + cardH / 2
        const textBaselineY = midY + 7

        // Row container
        ctx.fillStyle = idx % 2 === 0 ? "rgba(255, 255, 255, 0.065)" : "rgba(255, 255, 255, 0.035)"
        ctx.fillRect(padX, y, tableW, cardH)
        ctx.strokeStyle = f.isPlayed ? "rgba(255, 230, 0, 0.42)" : "rgba(255, 230, 0, 0.24)"
        ctx.lineWidth = 1.25
        ctx.strokeRect(padX, y, tableW, cardH)

        // Match number pill on far left
        const indexLabel = `#${idx + 1}`
        ctx.fillStyle = "#FFE600"
        ctx.font = "800 15px system-ui, -apple-system, sans-serif"
        ctx.textAlign = "left"
        ctx.fillText(indexLabel, padX + 16, textBaselineY)

        // Center VS / Score badge
        const centerX = width / 2
        const centerLabel = String(f.statusLabel || "VS").toUpperCase()
        const badgeW = Math.max(92, Math.min(148, ctx.measureText(centerLabel).width + 32))
        const badgeH = 38
        const badgeX = centerX - badgeW / 2
        const badgeY = midY - badgeH / 2

        ctx.fillStyle = f.isPlayed ? "rgba(255, 230, 0, 0.16)" : "rgba(5, 20, 71, 0.92)"
        ctx.fillRect(badgeX, badgeY, badgeW, badgeH)
        ctx.strokeStyle = "rgba(255, 230, 0, 0.55)"
        ctx.lineWidth = 1.25
        ctx.strokeRect(badgeX, badgeY, badgeW, badgeH)

        ctx.fillStyle = "#FFE600"
        ctx.font = "800 18px system-ui, -apple-system, sans-serif"
        ctx.textAlign = "center"
        ctx.fillText(centerLabel, centerX, midY + 6)

        // Left side: Home Crest + Home Name (side-by-side toward center)
        const cSize = 36
        const leftZoneStart = padX + 58
        const leftZoneEnd = badgeX - 18
        const homeName = String(f.homeName || "TBD")
        const homeImg = f.homeCrest ? crestMap.get(f.homeCrest) : null

        ctx.font = "700 21px system-ui, -apple-system, sans-serif"
        const homeMaxW = Math.max(80, leftZoneEnd - leftZoneStart - (homeImg ? cSize + 12 : 0))
        let drawHome = homeName
        while (drawHome.length > 1 && ctx.measureText(drawHome).width > homeMaxW) {
          drawHome = drawHome.slice(0, -1)
        }
        if (drawHome !== homeName) drawHome = drawHome + "…"

        const homeW = (homeImg ? cSize + 12 : 0) + ctx.measureText(drawHome).width
        let hx = Math.max(leftZoneStart, leftZoneEnd - homeW)
        if (homeImg) {
          ctx.drawImage(homeImg, hx, midY - cSize / 2, cSize, cSize)
          hx += cSize + 12
        }
        ctx.fillStyle = "#FFFFFF"
        ctx.textAlign = "left"
        ctx.fillText(drawHome, hx, textBaselineY)

        // Right side: Away Name + Away Crest (side-by-side from center)
        const rightZoneStart = badgeX + badgeW + 18
        const rightZoneEnd = padX + tableW - 16
        const awayName = String(f.awayName || "TBD")
        const awayImg = f.awayCrest ? crestMap.get(f.awayCrest) : null

        ctx.font = "700 21px system-ui, -apple-system, sans-serif"
        const awayMaxW = Math.max(80, rightZoneEnd - rightZoneStart - (awayImg ? cSize + 12 : 0))
        let drawAway = awayName
        while (drawAway.length > 1 && ctx.measureText(drawAway).width > awayMaxW) {
          drawAway = drawAway.slice(0, -1)
        }
        if (drawAway !== awayName) drawAway = drawAway + "…"

        let ax = rightZoneStart
        ctx.fillStyle = "#FFFFFF"
        ctx.textAlign = "left"
        ctx.fillText(drawAway, ax, textBaselineY)
        ax += ctx.measureText(drawAway).width + 12
        if (awayImg) {
          ctx.drawImage(awayImg, Math.min(ax, rightZoneEnd - cSize), midY - cSize / 2, cSize, cSize)
        }
      })
      ctx.textAlign = "left"
    }
  } else {
    const normalizedRows = safeRows
      ? safeRows.map((r) => (Array.isArray(r) ? { cells: r, crest: "" } : { cells: r.cells || [], crest: r.crest || "" }))
      : [{ cells: columns.map((_, i) => (i === 0 ? "No data yet" : "—")), crest: "" }]

    const tableW = width - padX * 2
    const pIdx = columns.findIndex((col) => String(col).toLowerCase() === "player")
    const hasRankCol = pIdx === 1
    const rankColW = hasRankCol ? 52 : 0
    const playerColW = hasRankCol ? 310 : 340
    const otherColsCount = Math.max(columns.length - (hasRankCol ? 2 : 1), 1)
    const otherColW = (tableW - rankColW - playerColW) / otherColsCount

    const colX = (i) => {
      let x = padX
      for (let k = 0; k < i; k++) x += colWidth(k)
      return x
    }
    const colWidth = (i) => {
      if (hasRankCol && i === 0) return rankColW
      if (i === pIdx || (!hasRankCol && i === 0)) return playerColW
      return otherColW
    }

    // Header bar
    ctx.fillStyle = "rgba(255, 230, 0, 0.16)"
    ctx.fillRect(padX, contentTop, tableW, 38)

    ctx.fillStyle = "#FFE600"
    ctx.font = "700 13px system-ui, -apple-system, sans-serif"
    columns.forEach((col, i) => {
      const rightAlign = i > (pIdx >= 0 ? pIdx : 0)
      const textX = rightAlign ? colX(i) + colWidth(i) - 12 : colX(i) + 12
      ctx.textAlign = rightAlign ? "right" : "left"
      ctx.fillText(String(col).toUpperCase(), textX, contentTop + 24)
    })

    // Rows
    normalizedRows.forEach((r, rIdx) => {
      const y = contentTop + 38 + rIdx * 42
      ctx.fillStyle = rIdx % 2 === 0 ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0.015)"
      ctx.fillRect(padX, y, tableW, 42)

      const crestImg = r.crest ? crestMap.get(r.crest) : null

      r.cells.forEach((cell, cIdx) => {
        const rightAlign = cIdx > (pIdx >= 0 ? pIdx : 0)
        const x0 = colX(cIdx)
        const w0 = colWidth(cIdx)
        let textX = rightAlign ? x0 + w0 - 12 : x0 + 10

        ctx.save()
        ctx.beginPath()
        ctx.rect(x0, y, w0, 42)
        ctx.clip()

        const playerColIdx = Math.max(0, columns.findIndex((col) => String(col).toLowerCase() === "player"))
        if (cIdx === playerColIdx && crestImg) {
          const iconSize = 22
          const iconX = x0 + 10
          const iconY = y + Math.round((42 - iconSize) / 2)
          ctx.drawImage(crestImg, iconX, iconY, iconSize, iconSize)
          textX = iconX + iconSize + 8
        }

        ctx.textAlign = rightAlign ? "right" : "left"
        ctx.font = rIdx === 0 ? "700 15px system-ui, -apple-system, sans-serif" : "500 15px system-ui, -apple-system, sans-serif"
        if (cIdx === r.cells.length - 1 && rIdx === 0) ctx.fillStyle = "#FFE600"
        else ctx.fillStyle = "#FFFFFF"
        ctx.fillText(String(cell ?? "—"), textX, y + 26)
        ctx.restore()
      })
    })
    ctx.textAlign = "left"
  }

  // Bottom-right hero logo watermark
  const footerY = height - footerH
  ctx.fillStyle = "rgba(226, 232, 240, 0.65)"
  ctx.font = "600 13px system-ui, -apple-system, sans-serif"
  ctx.fillText("Generated from eFootball League Hub", padX, footerY + 42)

  if (watermark) {
    const wmMaxW = 140
    const wmMaxH = 50
    const ratio = Math.min(wmMaxW / (watermark.width || wmMaxW), wmMaxH / (watermark.height || wmMaxH), 1)
    const wmW = Math.round((watermark.width || wmMaxW) * ratio)
    const wmH = Math.round((watermark.height || wmMaxH) * ratio)
    const wmX = width - padX - wmW
    const wmY = height - 16 - wmH

    ctx.save()
    ctx.globalAlpha = 0.92
    ctx.drawImage(watermark, wmX, wmY, wmW, wmH)
    ctx.restore()
  }

  const link = document.createElement("a")
  link.download = filename || "efootball-stats.png"
  link.href = canvas.toDataURL("image/png")
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

function computeStandingsFromMatches(playersList, matchList) {
  const base = {}
  for (const p of playersList) {
    base[p.id] = {
      id: p.id,
      name: String(p.name || "").replace(/[–—-]+$/g, "").trim(),
      club_name: p.club_name || p.club || "",
      crest_url: p.crest_url || p.crest || "",
      mp: 0, w: 0, d: 0, l: 0,
      gf: 0, ga: 0, gd: 0, pts: 0,
      statTotals: {},
      statCounts: {},
    }
  }

  const addStat = (pid, statsObj) => {
    if (!base[pid] || !statsObj || typeof statsObj !== 'object') return
    for (const [k, v] of Object.entries(statsObj)) {
      const n = Number(v)
      if (Number.isFinite(n)) {
        base[pid].statTotals[k] = (base[pid].statTotals[k] || 0) + n
        base[pid].statCounts[k] = (base[pid].statCounts[k] || 0) + 1
      }
    }
  }

  for (const m of matchList) {
    if (m.status !== 'played' || m.home_score == null || m.away_score == null) continue
    const h = base[m.home_id]
    const a = base[m.away_id]

    if (m.stage === 'league' && h && a) {
      h.mp += 1; a.mp += 1
      h.gf += m.home_score; h.ga += m.away_score
      a.gf += m.away_score; a.ga += m.home_score

      if (m.home_score > m.away_score) {
        h.w += 1; h.pts += 3; a.l += 1
      } else if (m.away_score > m.home_score) {
        a.w += 1; a.pts += 3; h.l += 1
      } else {
        h.d += 1; a.d += 1; h.pts += 1; a.pts += 1
      }
    }

    addStat(m.home_id, m.home_stats)
    addStat(m.away_id, m.away_stats)
  }

  const list = Object.values(base).map((row) => ({
    ...row,
    gd: row.gf - row.ga,
  }))

  list.sort((x, y) =>
    y.pts - x.pts ||
    y.gd - x.gd ||
    y.gf - x.gf ||
    y.w - x.w ||
    x.name.localeCompare(y.name)
  )

  return list
}

const PLAYER_CLUB_INFO = {
  "sammyetoo": { club: "AC Milan", crest: "/crests/ac-milan.png" },
  "joseph": { club: "Inter Milan", crest: "/crests/inter-milan.png" },
  "chiemerie": { club: "Atalanta", crest: "/crests/atalanta.png" },
  "roddy": { club: "Barcelona", crest: "/crests/barcelona.png" },
  "divine": { club: "Ipswich", crest: "/crests/ipswich.png" },
  "blaqpope": { club: "Dortmund", crest: "/crests/dortmund.png" },
  "c_e_n_s_o_r": { club: "Como", crest: "/crests/como.png" },
  "davidrollex": { club: "PSG", crest: "/crests/psg.png" },
  "leo alex": { club: "Botafogo", crest: "/crests/botafogo.png" },
  "ios legend": { club: "Manchester United", crest: "/crests/man-united.png" },
  "rhomello": { club: "Enugu Rangers", crest: "/crests/enugu-rangers.png" },
  "cyprain": { club: "Sporting", crest: "/crests/sporting.png" },
}

function getClubForPlayer(player) {
  if (!player) return ""
  if (player.club_name) return player.club_name
  if (player.club) return player.club
  const key = String(player.name || "").trim().toLowerCase()
  return PLAYER_CLUB_INFO[key]?.club || ""
}

function getPlayerCrest(player) {
  if (!player) return ""
  if (player.crest_url) return player.crest_url
  if (player.crest) return player.crest
  const key = String(player.name || "").trim().toLowerCase()
  return PLAYER_CLUB_INFO[key]?.crest || ""
}

function CrestIcon({ player }) {
  const [imgFailed, setImgFailed] = useState(false)
  const src = getPlayerCrest(player)
  const club = getClubForPlayer(player)
  const label = club && club !== "TBD" ? club : player?.name || "FC"
  const initials = label.trim().slice(0, 2).toUpperCase()

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={club || player?.name || "Club crest"}
        loading="eager"
        decoding="async"
        className="crest-img"
        onError={() => setImgFailed(true)}
      />
    )
  }
  return <span className="crest-fallback">{initials}</span>
}
const QUALIFY_SPOTS = 8 // players who reach the knockout stage

function TrendMark({ kind }) {
  if (kind === 'up' || kind === 'down') {
    return (
      <span className={`trend trend-${kind}`} title={kind === 'up' ? 'Won last match' : 'Lost last match'}>
        <span className="mv">
          <i className="a1" />
          <i className="a2" aria-hidden="true" />
        </span>
      </span>
    )
  }
  return <span className="trend-flat" title="Draw or no match played" />
}

function getFormIndicator(row) {
  if (!row || !row.mp) return "none"
  if (row.w > row.l) return "up"
  if (row.l > row.w) return "down"
  return "none"
}

function ShowcaseCrest({ src, fallbackCode }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={fallbackCode || "Club crest"}
        loading="eager"
        decoding="async"
        className="showcase-crest-img"
        onError={() => setFailed(true)}
      />
    )
  }
  return <span className="crest-fallback">{fallbackCode || "FC"}</span>
}

function VisitorHome() {
  const [tickerDrag, setTickerDrag] = React.useState({ active: false, x: 0, startX: 0 });
  const [logoDrag, setLogoDrag] = React.useState({ active: false, x: 0, startX: 0 });
  const [fixturesDrag, setFixturesDrag] = React.useState({ active: false, x: 0, startX: 0 });
  const [fixturesAnimNonce, setFixturesAnimNonce] = React.useState(0);
  const [quickSearch, setQuickSearch] = useState("")

  function handleFixturesPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setFixturesDrag({ active: true, x: 0, startX: e.clientX });
  }

  function handleFixturesPointerMove(e) {
    if (!fixturesDrag.active) return;
    setFixturesDrag((prev) => ({
      ...prev,
      x: Math.max(-180, Math.min(180, e.clientX - prev.startX)),
    }));
  }

  function handleFixturesPointerEnd(e) {
    if (!fixturesDrag.active) return;
    if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setFixturesDrag({ active: false, x: 0, startX: 0 });
    setFixturesAnimNonce((n) => n + 1);
  }

  function clampHorizontal(dx) {
    return Math.max(-140, Math.min(140, dx));
  }

  function handleTickerPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setTickerDrag({ active: true, x: 0, startX: e.clientX });
  }

  function handleTickerPointerMove(e) {
    if (!tickerDrag.active) return;
    setTickerDrag((prev) => ({ ...prev, x: clampHorizontal(e.clientX - prev.startX) }));
  }

  function handleTickerPointerEnd(e) {
    if (!tickerDrag.active) return;
    if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setTickerDrag({ active: false, x: 0, startX: 0 });
  }

  function handleLogoPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setLogoDrag({ active: true, x: 0, startX: e.clientX });
  }

  function handleLogoPointerMove(e) {
    if (!logoDrag.active) return;
    setLogoDrag((prev) => ({ ...prev, x: clampHorizontal(e.clientX - prev.startX) }));
  }

  function handleLogoPointerEnd(e) {
    if (!logoDrag.active) return;
    if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setLogoDrag({ active: false, x: 0, startX: 0 });
  }

  function handleTickerPointerMove(e) {
    if (!tickerDrag.active) return;
    setTickerDrag((prev) => ({
      ...prev,
      x: e.clientX - prev.startX,
      y: e.clientY - prev.startY,
    }));
  }

  function handleTickerPointerEnd(e) {
    if (!tickerDrag.active) return;
    if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setTickerDrag({ active: false, x: 0, y: 0, startX: 0, startY: 0 });
  }

  const [players, setPlayers] = useState([])
  const [matches, setMatches] = useState([])
  const [ratings, setRatings] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState("")
  const [announcement, setAnnouncement] = useState(null)
  const [tab, setTab] = useState(() => {
    try {
      const saved = localStorage.getItem("efh_active_tab_v1");
      return saved && saved !== "matches" ? saved : "home";
    } catch {
      return "home";
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem("efh_active_tab_v1", tab);
    } catch {}
  }, [tab])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [menuPos, setMenuPos] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("efh_menu_btn_pos_v1") || "null");
      if (saved && typeof saved.x === "number" && typeof saved.y === "number") return saved;
    } catch {}
    return { x: 14, y: 14 };
  })
  const menuDragRef = useRef({ active: false, startX: 0, startY: 0, origX: 14, origY: 14, moved: false })
  const menuOpenedAtRef = useRef(0)

  useEffect(() => {
    const clampPos = () => {
      setMenuPos((prev) => ({
        x: Math.min(Math.max(8, prev.x), Math.max(8, window.innerWidth - 52)),
        y: Math.min(Math.max(8, prev.y), Math.max(8, window.innerHeight - 52)),
      }));
    };
    clampPos();
    window.addEventListener("resize", clampPos);
    return () => window.removeEventListener("resize", clampPos);
  }, [])
  const [activeLeaderStat, setActiveLeaderStat] = useState(null)
  const [carouselIndices, setCarouselIndices] = useState({})
  const [categoryModal, setCategoryModal] = useState(null)
  const [pausedGroupId, setPausedGroupId] = useState(null)
  const [teamFilter, setTeamFilter] = useState("ALL")
  const [selectedMatchday, setSelectedMatchday] = useState(1)
  const [messages, setMessages] = useState([
    { role: "bot", text: "Ask me about standings, top scorers, fixtures, or player ratings." },
  ])
  const [question, setQuestion] = useState("")
  const [chatBusy, setChatBusy] = useState(false)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [messages, chatBusy, tab])

  useEffect(() => {
    const applyCachedAnnouncement = () => {
      try {
        const raw = localStorage.getItem("league_announcement_v1");
        if (!raw) {
          setAnnouncement(null);
          return;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.active || !parsed.message || !String(parsed.message).trim()) {
          setAnnouncement(null);
          return;
        }
        if (parsed.expiresAt && Date.now() >= Number(parsed.expiresAt)) {
          localStorage.removeItem("league_announcement_v1");
          setAnnouncement(null);
          return;
        }
        setAnnouncement(parsed);
      } catch {
        setAnnouncement(null);
      }
    };

    const fetchRemoteAnnouncement = async () => {
      try {
        const { data, error } = await supabase
          .from("announcements")
          .select("*")
          .eq("id", 1)
          .maybeSingle();
        if (error) return;
        if (!data || !data.active || !String(data.message || "").trim()) {
          localStorage.removeItem("league_announcement_v1");
          setAnnouncement(null);
          return;
        }
        const exp = data.expires_at ? Number(data.expires_at) : null;
        if (exp && Date.now() >= exp) {
          localStorage.removeItem("league_announcement_v1");
          setAnnouncement(null);
          return;
        }
        const normalized = {
          active: true,
          message: String(data.message),
          expiresAt: exp,
        };
        localStorage.setItem("league_announcement_v1", JSON.stringify(normalized));
        setAnnouncement(normalized);
      } catch {
        applyCachedAnnouncement();
      }
    };

    applyCachedAnnouncement();
    fetchRemoteAnnouncement();
    window.addEventListener("storage", applyCachedAnnouncement);
    const timer = window.setInterval(fetchRemoteAnnouncement, 15000);
    return () => {
      window.removeEventListener("storage", applyCachedAnnouncement);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let active = true
    async function loadHub() {
      setLoading(true)
      setErr("")
      try {
        const [pRes, mRes, rRes] = await Promise.all([
          supabase.from("players").select("*").order("seat"),
          supabase.from("matches").select("*").order("matchday").order("id"),
          supabase.from("player_ratings").select("*"),
        ])
        if (!active) return
        if (pRes.error) throw pRes.error
        if (mRes.error) throw mRes.error
        setPlayers(pRes.data || [])
        setMatches(mRes.data || [])
        setRatings(rRes.error ? [] : (rRes.data || []))
      } catch (e) {
        if (active) setErr(e?.message || "Failed to load tournament data.")
      } finally {
        if (active) setLoading(false)
      }
    }
    loadHub()
    return () => { active = false }
  }, [])

  const [publicSessions, setPublicSessions] = useState(() => loadSessions())
  const [selectedPublicSessionId, setSelectedPublicSessionId] = useState(() =>
    getPublicSelectedSessionId(loadSessions())
  )

  useEffect(() => {
    const syncSessions = () => {
      const list = loadSessions()
      setPublicSessions(list)
      setSelectedPublicSessionId(getPublicSelectedSessionId(list))
    }
    window.addEventListener("storage", syncSessions)
    window.addEventListener("efh-sessions-updated", syncSessions)
    return () => {
      window.removeEventListener("storage", syncSessions)
      window.removeEventListener("efh-sessions-updated", syncSessions)
    }
  }, [])

  const activePublicSession = useMemo(() => {
    if (!publicSessions.length) return null
    if (selectedPublicSessionId) {
      const found = publicSessions.find((s) => s.id === selectedPublicSessionId)
      if (found) return found
    }
    return publicSessions.length === 1 ? publicSessions[0] : null
  }, [publicSessions, selectedPublicSessionId])

  const activePublicFormat = activePublicSession
    ? normalizeFormat(activePublicSession.format)
    : "league"
  const isKnockoutFormat = activePublicFormat === "knockout"

  const scopedPlayers = useMemo(
    () => filterRowsBySession(players, activePublicSession?.id),
    [players, activePublicSession]
  )
  const scopedMatches = useMemo(
    () => filterRowsBySession(matches, activePublicSession?.id),
    [matches, activePublicSession]
  )

  const nameOf = (id) => scopedPlayers.find((p) => p.id === id)?.name || "TBD"

  const standings = useMemo(
    () => computeStandingsFromMatches(scopedPlayers, scopedMatches),
    [scopedPlayers, scopedMatches]
  )

  // Indicator reflects latest played match only: 'up' (win), 'down' (loss), 'none' (draw or unplayed -> grey line)
  const movement = useMemo(() => {
    const map = {}
    const played = scopedMatches
      .filter(
        (m) =>
          m.status === 'played' &&
          m.home_score != null &&
          m.away_score != null
      )
      .slice()
      .sort((a, b) => {
        const mdDiff = Number(a.matchday ?? 0) - Number(b.matchday ?? 0)
        if (mdDiff !== 0) return mdDiff
        const tA = a.played_at ? Date.parse(a.played_at) : 0
        const tB = b.played_at ? Date.parse(b.played_at) : 0
        if (tA !== tB) return tA - tB
        return String(a.id ?? "").localeCompare(String(b.id ?? ""))
      })

    for (const m of played) {
      const hs = Number(m.home_score)
      const as = Number(m.away_score)
      if (Number.isNaN(hs) || Number.isNaN(as)) continue
      if (hs > as) {
        map[m.home_id] = 'up'
        map[m.away_id] = 'down'
      } else if (as > hs) {
        map[m.away_id] = 'up'
        map[m.home_id] = 'down'
      } else {
        map[m.home_id] = 'none'
        map[m.away_id] = 'none'
      }
    }
    return map
  }, [scopedMatches])

  const fixturesPerMd = Math.max(1, Math.floor((scopedPlayers?.length || 14) / 2))

  const matchdayGroups = useMemo(() => {
    const FIXTURES_PER_MD = fixturesPerMd
    const leagueOnly = (scopedMatches || []).filter((m) => !m.stage || m.stage === "league")

    const byExplicitMd = new Map()
    const unassigned = []

    for (const m of leagueOnly) {
      const mdNum = Number(m.matchday)
      if (Number.isInteger(mdNum) && mdNum >= 1) {
        if (!byExplicitMd.has(mdNum)) byExplicitMd.set(mdNum, [])
        byExplicitMd.get(mdNum).push(m)
      } else {
        unassigned.push(m)
      }
    }

    const groups = []
    const orderedKeys = Array.from(byExplicitMd.keys()).sort((a, b) => a - b)

    for (const mdNumber of orderedKeys) {
      const mdList = (byExplicitMd.get(mdNumber) || []).sort(
        (a, b) => (Number(a.slot) || 999) - (Number(b.slot) || 999) || (Number(a.id) || 0) - (Number(b.id) || 0)
      )
      const playedCount = mdList.filter(
        (x) => x.status === "played" && x.home_score != null && x.away_score != null
      ).length
      groups.push({
        matchday: mdNumber,
        fixtures: mdList,
        playedCount,
        totalCount: mdList.length,
        isCompleted: mdList.length >= FIXTURES_PER_MD && playedCount === mdList.length,
        isUpcoming: playedCount === 0,
      })
    }

    if (unassigned.length > 0) {
      const baseMd = orderedKeys.length > 0 ? Math.max(...orderedKeys) + 1 : 1
      for (let i = 0; i < unassigned.length; i += FIXTURES_PER_MD) {
        const mdNumber = baseMd + Math.floor(i / FIXTURES_PER_MD)
        const chunk = unassigned.slice(i, i + FIXTURES_PER_MD)
        const playedCount = chunk.filter(
          (x) => x.status === "played" && x.home_score != null && x.away_score != null
        ).length
        groups.push({
          matchday: mdNumber,
          fixtures: chunk,
          playedCount,
          totalCount: chunk.length,
          isCompleted: chunk.length >= FIXTURES_PER_MD && playedCount === chunk.length,
          isUpcoming: playedCount === 0,
        })
      }
    }

    return groups
  }, [scopedMatches, fixturesPerMd])

  const unlockedMatchday = useMemo(() => {
    if (matchdayGroups.length === 0) return 1
    let maxUnlocked = matchdayGroups[0].matchday
    for (const grp of matchdayGroups) {
      if (grp.matchday > maxUnlocked) break
      const isRoundComplete = grp.totalCount > 0 && grp.playedCount >= grp.totalCount
      if (isRoundComplete) {
        maxUnlocked = Math.max(maxUnlocked, grp.matchday + 1)
      } else {
        break
      }
    }
    return maxUnlocked
  }, [matchdayGroups])

  const visibleMatchdayGroups = useMemo(() => {
    return matchdayGroups.filter((g) => Number(g.matchday) <= unlockedMatchday)
  }, [matchdayGroups, unlockedMatchday])

  const visibleMatches = useMemo(() => {
    const allowedMds = new Set(visibleMatchdayGroups.map((g) => Number(g.matchday)))
    return (scopedMatches || []).filter((m) => {
      const stage = String(m.stage || "league").toLowerCase()
      if (stage !== "league") return true
      const mdNum = Number(m.matchday)
      if (!Number.isInteger(mdNum) || mdNum < 1) return true
      return allowedMds.has(mdNum)
    })
  }, [scopedMatches, visibleMatchdayGroups])

  useEffect(() => {
    if (visibleMatchdayGroups.length > 0) {
      const hasSelected = visibleMatchdayGroups.some((g) => g.matchday === selectedMatchday)
      if (!hasSelected) {
        setSelectedMatchday(visibleMatchdayGroups[visibleMatchdayGroups.length - 1].matchday)
      }
    }
  }, [visibleMatchdayGroups, selectedMatchday])

  const searchResults = useMemo(() => {
    const q = quickSearch.trim().toLowerCase().replace(/\s+/g, " ")
    if (!q) return null

    const tokens = q.split(" ").filter((t) => t && t !== "vs" && t !== "v" && t !== "-")
    const clubById = new Map()
    for (const row of [...(standings || []), ...(scopedPlayers || [])]) {
      if (row && row.id != null && !clubById.has(String(row.id))) {
        clubById.set(String(row.id), String(row.club_name || row.club || "").toLowerCase())
      }
    }

    const matchedPlayers = (standings || [])
      .map((row, idx) => ({ row, rank: idx + 1 }))
      .filter(({ row }) => {
        const pName = String(row.name || "").toLowerCase()
        const club = String(row.club_name || row.club || "").toLowerCase()
        const haystack = `${pName} ${club}`.trim()
        return haystack.includes(q) || (tokens.length > 0 && tokens.every((t) => haystack.includes(t)))
      })
      .slice(0, 8)

    const matchedMatches = (visibleMatches || [])
      .filter((m) => {
        const hName = String(nameOf(m.home_id) || "").toLowerCase()
        const aName = String(nameOf(m.away_id) || "").toLowerCase()
        const hClub = clubById.get(String(m.home_id)) || ""
        const aClub = clubById.get(String(m.away_id)) || ""
        const mdLabel = m.matchday ? `md${m.matchday} matchday ${m.matchday}` : ""
        const stageLabel = String(m.stage || "league").toLowerCase()
        const haystack = `${hName} ${hClub} vs ${aName} ${aClub} ${mdLabel} ${stageLabel}`.replace(/\s+/g, " ").trim()
        return haystack.includes(q) || (tokens.length > 0 && tokens.every((t) => haystack.includes(t)))
      })
      .slice(0, 12)

    const matchedRatings = (ratings || [])
      .filter((r) => {
        const rPlayer = String(r.player_name || r.name || r.team_name || "").toLowerCase()
        const rOwner = String(r.manager_name || r.owner_name || "").toLowerCase()
        return rPlayer.includes(q) || rOwner.includes(q)
      })
      .slice(0, 5)

    return {
      players: matchedPlayers,
      matches: matchedMatches,
      ratings: matchedRatings,
    }
  }, [quickSearch, standings, visibleMatches, ratings])

  const activeMatchdayGroup = useMemo(() => {
    if (visibleMatchdayGroups.length === 0) {
      return {
        matchday: 1,
        fixtures: [],
        playedCount: 0,
        totalCount: 0,
        isCompleted: false,
        isUpcoming: true,
      }
    }
    return (
      visibleMatchdayGroups.find((g) => g.matchday === selectedMatchday) ||
      visibleMatchdayGroups[visibleMatchdayGroups.length - 1]
    )
  }, [visibleMatchdayGroups, selectedMatchday])

  const teamScopedRatings = useMemo(() => {
    const map = new Map()
    for (const r of ratings) {
      const val = Number(r.rating)
      if (!r.player_name || !Number.isFinite(val)) continue
      const teamName = String(r.team_name || "Unknown Team").trim()
      const playerName = String(r.player_name).trim()
      const key = `${teamName.toLowerCase()}::${playerName.toLowerCase()}`
      if (!map.has(key)) {
        map.set(key, {
          team_name: teamName,
          player_name: playerName,
          appearances: 0,
          sum: 0,
          minRating: val,
          maxRating: val,
        })
      }
      const entry = map.get(key)
      entry.appearances += 1
      entry.sum += val
      entry.minRating = Math.min(entry.minRating, val)
      entry.maxRating = Math.max(entry.maxRating, val)
    }
    return Array.from(map.values())
      .map((x) => ({ ...x, avgRating: x.sum / x.appearances }))
      .sort((a, b) => b.avgRating - a.avgRating || b.appearances - a.appearances)
  }, [ratings])

  const ratingTeams = useMemo(() => {
    const set = new Set(teamScopedRatings.map((x) => x.team_name))
    return ["ALL", ...Array.from(set)]
  }, [teamScopedRatings])

  const filteredRatings = useMemo(() => {
    if (teamFilter === "ALL") return teamScopedRatings
    return teamScopedRatings.filter((x) => x.team_name === teamFilter)
  }, [teamScopedRatings, teamFilter])

  const getStatMetric = (row, keys) => {
    const totals = row?.statTotals || {}
    const counts = row?.statCounts || {}
    for (const k of keys) {
      if (totals[k] != null && Number.isFinite(Number(totals[k]))) {
        return {
          total: Number(totals[k]),
          count: Number(counts[k] || 0),
          avg: Number(counts[k] || 0) > 0 ? Number(totals[k]) / Number(counts[k]) : 0,
        }
      }
    }
    return { total: 0, count: 0, avg: 0 }
  }

  const statCategories = useMemo(() => {
    return standings.map((p) => {
      const shots = getStatMetric(p, ["total_shots", "totalShots", "shots"])
      const sot = getStatMetric(p, ["shots_on_target", "shotsOnTarget", "on_target"])
      const passes = getStatMetric(p, ["passes", "total_passes", "totalPasses"])
      const succPasses = getStatMetric(p, ["successful_passes", "successfulPasses", "completed_passes"])
      const interceptions = getStatMetric(p, ["interceptions"])
      const tackles = getStatMetric(p, ["tackles"])
      const corners = getStatMetric(p, ["corner_kicks", "cornerKicks", "corners"])
      const crosses = getStatMetric(p, ["crosses"])
      const freeKicks = getStatMetric(p, ["free_kicks", "freeKicks", "freekicks"])
      const fouls = getStatMetric(p, ["fouls"])
      const offsides = getStatMetric(p, ["offsides"])
      const saves = getStatMetric(p, ["saves"])
      const poss = getStatMetric(p, ["possession"])

      const passAcc = passes.total > 0 ? ((succPasses.total / passes.total) * 100).toFixed(1) + "%" : "—"
      const shotAcc = shots.total > 0 ? ((sot.total / shots.total) * 100).toFixed(1) + "%" : "—"

      return {
        id: p.id,
        name: String(p.name || "").replace(/[–—-]+$/g, "").trim(),
        crest: getPlayerCrest(p),
        possAvg: poss.count > 0 ? poss.avg.toFixed(1) + "%" : "—",
        shotsTotal: shots.total,
        sotTotal: sot.total,
        shotAcc,
        passesTotal: passes.total,
        succPassesTotal: succPasses.total,
        passAcc,
        interceptionsTotal: interceptions.total,
        tacklesTotal: tackles.total,
        cornersTotal: corners.total,
        crossesTotal: crosses.total,
        freeKicksTotal: freeKicks.total,
        foulsTotal: fouls.total,
        offsidesTotal: offsides.total,
        savesTotal: saves.total,
      }
    })
  }, [standings])

  const leaders = useMemo(() => {
    const cleanName = (row) => String(row?.name || "").replace(/[–—-]+$/g, "").trim() || "—"

    const buildCategoryRanking = (key, unit) => {
      const sorted = [...statCategories].sort((a, b) => (b[key] || 0) - (a[key] || 0))
      const best = sorted[0]
      const val = best ? (best[key] || 0) : 0
      return {
        label: val > 0 ? `${val} ${unit}` : "—",
        sub: best && val > 0 ? best.name : "—",
        crest: best && val > 0 ? best.crest : "",
        ranking: sorted.map((p) => {
          const v = p[key] || 0
          return {
            id: p.id,
            name: p.name,
            crest: p.crest || "",
            valueText: `${v} ${unit}`,
            meta: p.mp ? `${p.mp} MP` : "",
            numericValue: v,
          }
        }),
      }
    }

    const sortedScorers = [...standings].sort((a, b) => b.gf - a.gf || b.pts - a.pts)
    const topScorerRow = sortedScorers[0]

    const sortedAttack = [...standings].sort(
      (a, b) => b.gf - a.gf || (b.gf / Math.max(1, b.mp)) - (a.gf / Math.max(1, a.mp)) || b.pts - a.pts
    )
    const bestAttackRow = sortedAttack[0]

    const playedRows = standings.filter((r) => (r.mp || 0) > 0)
    const sortedDefense = [...playedRows].sort(
      (a, b) =>
        (a.ga / Math.max(1, a.mp)) - (b.ga / Math.max(1, b.mp)) ||
        a.ga - b.ga ||
        b.pts - a.pts
    )
    const bestDefenseRow = sortedDefense[0]

    const sortedSaves = [...standings].sort(
      (a, b) => (b.statTotals.saves || 0) - (a.statTotals.saves || 0)
    )
    const topSavesRow = sortedSaves[0]

    const possRows = [...standings]
      .filter((p) => p.statCounts.possession > 0)
      .sort(
        (a, b) =>
          b.statTotals.possession / b.statCounts.possession -
          a.statTotals.possession / a.statCounts.possession
      )
    const topPossRow = possRows[0]

    const accRows = [...statCategories]
      .filter((p) => (p.shotsTotal || 0) > 0)
      .sort((a, b) => {
        const accA = (a.sotTotal || 0) / a.shotsTotal
        const accB = (b.sotTotal || 0) / b.shotsTotal
        return accB - accA || (b.sotTotal || 0) - (a.sotTotal || 0)
      })
    const accurateShooter = accRows[0]

    const mostShots = buildCategoryRanking("shotsTotal", "Shots")
    const shotsOnTarget = buildCategoryRanking("sotTotal", "On Target")
    const mostCorners = buildCategoryRanking("cornersTotal", "Corners")
    const mostCrosses = buildCategoryRanking("crossesTotal", "Crosses")
    const mostOffsides = buildCategoryRanking("offsidesTotal", "Offsides")

    const mostInterceptions = buildCategoryRanking("interceptionsTotal", "Interceptions")
    const mostTackles = buildCategoryRanking("tacklesTotal", "Tackles")
    const mostFouls = buildCategoryRanking("foulsTotal", "Fouls")

    const succPasses = buildCategoryRanking("succPassesTotal", "Comp. Passes")
    const freeKicksWon = buildCategoryRanking("freeKicksTotal", "Free Kicks")

    const avgPoss = topPossRow
      ? (topPossRow.statTotals.possession / topPossRow.statCounts.possession).toFixed(1) + "%"
      : "—"

    const defAvg = bestDefenseRow
      ? (bestDefenseRow.ga / Math.max(1, bestDefenseRow.mp)).toFixed(2)
      : "0.00"

    const shotAccuracyPct = accurateShooter
      ? (((accurateShooter.sotTotal || 0) / accurateShooter.shotsTotal) * 100).toFixed(1) + "%"
      : "—"

    return [
      {
        id: "attack",
        title: "Attacking Stats",
        subtitle: "Goals, shooting & final-third threat",
        items: [
          {
            title: "Top Scorer",
            label: topScorerRow && topScorerRow.gf > 0 ? `${topScorerRow.gf} Goals` : "—",
            sub: topScorerRow && topScorerRow.gf > 0 ? cleanName(topScorerRow) : "—",
            crest: topScorerRow && topScorerRow.gf > 0 ? getPlayerCrest(topScorerRow) : "",
            description: "Most goals scored in league matches.",
            ranking: sortedScorers.map((r) => ({
              id: r.id,
              name: cleanName(r),
              crest: getPlayerCrest(r),
              valueText: `${r.gf} Goals`,
              meta: `${r.mp || 0} MP · ${r.pts || 0} PTS`,
              numericValue: r.gf,
            })),
          },
          {
            title: "Best Attack",
            label: bestAttackRow && bestAttackRow.gf > 0 ? `${bestAttackRow.gf} GF` : "—",
            sub: bestAttackRow && bestAttackRow.gf > 0 ? cleanName(bestAttackRow) : "—",
            crest: bestAttackRow && bestAttackRow.gf > 0 ? getPlayerCrest(bestAttackRow) : "",
            description: "Highest goals scored and attacking output per game.",
            ranking: sortedAttack.map((r) => {
              const rate = (r.gf / Math.max(1, r.mp || 1)).toFixed(2)
              return {
                id: r.id,
                name: cleanName(r),
                crest: getPlayerCrest(r),
                valueText: `${r.gf} GF`,
                meta: `${rate} GF/match · ${r.mp || 0} MP`,
                numericValue: r.gf,
              }
            }),
          },
          { title: "Most Shots", ...mostShots, description: "Total shots attempted across recorded matches." },
          { title: "Shots on Target", ...shotsOnTarget, description: "Total attempts hitting the target." },
          {
            title: "Shot Accuracy",
            label: shotAccuracyPct,
            sub: accurateShooter ? `${accurateShooter.name} (${accurateShooter.sotTotal || 0}/${accurateShooter.shotsTotal})` : "—",
            crest: accurateShooter ? accurateShooter.crest : "",
            description: "Percentage of total shots that land on target.",
            ranking: accRows.map((p) => {
              const pct = (((p.sotTotal || 0) / p.shotsTotal) * 100).toFixed(1) + "%"
              return {
                id: p.id,
                name: p.name,
                crest: p.crest || "",
                valueText: pct,
                meta: `${p.sotTotal || 0} / ${p.shotsTotal} shots`,
                numericValue: (p.sotTotal || 0) / p.shotsTotal,
              }
            }),
          },
          { title: "Most Corners", ...mostCorners, description: "Total corner kicks earned." },
          { title: "Most Crosses", ...mostCrosses, description: "Total crosses delivered into the box." },
          { title: "Most Offsides", ...mostOffsides, description: "Total offside calls recorded." },
        ],
      },
      {
        id: "defense",
        title: "Defensive Stats",
        subtitle: "Goalkeeping, backline solidity & duels",
        items: [
          {
            title: "Best Defense",
            label: bestDefenseRow ? `${bestDefenseRow.ga} GA (${defAvg}/m)` : "—",
            sub: bestDefenseRow ? cleanName(bestDefenseRow) : "—",
            crest: bestDefenseRow ? getPlayerCrest(bestDefenseRow) : "",
            description: "Lowest goals conceded per match played.",
            ranking: sortedDefense.map((r) => {
              const avg = (r.ga / Math.max(1, r.mp)).toFixed(2)
              return {
                id: r.id,
                name: cleanName(r),
                crest: getPlayerCrest(r),
                valueText: `${r.ga} GA`,
                meta: `${avg} conceded/match · ${r.mp} MP`,
                numericValue: -Number(avg),
              }
            }),
          },
          {
            title: "Most Saves",
            label: topSavesRow && (topSavesRow.statTotals.saves || 0) > 0 ? `${topSavesRow.statTotals.saves} Saves` : "—",
            sub: topSavesRow && (topSavesRow.statTotals.saves || 0) > 0 ? cleanName(topSavesRow) : "—",
            crest: topSavesRow && (topSavesRow.statTotals.saves || 0) > 0 ? getPlayerCrest(topSavesRow) : "",
            description: "Total goalkeeper saves made.",
            ranking: sortedSaves.map((r) => {
              const sv = r.statTotals.saves || 0
              return {
                id: r.id,
                name: cleanName(r),
                crest: getPlayerCrest(r),
                valueText: `${sv} Saves`,
                meta: `${r.mp || 0} MP`,
                numericValue: sv,
              }
            }),
          },
          { title: "Most Interceptions", ...mostInterceptions, description: "Passes cut out before reaching their target." },
          { title: "Most Tackles", ...mostTackles, description: "Defensive tackles attempted and won." },
          { title: "Most Fouls", ...mostFouls, description: "Total fouls committed." },
        ],
      },
      {
        id: "ball",
        title: "Ball & Control Stats",
        subtitle: "Possession, passing & set-piece control",
        items: [
          {
            title: "Highest Possession",
            label: avgPoss,
            sub: topPossRow ? cleanName(topPossRow) : "—",
            crest: topPossRow ? getPlayerCrest(topPossRow) : "",
            description: "Average ball possession percentage across matches.",
            ranking: possRows.map((r) => {
              const avg = (r.statTotals.possession / r.statCounts.possession).toFixed(1)
              return {
                id: r.id,
                name: cleanName(r),
                crest: getPlayerCrest(r),
                valueText: `${avg}%`,
                meta: `${r.statCounts.possession} match(es) tracked`,
                numericValue: Number(avg),
              }
            }),
          },
          { title: "Successful Passes", ...succPasses, description: "Total completed passes." },
          { title: "Free Kicks Won", ...freeKicksWon, description: "Free kicks earned from opponent fouls." },
        ],
      },
    ]
  }, [standings, statCategories])

  useEffect(() => {
    if (tab !== "stats" || !Array.isArray(leaders) || leaders.length === 0) return
    const timer = setInterval(() => {
      setCarouselIndices((prev) => {
        const next = { ...prev }
        for (const group of leaders) {
          if (group.id === pausedGroupId) continue
          const len = group.items?.length || 0
          if (len > 1) {
            const cur = next[group.id] || 0
            next[group.id] = (cur + 1) % len
          }
        }
        return next
      })
    }, 7500)
    return () => clearInterval(timer)
  }, [tab, leaders, pausedGroupId])

  const tickerCards = useMemo(() => {
    const cards = []
    if (standings[0]) {
      cards.push({ k: "1st Place", v: standings[0].name, m: `${standings[0].pts} pts` })
    }
    if (leaders[0]?.sub && leaders[0].sub !== "—") {
      cards.push({ k: "Golden Boot", v: leaders[0].sub, m: leaders[0].label })
    }
    if (teamScopedRatings[0]) {
      cards.push({
        k: "Top Rated",
        v: teamScopedRatings[0].player_name,
        m: teamScopedRatings[0].avgRating.toFixed(2),
      })
    }
    return cards
  }, [standings, leaders, teamScopedRatings])

  // Visual showcase slides inside the blue hero box (players, crests, participants)
  const showcaseSlides = useMemo(() => {
    const themes = ["pitch-a", "pitch-b", "pitch-c", "pitch-d"]
    const entries = Object.entries(PLAYER_CLUB_INFO)
    if (scopedPlayers.length > 0) {
      return scopedPlayers.map((p, i) => {
        const clubName = getClubForPlayer(p) || p.name
        const crestSrc = getPlayerCrest(p)
        return {
          tag: clubName,
          title: String(p.name || "").replace(/[–—-]+$/g, "").trim(),
          crestSrc,
          code: clubName.slice(0, 2).toUpperCase(),
          theme: themes[i % themes.length],
        }
      })
    }
    return entries.map(([playerKey, info], i) => ({
      tag: info.club,
      title: playerKey,
      crestSrc: info.crest,
      code: info.club.slice(0, 2).toUpperCase(),
      theme: themes[i % themes.length],
    }))
  }, [scopedPlayers])

  const playedMatches = scopedMatches.filter((m) => m.status === 'played')
  const upcomingMatches = (visibleMatches || scopedMatches)
    .filter((m) => m.status !== 'played')
    .sort((a, b) => (Number(a.matchday ?? 999) - Number(b.matchday ?? 999)) || (Number(a.id ?? 0) - Number(b.id ?? 0)))
  const activeDayCarouselMatches = useMemo(() => {
    const currentGroup = (visibleMatchdayGroups || []).find(
      (g) => Number(g.matchday) === Number(unlockedMatchday)
    ) || visibleMatchdayGroups[visibleMatchdayGroups.length - 1]
    if (currentGroup && Array.isArray(currentGroup.fixtures) && currentGroup.fixtures.length > 0) {
      return [...currentGroup.fixtures].sort(
        (a, b) => (Number(a.id ?? 0) - Number(b.id ?? 0))
      )
    }
    return upcomingMatches
  }, [visibleMatchdayGroups, unlockedMatchday, upcomingMatches])

  const knockoutMatches = scopedMatches.filter((m) => m.stage && m.stage !== 'league')

  const totalTeams = standings.length
  const qualCutoff = Math.min(QUALIFY_SPOTS, Math.max(1, totalTeams))
  const relStart = Infinity // no relegation in this tournament

  const topRated = teamScopedRatings[0]
  const topScorer = leaders.flatMap((g) => g.items).find((x) => x.title === 'Top Scorer')
  const topPoss = leaders.flatMap((g) => g.items).find((x) => x.title === 'Highest Possession')

  async function askText(rawText) {
    const trimmed = rawText.trim()
    if (!trimmed || chatBusy) return

    setQuestion('')
    setChatBusy(true)
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }])

    const tournamentData = {
      standings: standings.map(({ id, statTotals, statCounts, ...rest }, idx) => ({
        rank: idx + 1,
        indicator: getFormIndicator(rest),
        zone: idx + 1 <= qualCutoff ? 'Qualification Zone' : idx + 1 >= relStart ? 'Relegation Zone' : 'Mid Table',
        ...rest,
      })),
      playerStatTotals: standings.map((p) => ({
        player: String(p.name || "").replace(/[–—-]+$/g, "").trim(),
        wins: p.w,
        goalsFor: p.gf,
        goalsAgainst: p.ga,
        avgPossession: p.statCounts.possession
          ? Number((p.statTotals.possession / p.statCounts.possession).toFixed(1))
          : null,
        totals: p.statTotals,
      })),
      teamScopedPlayerRatings: teamScopedRatings,
      playedMatches: playedMatches.slice(-30).map((m) => ({
        stage: m.stage,
        matchday: m.matchday,
        home: nameOf(m.home_id),
        away: nameOf(m.away_id),
        home_score: m.home_score,
        away_score: m.away_score,
        home_pens: m.home_pens,
        away_pens: m.away_pens,
      })),
      upcomingFixtures: upcomingMatches.slice(0, 30).map((m) => ({
        stage: m.stage,
        matchday: m.matchday,
        home: nameOf(m.home_id),
        away: nameOf(m.away_id),
      })),
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 25000)

    try {
      const baseUrl = import.meta.env.VITE_SUPABASE_URL
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
      if (!baseUrl || !anonKey) {
        throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
      }

      const fnUrl = `${baseUrl}/functions/v1/tournament-chat`
      const res = await fetch(fnUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
        },
        body: JSON.stringify({ question: trimmed }),
        signal: controller.signal,
      })

      const rawResp = await res.text()
      let data = null
      try {
        data = JSON.parse(rawResp)
      } catch {
        data = { error: rawResp || `HTTP ${res.status}` }
      }

      if (!res.ok) {
        throw new Error(data?.error || data?.message || `HTTP ${res.status}`)
      }

      setMessages((prev) => [
        ...prev,
        { role: 'bot', text: data?.answer || 'No answer returned.' },
      ])
    } catch (err) {
      const baseUrl = import.meta.env.VITE_SUPABASE_URL || '(missing VITE_SUPABASE_URL)'
      const msg = err?.name === 'AbortError'
        ? `Request timed out calling ${baseUrl}/functions/v1/tournament-chat.`
        : `${err?.message || String(err)} (URL: ${baseUrl}/functions/v1/tournament-chat)`
      setMessages((prev) => [...prev, { role: 'bot', text: `Error: ${msg}`, fresh: true }])
    } finally {
      clearTimeout(timer)
      setChatBusy(false)
    }
  }

  function renderStandingsTable(limitRows = null) {
    const rows = limitRows ? standings.slice(0, limitRows) : standings
    return (
      <>
        <div className="zone-bar">
          <span><i className="zone-dot-g" />Qualification Zone (Top {qualCutoff})</span>
          {relStart <= totalTeams && (
            <span><i className="zone-dot-r" />Relegation Zone</span>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th className="sticky-col">Team / Player</th>
                <th className="num">P</th>
                <th className="num">W</th>
                <th className="num">D</th>
                <th className="num">L</th>
                <th className="num">GF</th>
                <th className="num">GA</th>
                <th className="num">GD</th>
                <th className="num">Pts</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const pos = idx + 1
                const indicator = movement[row.id] || 'none'
                const isLeader = pos === 1
                const isQual = pos <= qualCutoff
                const isRel = pos >= relStart
                return (
                  <tr key={row.id} className={[isQual ? 'qual-row' : isRel ? 'rel-row' : '', isLeader ? 'ct-leader-row' : ''].join(' ').trim()}>
                    <td><span className="pos-num">{pos}</span></td>
                    <td className="sticky-col">
                      <span className="team-cell-inline">
                        <TrendMark kind={indicator} />
                        <CrestIcon player={row} />
                        <span className="team-name-bold">{row.name}</span>
                        {isLeader && (
                          <span className="zone-tag-g ct-crown-badge" title="1st Place Leader" aria-label="1st Place Leader">👑</span>
                        )}
                        {isQual && <span className="zone-tag-g">Qual</span>}
                        {isRel && <span className="zone-tag-r">Rel</span>}
                      </span>
                    </td>
                    <td className="num">{row.mp}</td>
                    <td className="num">{row.w}</td>
                    <td className="num">{row.d}</td>
                    <td className="num">{row.l}</td>
                    <td className="num">{row.gf}</td>
                    <td className="num">{row.ga}</td>
                    <td className="num">{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td className="num"><b>{row.pts}</b></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </>
    )
  }

  return (
    <>
    <main>
      <button
        type="button"
        className="ct-floating-menu-btn"
        style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
        aria-label="Open navigation menu"
        aria-expanded={drawerOpen}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.stopPropagation();
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          menuDragRef.current = {
            active: true,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            origX: menuPos.x,
            origY: menuPos.y,
            lastX: menuPos.x,
            lastY: menuPos.y,
            moved: false,
            justDragged: false,
          };
        }}
        onPointerMove={(e) => {
          const d = menuDragRef.current;
          if (!d.active || d.pointerId !== e.pointerId) return;
          const dx = e.clientX - d.startX;
          const dy = e.clientY - d.startY;
          if (Math.hypot(dx, dy) > 10) {
            d.moved = true;
          }
          if (!d.moved) return;
          const nextX = Math.min(Math.max(8, d.origX + dx), Math.max(8, window.innerWidth - 52));
          const nextY = Math.min(Math.max(8, d.origY + dy), Math.max(8, window.innerHeight - 52));
          d.lastX = nextX;
          d.lastY = nextY;
          setMenuPos({ x: nextX, y: nextY });
        }}
        onPointerUp={(e) => {
          const d = menuDragRef.current;
          if (!d.active || d.pointerId !== e.pointerId) return;
          const wasMoved = d.moved;
          const finalPos = wasMoved ? { x: d.lastX, y: d.lastY } : null;
          d.active = false;
          d.pointerId = null;
          d.moved = false;
          d.justDragged = wasMoved;
          try {
            if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {}
          e.preventDefault();
          e.stopPropagation();
          if (wasMoved && finalPos) {
            try {
              localStorage.setItem("efh_menu_btn_pos_v1", JSON.stringify(finalPos));
            } catch {}
            setTimeout(() => {
              menuDragRef.current.justDragged = false;
            }, 180);
          } else {
            menuOpenedAtRef.current = Date.now();
            setDrawerOpen((prev) => !prev);
          }
        }}
        onPointerCancel={() => {
          menuDragRef.current.active = false;
          menuDragRef.current.pointerId = null;
          menuDragRef.current.moved = false;
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.detail === 0) setDrawerOpen((prev) => !prev);
        }}
      >
        ☰
      </button>

      <header className="ct-topbar">
        <div className="ct-topbar-left">
          <button
            type="button"
            className="ct-brand-btn"
            onClick={() => setTab("home")}
            aria-label="Go to Home"
          >
            <img
              src="/hero-logo.png"
              alt="eFootball League Hub"
              className="ct-brand-logo"
              draggable={false}
            />
          </button>
        </div>
        <div className="ct-topbar-right">
          {activePublicSession && (
            <button
              type="button"
              className="ct-session-pill"
              onClick={() => setDrawerOpen(true)}
              title="Switch tournament session"
            >
              {activePublicSession.name}
            </button>
          )}
        </div>
      </header>

      {drawerOpen && (
        <div
          className="ct-nav-modal-backdrop"
          onClick={() => setDrawerOpen(false)}
          role="presentation"
        >
          <div
            className="ct-nav-modal"
            role="dialog"
            aria-modal="true"
            aria-label="League Navigation"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ct-nav-modal-head">
              <span className="ct-nav-modal-title">Navigation Menu</span>
              <button
                type="button"
                className="ct-icon-btn"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
              >
                ✕
              </button>
            </div>

            <div>
              <div className="ct-drawer-group-label">League Hub</div>
              <div className="ct-drawer-list">
                {[
                  { id: "home", label: "Overview" },
                  ...(!isKnockoutFormat ? [{ id: "standings", label: "Standings" }] : []),
                  { id: "matchdays", label: "Matchdays & Fixtures" },
                  { id: "stats", label: "Stats & Leaders" },
                  { id: "h2h", label: "Head-to-Head (H2H)" },
                  { id: "ratings", label: "Player Ratings" },
                  ...(knockoutMatches.length > 0 ? [{ id: "knockout", label: "Knockout Bracket" }] : []),
                  { id: "ai", label: "AI Assistant" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`ct-drawer-item ${tab === item.id ? "is-active" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (Date.now() - menuOpenedAtRef.current < 180) return;
                      setTab(item.id);
                      setDrawerOpen(false);
                    }}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {publicSessions.length > 0 && (
              <div>
                <div className="ct-drawer-group-label">Tournaments</div>
                <div className="ct-drawer-list">
                  {publicSessions.slice(0, MAX_SESSIONS).map((sess) => {
                    const isSel = activePublicSession?.id === sess.id;
                    const fmt = normalizeFormat(sess.format);
                    const st = normalizeStatus(sess.status);
                    return (
                      <button
                        key={sess.id}
                        type="button"
                        className={`ct-drawer-item ${isSel ? "is-active" : ""}`}
                        onClick={() => {
                          setPublicSelectedSessionId(sess.id);
                          setSelectedPublicSessionId(sess.id);
                          if (fmt === "knockout") setTab("knockout");
                          setDrawerOpen(false);
                        }}
                      >
                        <span>{sess.name}</span>
                        <span style={{ fontSize: 11, opacity: 0.75 }}>{fmt.toUpperCase()} · {st}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <section className="efh-search-wrap" aria-label="Quick League Search">
        <div className="efh-search-box">
          <span className="efh-search-icon" aria-hidden="true">⌕</span>
          <input
            type="search"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="Search managers, clubs, matchdays, fixtures or rated players..."
            aria-label="Search managers, clubs, matchdays, fixtures or rated players"
            className="efh-search-input"
          />
          {quickSearch && (
            <button
              type="button"
              className="efh-search-clear"
              onClick={() => setQuickSearch("")}
              aria-label="Clear search"
            >
              Clear
            </button>
          )}
        </div>

        {searchResults && (
          <div className="efh-search-panel">
            <div className="efh-search-group">
              <div className="efh-search-group-title">
                Players &amp; Clubs ({searchResults.players.length})
              </div>
              {searchResults.players.length === 0 ? (
                <div className="efh-search-empty">No matching players or clubs.</div>
              ) : (
                <div className="efh-search-list">
                  {searchResults.players.map(({ row, rank }) => (
                    <button
                      key={row.id || row.name}
                      type="button"
                      className="efh-search-item"
                      onClick={() => {
                        setTab("standings")
                        setQuickSearch("")
                      }}
                    >
                      <span className="efh-search-badge">#{rank}</span>
                      <span className="efh-search-main">
                        <strong>{row.name}</strong>
                        {(row.club_name || row.club) && (
                          <small>{row.club_name || row.club}</small>
                        )}
                      </span>
                      <span className="efh-search-meta">{row.pts} pts</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="efh-search-group">
              <div className="efh-search-group-title">
                Fixtures &amp; Results ({searchResults.matches.length})
              </div>
              {searchResults.matches.length === 0 ? (
                <div className="efh-search-empty">No matching fixtures.</div>
              ) : (
                <div className="efh-search-list">
                  {searchResults.matches.map((m) => {
                    const played = m.status === "played" && m.home_score != null && m.away_score != null
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className="efh-search-item"
                        onClick={() => {
                          setTab(m.stage && m.stage !== "league" && knockoutMatches.length > 0 ? "knockout" : "matchdays")
                          setQuickSearch("")
                        }}
                      >
                        <span className="efh-search-badge">
                          {m.stage === "league" ? `MD${m.matchday || "-"}` : String(m.stage || "CUP").toUpperCase()}
                        </span>
                        <span className="efh-search-main">
                          <strong>{nameOf(m.home_id)} vs {nameOf(m.away_id)}</strong>
                        </span>
                        <span className="efh-search-meta">
                          {played ? `${m.home_score} - ${m.away_score}` : "Upcoming"}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {searchResults.ratings.length > 0 && (
              <div className="efh-search-group">
                <div className="efh-search-group-title">
                  Rated Players ({searchResults.ratings.length})
                </div>
                <div className="efh-search-list">
                  {searchResults.ratings.map((r, idx) => (
                    <button
                      key={r.id || idx}
                      type="button"
                      className="efh-search-item"
                      onClick={() => {
                        setTab("ratings")
                        setQuickSearch("")
                      }}
                    >
                      <span className="efh-search-badge">OVR</span>
                      <span className="efh-search-main">
                        <strong>{r.player_name || r.name || r.team_name}</strong>
                      </span>
                      <span className="efh-search-meta">
                        {r.rating ?? r.overall ?? ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {tickerCards.length > 0 && (
        <div className="ticker-bar" aria-label="Live tournament statistics ticker">
          <span className="live-tag"><span className="live-dot" /> Live Stats</span>
          <div className="ticker-viewport">
            <div
              className={`ticker-track ${tickerDrag.active ? "is-dragging" : ""}`}
              onPointerDown={handleTickerPointerDown}
              onPointerMove={handleTickerPointerMove}
              onPointerUp={handleTickerPointerEnd}
              onPointerCancel={handleTickerPointerEnd}
              style={
                tickerDrag.active
                  ? {
                      animation: "none",
                      transform: `translate3d(${tickerDrag.x}px, 0, 0)`,
                    }
                  : undefined
              }
            >
              {[0, 1].map((dup) => (
                <div className="ticker-group" key={dup} aria-hidden={dup === 1}>
                  {tickerCards.map((c, idx) => (
                    <div className="ticker-card" key={`${dup}-${idx}`}>
                      <span className="ticker-k">{c.k}</span>
                      <span className="ticker-v">{c.v}</span>
                      <span className="ticker-m">{c.m}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
        </div>
        </div>
      )}

      {loading && <div className="section-card"><p className="muted">Loading tournament data...</p></div>}
      {err && <div className="section-card"><p>{err}</p></div>}

      {!loading && !err && (
        <div className="tab-stage">
          <div key={tab} className="tab-panel-slide">
            {tab === 'home' && (
              <>
                <div className="ct-hero-block">
                  <h1 className="ct-hero-title">
                    {activePublicSession?.name || "eFootball League Hub"}
                  </h1>
                  <p className="ct-hero-sub">
                    {isKnockoutFormat
                      ? "Knockout bracket, live results, and player performance stats."
                      : "Live table, matchday fixtures, and team-scoped player ratings."}
                  </p>
                </div>

                {announcement && announcement.active && String(announcement.message || "").trim() && (!announcement.expiresAt || Date.now() < Number(announcement.expiresAt)) && (!announcement.scope || announcement.scope === "global" || (activePublicSession && announcement.sessionId === activePublicSession.id)) ? (
                  <section className="ct-spotlight" role="status" aria-live="polite">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span className="admin-announcement-badge" data-announcement-scope={announcement.scope || "global"}>
                        {announcement.scope === "session" && activePublicSession ? `${activePublicSession.name} Notice` : "League Notice"}
                      </span>
                      {announcement.expiresAt && (
                        <span style={{ fontSize: 11.5, color: "var(--ct-muted)" }}>
                          Until {new Date(Number(announcement.expiresAt)).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                    </div>
                    <p className="ct-spotlight-title">{announcement.message}</p>
                    <button
                      type="button"
                      className="ct-cta-btn"
                      onClick={() => setTab(isKnockoutFormat && knockoutMatches.length > 0 ? "knockout" : "standings")}
                    >
                      {isKnockoutFormat && knockoutMatches.length > 0 ? "View Bracket →" : "View Standings →"}
                    </button>
                  </section>
                ) : (
                  <section className="ct-spotlight">
                    <p className="ct-spotlight-title">
                      {isKnockoutFormat
                        ? `Follow live knockout ties, scorers, and head-to-head stats for ${activePublicSession?.name || "this cup"}.`
                        : `Matchday ${unlockedMatchday} is live — check updated standings, results, and top performers.`}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      <button
                        type="button"
                        className="ct-cta-btn"
                        onClick={() => setTab(isKnockoutFormat && knockoutMatches.length > 0 ? "knockout" : "standings")}
                      >
                        {isKnockoutFormat && knockoutMatches.length > 0 ? "View Knockout Bracket" : "Explore Standings"}
                      </button>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setTab("ai")}
                      >
                        Ask AI Assistant →
                      </button>
                    </div>
                  </section>
                )}

                <section className="section-card upcoming-carousel-card" aria-label="Matchday Fixtures Carousel">
                  <div className="card-header">
                    <h2>Matchday {unlockedMatchday} Carousel</h2>
                    <button type="button" className="link-btn" onClick={() => setTab('matchdays')}>
                      All Fixtures ({upcomingMatches.length}) →
                    </button>
                  </div>

                  {activeDayCarouselMatches.length === 0 ? (
                    <p className="muted">All scheduled fixtures have been played.</p>
                  ) : (
                    <div className="fixtures-marquee-viewport">
                      <div
                        className={`fixtures-marquee-track ${fixturesDrag.active ? "is-dragging" : ""}`}
                        onPointerDown={handleFixturesPointerDown}
                        onPointerMove={handleFixturesPointerMove}
                        onPointerUp={handleFixturesPointerEnd}
                        onPointerCancel={handleFixturesPointerEnd}
                        style={
                          fixturesDrag.active
                            ? {
                                animation: "none",
                                transform: `translate3d(${fixturesDrag.x}px, 0, 0)`,
                              }
                            : undefined
                        }
                      >
                        {[0, 1].map((dup) => (
                          <div className="fixtures-marquee-group" key={dup} aria-hidden={dup === 1}>
                            {activeDayCarouselMatches.map((m) => {
                              const homePlayer = (players || []).find((p) => String(p.id) === String(m.home_id)) || { name: nameOf(m.home_id) };
                              const awayPlayer = (players || []).find((p) => String(p.id) === String(m.away_id)) || { name: nameOf(m.away_id) };
                              const mdLabel = m.stage === 'league' ? `MD${m.matchday}` : String(m.stage || 'UPCOMING').toUpperCase();
                              const isPlayed = m.status === 'played' && m.home_score != null && m.away_score != null;
                              const scoreText = isPlayed
                                ? `${m.home_score} - ${m.away_score}${m.home_pens != null && m.away_pens != null ? ` (${m.home_pens}-${m.away_pens}p)` : ''}`
                                : "VS";
                              return (
                                <div className={`fixture-slide-item ${isPlayed ? "is-played" : ""}`} key={`${dup}-${m.id}`}>
                                  <span className="fixture-md-chip">{isPlayed ? `${mdLabel} · FT` : mdLabel}</span>
                                  <div className="fixture-matchup-row">
                                    <span className="fixture-side">
                                      <CrestIcon player={homePlayer} />
                                      <span className="fixture-team-label">{nameOf(m.home_id)}</span>
                                    </span>
                                    <span className="fixture-vs-badge">{scoreText}</span>
                                    <span className="fixture-side">
                                      <CrestIcon player={awayPlayer} />
                                      <span className="fixture-team-label">{nameOf(m.away_id)}</span>
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <section className="bento-grid">
                  <div className="section-card">
                    <div className="card-header">
                      <h2>Tournament Standings</h2>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() =>
                            downloadStatPng({
                              filename: "tournament-standings.png",
                              title: "Tournament Standings",
                              subtitle: "Top 8 League Table",
                              columns: ["#", "Player", "P", "W", "D", "L", "GD", "PTS"],
                              rows: standings.slice(0, 8).map((p, idx) => ({
                                crest: getPlayerCrest(p),
                                cells: [idx + 1, String(p.name || "").replace(/[–—-]+$/g, "").trim(), p.mp ?? 0, p.w, p.d, p.l, p.gd, p.pts],
                              })),
                            })
                          }
                        >
                          Download PNG
                        </button>
                        <button type="button" className="link-btn" onClick={() => setTab('standings')}>
                          View Full Table →
                        </button>
                      </div>
                    </div>
                    {renderStandingsTable(8)}
                  </div>

                  <div className="side-stack">
                    <div className="section-card">
                      <div className="card-header">
                        <h2>Recent Results</h2>
                        <button type="button" className="link-btn" onClick={() => setTab('matches')}>
                          All Matches →
                        </button>
                      </div>
                      {playedMatches.length === 0 ? (
                        <p className="muted">No played matches yet.</p>
                      ) : (
                        playedMatches.slice(-3).reverse().map((m) => (
                          <div className="match-item" key={m.id}>
                            <span>
                              <span className="pill-tag">{m.stage === 'league' ? `MD${m.matchday}` : m.stage.toUpperCase()}</span>
                              <b className="team-name-bold">{nameOf(m.home_id)}</b> vs <b className="team-name-bold">{nameOf(m.away_id)}</b>
                            </span>
                            <span className="score-chip">{m.home_score} - {m.away_score}</span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="section-card">
                      <div className="card-header">
                        <h2>Performance Leaders</h2>
                        <button type="button" className="link-btn" onClick={() => setTab('stats')}>
                          All Stats →
                        </button>
                      </div>

                      {topRated && (
                        <div className="spotlight-row">
                          <div>
                            <div className="spotlight-name">{topRated.player_name}</div>
                            <div className="spotlight-sub">Highest Rating · {topRated.team_name}</div>
                          </div>
                          <div className="spotlight-metric">
                            <div className="spotlight-val">{topRated.avgRating.toFixed(2)}</div>
                            <div className="spotlight-lbl">Avg</div>
                          </div>
                        </div>
                      )}

                      <div className="spotlight-row">
                        <div>
                          <div className="spotlight-name">{topScorer?.sub || '—'}</div>
                          <div className="spotlight-sub">Top Scorer</div>
                        </div>
                        <div className="spotlight-metric">
                          <div className="spotlight-val">{topScorer?.label || '—'}</div>
                          <div className="spotlight-lbl">Goals</div>
                        </div>
                      </div>

                      <div className="spotlight-row">
                        <div>
                          <div className="spotlight-name">{topPoss?.sub || '—'}</div>
                          <div className="spotlight-sub">Highest Possession</div>
                        </div>
                        <div className="spotlight-metric">
                          <div className="spotlight-val">{topPoss?.label || '—'}</div>
                          <div className="spotlight-lbl">Possession</div>
                        </div>
                      </div>
                    </div>

                    <div className="section-card">
                      <div className="card-header">
                        <h2>Next Matches</h2>
                        <button type="button" className="link-btn" onClick={() => setTab('matches')}>
                          Fixtures →
                        </button>
                      </div>
                      {upcomingMatches.length === 0 ? (
                        <p className="muted">No scheduled fixtures left.</p>
                      ) : (
                        upcomingMatches.slice(0, 3).map((m) => (
                          <div className="match-item" key={m.id}>
                            <span>
                              <span className="pill-tag">{m.stage === 'league' ? `MD${m.matchday}` : m.stage.toUpperCase()}</span>
                              <b className="team-name-bold">{nameOf(m.home_id)}</b> vs <b className="team-name-bold">{nameOf(m.away_id)}</b>
                            </span>
                            <span className="score-chip">VS</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>
              </>
            )}

            {tab === 'h2h' && (
              <>
                <H2HComparator
                  players={scopedPlayers}
                  standings={standings}
                  matches={matches}
                  getCrest={getPlayerCrest}
                />
              </>
            )}

            {tab === 'standings' && (
              <section className="section-card">
                <div className="card-header">
                  <h2>Full League Standings</h2>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() =>
                      downloadStatPng({
                        filename: "full-league-standings.png",
                        title: "Full League Standings",
                        subtitle: "Complete Standings Table",
                        columns: ["#", "Player", "P", "W", "D", "L", "GF", "GA", "GD", "PTS"],
                        rows: standings.map((p, idx) => ({
                          crest: getPlayerCrest(p),
                          cells: [idx + 1, String(p.name || "").replace(/[–—-]+$/g, "").trim(), p.mp ?? 0, p.w, p.d, p.l, p.gf, p.ga, p.gd, p.pts],
                        })),
                      })
                    }
                  >
                    Download PNG
                  </button>
                </div>
                {renderStandingsTable(null)}
              </section>
            )}

            {tab === 'stats' && (
              <>


                <section className="section-card">
                  <div className="card-header">
                        <h2>Stat Leaders</h2>
                      </div>
                  <div className="leader-groups">
                    {leaders.map((group) => {
                      const items = group.items || []
                      const activeIdx = items.length > 0 ? ((carouselIndices[group.id] || 0) % items.length) : 0
                      const currentItem = items[activeIdx]
                      return (
                        <div
                          className="leader-group"
                          key={group.id}
                          onMouseEnter={() => setPausedGroupId(group.id)}
                          onMouseLeave={() => setPausedGroupId(null)}
                        >
                          <div className="leader-group-head">
                            <div>
                              <h3 className="leader-group-title">{group.title}</h3>
                              <span className="leader-group-sub">
                                {items.length > 0 ? `${activeIdx + 1} / ${items.length} stats` : ""}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() =>
                                downloadStatPng({
                                  filename: `${group.id || group.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-stats.png`,
                                  title: group.title,
                                  subtitle: group.subtitle || "Category Leaders",
                                  cards: items.map((item) => ({
                                    k: item.title,
                                    v: item.label,
                                    m: item.sub && item.sub !== "—" ? item.sub : "",
                                    crest: item.crest || "",
                                  })),
                                })
                              }
                            >
                              Download PNG
                            </button>
                          </div>

                          {currentItem && (
                            <div className="category-carousel-viewport">
                              <div
                                className="category-carousel-track"
                                style={{ transform: `translateX(-${activeIdx * 100}%)` }}
                              >
                                {items.map((item) => (
                                  <div className="category-carousel-slide" key={item.title}>
                                    <button
                                      type="button"
                                      className="stat-tile stat-tile-btn category-showcase-box"
                                      onClick={() => setActiveLeaderStat({ ...item, groupTitle: group.title })}
                                    >
                                      <div className="category-showcase-top">
                                        <span className="stat-tile-k">{item.title}</span>
                                        <span className="category-badge">{group.title}</span>
                                      </div>
                                      <div className="stat-tile-v">{item.label}</div>
                                      <div className="stat-tile-s">{item.sub}</div>
                                      <span className="stat-tile-hint">Tap for leader rankings →</span>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {items.length > 1 && (
                            <div className="category-carousel-nav" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 10 }}>
                              <button
                                type="button"
                                className="category-nav-btn"
                                aria-label={`Previous ${group.title} stat`}
                                onClick={() =>
                                  setCarouselIndices((prev) => ({
                                    ...prev,
                                    [group.id]: ((prev[group.id] || 0) - 1 + items.length) % items.length,
                                  }))
                                }
                                style={{ padding: "2px 8px", borderRadius: 8, fontWeight: 700 }}
                              >
                                ‹
                              </button>
                              <div className="category-carousel-dots" aria-label={`${group.title} indicators`} style={{ marginTop: 0 }}>
                                {items.map((item, idx) => (
                                  <button
                                    type="button"
                                    key={item.title}
                                    aria-label={`Show ${item.title}`}
                                    className={`category-dot ${idx === activeIdx ? "is-active" : ""}`}
                                    onClick={() =>
                                      setCarouselIndices((prev) => ({ ...prev, [group.id]: idx }))
                                    }
                                  />
                                ))}
                              </div>
                              <button
                                type="button"
                                className="category-nav-btn"
                                aria-label={`Next ${group.title} stat`}
                                onClick={() =>
                                  setCarouselIndices((prev) => ({
                                    ...prev,
                                    [group.id]: ((prev[group.id] || 0) + 1) % items.length,
                                  }))
                                }
                                style={{ padding: "2px 8px", borderRadius: 8, fontWeight: 700 }}
                              >
                                ›
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            className="category-full-btn"
                            onClick={() => setCategoryModal(group)}
                          >
                            Show Full {group.title}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>

                <section className="section-card">
                  <div className="card-header">
                        <h2>Player Totals Breakdown</h2>
                        <button type="button" className="link-btn" onClick={() => downloadStatPng({
                          filename: "player-totals-breakdown.png",
                          title: "Player Totals Breakdown",
                          subtitle: "Goals, Assists, Passes, Tackles & Saves",
                          columns: ["Player", "W", "GF", "Assists", "Tackles", "Saves"],
                          rows: standings.map((p) => ({
                            crest: getPlayerCrest(p),
                            cells: [String(p.name || "").replace(/[–—-]+$/g, "").trim(), p.w, p.gf, p.statTotals.assists ?? 0, p.statTotals.tackles ?? 0, p.statTotals.saves ?? 0],
                          }))
                        })}>Download PNG</button>
                      </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th className="sticky-col">Player</th>
                          <th className="num">W</th>
                          <th className="num">GF</th>
                          <th className="num">Poss %</th>
                          <th className="num">SOT</th>
                          <th className="num">Pass</th>
                          <th className="num">Tackles</th>
                          <th className="num">Saves</th>
                        </tr>
                      </thead>
                      <tbody>
                        {standings.map((p) => {
                          const avgPoss = p.statCounts.possession
                            ? (p.statTotals.possession / p.statCounts.possession).toFixed(1)
                            : '—'
                          return (
                            <tr key={p.id}>
                              <td className="sticky-col"><span className="team-name-bold">{p.name}</span></td>
                              <td className="num">{p.w}</td>
                              <td className="num">{p.gf}</td>
                              <td className="num">{avgPoss}</td>
                              <td className="num">{p.statTotals.shots_on_target ?? 0}</td>
                              <td className="num">{p.statTotals.successful_passes ?? 0}</td>
                              <td className="num">{p.statTotals.tackles ?? 0}</td>
                              <td className="num">{p.statTotals.saves ?? 0}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="section-card">
                  <div className="card-header">
                    <h2>Full Match Stats Breakdown</h2>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() =>
                        downloadStatPng({
                          filename: "full-match-stats.png",
                          title: "Full Match Stats Breakdown",
                          subtitle: "Shots, Passing, Defense & Set Pieces",
                          columns: ["#", "Player", "Shots", "SoT", "Pass %", "Int", "Tkl", "Cor", "Crs", "FK", "Fls", "Off"],
                          rows: statCategories.map((r, idx) => ({
                            crest: r.crest,
                            cells: [
                              idx + 1,
                              r.name,
                              r.shotsTotal,
                              r.sotTotal,
                              r.passAcc,
                              r.interceptionsTotal,
                              r.tacklesTotal,
                              r.cornersTotal,
                              r.crossesTotal,
                              r.freeKicksTotal,
                              r.foulsTotal,
                              r.offsidesTotal,
                            ],
                          })),
                        })
                      }
                    >
                      Download PNG
                    </button>
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Player</th>
                          <th className="num">Shots</th>
                          <th className="num">SoT</th>
                          <th className="num">Shot Acc</th>
                          <th className="num">Passes</th>
                          <th className="num">Succ. Pass</th>
                          <th className="num">Pass Acc</th>
                          <th className="num">Int</th>
                          <th className="num">Tkl</th>
                          <th className="num">Corners</th>
                          <th className="num">Crosses</th>
                          <th className="num">Free Kicks</th>
                          <th className="num">Fouls</th>
                          <th className="num">Offsides</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statCategories.map((r, idx) => (
                          <tr key={r.id || r.name}>
                            <td className="num">{idx + 1}</td>
                            <td>
                              <span className="ct-stat-player-cell">
                                {(r.crest || getPlayerCrest?.(r)) && (
                                  <img
                                    src={r.crest || getPlayerCrest(r)}
                                    alt={r.name ? `${r.name} crest` : ""}
                                    className="ct-stat-crest"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                  />
                                )}
                                <b>{r.name}</b>
                              </span>
                            </td>
                            <td className="num">{r.shotsTotal}</td>
                            <td className="num">{r.sotTotal}</td>
                            <td className="num">{r.shotAcc}</td>
                            <td className="num">{r.passesTotal}</td>
                            <td className="num">{r.succPassesTotal}</td>
                            <td className="num">{r.passAcc}</td>
                            <td className="num">{r.interceptionsTotal}</td>
                            <td className="num">{r.tacklesTotal}</td>
                            <td className="num">{r.cornersTotal}</td>
                            <td className="num">{r.crossesTotal}</td>
                            <td className="num">{r.freeKicksTotal}</td>
                            <td className="num">{r.foulsTotal}</td>
                            <td className="num">{r.offsidesTotal}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {tab === 'ratings' && (
              <section className="section-card">
                <div className="card-header">
                      <h2>Team-Scoped Player Ratings</h2>
                      <button type="button" className="link-btn" onClick={() => downloadStatPng({
                        filename: "player-ratings.png",
                        title: "Player Ratings",
                        subtitle: teamFilter === "ALL" ? "All Teams" : teamFilter,
                        columns: ["#", "Player", "Team", "Apps", "Avg", "Range"],
                        rows: filteredRatings.map((item, idx) => ({
                          crest: resolveCrestForEntity({ name: item.player_name, teamName: item.team_name, playersList: players }),
                          cells: [idx + 1, item.player_name, item.team_name, item.appearances ?? item.apps ?? 0, item.avgRating.toFixed(2), `${item.minRating} – ${item.maxRating}`],
                        }))
                      })}>Download PNG</button>
                    </div>
                <p className="muted" style={{ marginBottom: 10 }}>
                  Grouped by team + player so identical names on different teams stay completely separate.
                </p>
                <div className="nav-pills" style={{ marginBottom: 12 }}>
                  {ratingTeams.map((t) => (
                    <button
                      type="button"
                      key={t}
                      className={`nav-pill ${teamFilter === t ? 'active' : ''}`}
                      onClick={() => setTeamFilter(t)}
                    >
                      {t === 'ALL' ? 'All Teams' : t}
                    </button>
                  ))}
                </div>

                {filteredRatings.length === 0 ? (
                  <p className="muted">No player ratings uploaded yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th className="sticky-col">Player</th>
                          <th>Team</th>
                          <th className="num">Apps</th>
                          <th className="num">Avg Rating</th>
                          <th className="num">Range</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRatings.map((item, idx) => (
                          <tr key={`${item.team_name}::${item.player_name}`}>
                            <td><span className="pos-num">{idx + 1}</span></td>
                            <td className="sticky-col"><span className="team-name-bold">{item.player_name}</span></td>
                            <td><span className="pill-tag">{item.team_name}</span></td>
                            <td className="num">{item.appearances}</td>
                            <td className="num"><b>{item.avgRating.toFixed(2)}</b></td>
                            <td className="num">{item.minRating} – {item.maxRating}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {tab === 'matchdays' && (
              <>
                <section className="section-card">
                  <div className="card-header">
                    <h2>{`Matchdays Hub (${fixturesPerMd} Fixtures / Matchday)`}</h2>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setTab('matches')}
                    >
                      All Matches →
                    </button>
                  </div>
                  <p className="muted" style={{ marginBottom: 12 }}>
                    Select any matchday to view scheduled fixtures or completed scores and download a branded PNG card.
                  </p>
                  {matchdayGroups.length === 0 ? (
                    <p className="muted">No matchdays scheduled yet.</p>
                  ) : (
                    <div className="nav-pills" style={{ marginBottom: 14, flexWrap: "wrap" }}>
                      {matchdayGroups.map((g) => (
                        <button
                          type="button"
                          key={g.matchday}
                          className={`nav-pill ${activeMatchdayGroup.matchday === g.matchday ? 'active' : ''}`}
                          onClick={() => setSelectedMatchday(g.matchday)}
                        >
                          MD {g.matchday} ({g.playedCount}/{g.totalCount})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="card-header" style={{ marginTop: 6 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>
                        Matchday {activeMatchdayGroup.matchday}{" "}
                        <span className="pill-tag" style={{ marginLeft: 8 }}>
                          {activeMatchdayGroup.isCompleted
                            ? "Completed"
                            : activeMatchdayGroup.playedCount > 0
                            ? `In Progress (${activeMatchdayGroup.playedCount}/${activeMatchdayGroup.totalCount})`
                            : "Upcoming"}
                        </span>
                      </h3>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          const fixtureRows = activeMatchdayGroup.fixtures.map((m) => {
                            const homeObj = players.find((pl) => pl.id === m.home_id) || { name: nameOf(m.home_id) }
                            const awayObj = players.find((pl) => pl.id === m.away_id) || { name: nameOf(m.away_id) }
                            const played = m.status === "played" && m.home_score != null && m.away_score != null
                            return {
                              homeName: homeObj.name,
                              awayName: awayObj.name,
                              homeCrest: getPlayerCrest(homeObj),
                              awayCrest: getPlayerCrest(awayObj),
                              isPlayed: played,
                              statusLabel: played ? `${m.home_score} - ${m.away_score}` : "VS",
                            }
                          })

                          downloadStatPng({
                            filename: `matchday-${activeMatchdayGroup.matchday}-fixtures.png`,
                            title: `Matchday ${activeMatchdayGroup.matchday} Fixtures`,
                            subtitle: `${activeMatchdayGroup.fixtures.length} Scheduled Games`,
                            fixtureRows,
                          })
                        }}
                      >
                        Download Fixtures PNG
                      </button>

                      {activeMatchdayGroup.playedCount > 0 && (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => {
                            const playedRows = activeMatchdayGroup.fixtures
                              .filter((m) => m.status === "played" && m.home_score != null && m.away_score != null)
                              .map((m) => {
                                const homeObj = players.find((pl) => pl.id === m.home_id) || { name: nameOf(m.home_id) }
                                const awayObj = players.find((pl) => pl.id === m.away_id) || { name: nameOf(m.away_id) }
                                return {
                                  homeName: homeObj.name,
                                  awayName: awayObj.name,
                                  homeCrest: getPlayerCrest(homeObj),
                                  awayCrest: getPlayerCrest(awayObj),
                                  isPlayed: true,
                                  statusLabel: `${m.home_score} - ${m.away_score}`,
                                }
                              })

                            downloadStatPng({
                              filename: `matchday-${activeMatchdayGroup.matchday}-${activeMatchdayGroup.isCompleted ? "results" : "scores"}.png`,
                              title: activeMatchdayGroup.isCompleted
                                ? `Matchday ${activeMatchdayGroup.matchday} Full Results`
                                : `Matchday ${activeMatchdayGroup.matchday} Completed Scores`,
                              subtitle: `${playedRows.length} of ${activeMatchdayGroup.fixtures.length} Matches Completed`,
                              fixtureRows: playedRows,
                            })
                          }}
                        >
                          {activeMatchdayGroup.isCompleted ? "Download Results PNG" : "Download Scores PNG"}
                        </button>
                      )}
                    </div>
                  </div>

                  {activeMatchdayGroup.fixtures.length === 0 ? (
                    <p className="muted">No fixtures in this matchday yet.</p>
                  ) : (
                    activeMatchdayGroup.fixtures.map((m, idx) => {
                      const homeObj = players.find((pl) => pl.id === m.home_id) || { name: nameOf(m.home_id) }
                      const awayObj = players.find((pl) => pl.id === m.away_id) || { name: nameOf(m.away_id) }
                      const played = m.status === "played" && m.home_score != null && m.away_score != null
                      return (
                        <div className="match-item match-item-side" key={m.id || idx}>
                          <span className="pill-tag match-slot-pill">MD{activeMatchdayGroup.matchday} · #{idx + 1}</span>
                          <div className="match-side-home">
                            <b className="team-name-bold match-side-name">{homeObj.name}</b>
                            <CrestIcon player={homeObj} />
                          </div>
                          <div className="match-vs-line">
                            <span className="score-chip match-side-score">
                              {played ? `${m.home_score} - ${m.away_score}` : "VS"}
                            </span>
                          </div>
                          <div className="match-side-away">
                            <CrestIcon player={awayObj} />
                            <b className="team-name-bold match-side-name">{awayObj.name}</b>
                          </div>
                        </div>
                      )
                    })
                  )}
                </section>
              </>
            )}

            {tab === 'matches' && (
              <>
                <section className="section-card">
                  <div className="card-header"><h2>Recent Results ({playedMatches.length})</h2></div>
                  {playedMatches.length === 0 && <p className="muted">No matches played yet.</p>}
                  {playedMatches.map((m) => (
                    <div className="match-item" key={m.id}>
                      <span>
                        <span className="pill-tag">{m.stage === 'league' ? `MD${m.matchday}` : m.stage.toUpperCase()}</span>
                        <b className="team-name-bold">{nameOf(m.home_id)}</b> vs <b className="team-name-bold">{nameOf(m.away_id)}</b>
                      </span>
                      <span className="score-chip">
                        {m.home_score} - {m.away_score}
                        {m.home_pens != null && m.away_pens != null ? ` (${m.home_pens}-${m.away_pens}p)` : ''}
                      </span>
                    </div>
                  ))}
                </section>

                <section className="section-card">
                  <div className="card-header"><h2>Upcoming Fixtures ({upcomingMatches.length})</h2></div>
                  {upcomingMatches.length === 0 && <p className="muted">No scheduled fixtures left.</p>}
                  {upcomingMatches.map((m) => (
                    <div className="match-item" key={m.id}>
                      <span>
                        <span className="pill-tag">{m.stage === 'league' ? `MD${m.matchday}` : m.stage.toUpperCase()}</span>
                        <b className="team-name-bold">{nameOf(m.home_id)}</b> vs <b className="team-name-bold">{nameOf(m.away_id)}</b>
                      </span>
                      <span className="muted">Scheduled</span>
                    </div>
                  ))}
                </section>
              </>
            )}

            {tab === 'knockout' && (
              <section className="section-card knockout-bracket-card">
                <div className="card-header">
                  <h2>Knockout Bracket</h2>
                  <span className="pill-tag">{knockoutMatches.length} Ties</span>
                </div>
                {knockoutMatches.length === 0 ? (
                  <p className="muted">No knockout bracket generated yet.</p>
                ) : (
                  (() => {
                    const roundOrder = ["RO32", "RO16", "KO8", "QF", "SF", "FINAL"];
                    const getRoundKey = (m) => {
                      const raw = String(m.round || m.stage || "KNOCKOUT").toUpperCase();
                      if (raw === "KNOCKOUT" && m.matchday) return `MD${m.matchday}`;
                      return raw;
                    };
                    const grouped = new Map();
                    for (const m of knockoutMatches) {
                      const rk = getRoundKey(m);
                      if (!grouped.has(rk)) grouped.set(rk, []);
                      grouped.get(rk).push(m);
                    }
                    const cols = Array.from(grouped.entries()).sort((a, b) => {
                      const ia = roundOrder.indexOf(a[0]);
                      const ib = roundOrder.indexOf(b[0]);
                      if (ia !== -1 && ib !== -1) return ia - ib;
                      if (ia !== -1) return -1;
                      if (ib !== -1) return 1;
                      return a[0].localeCompare(b[0]);
                    });
                    const getWinnerSide = (m) => {
                      if (m.status !== "played" || m.home_score == null || m.away_score == null) return null;
                      if (Number(m.home_score) > Number(m.away_score)) return "home";
                      if (Number(m.away_score) > Number(m.home_score)) return "away";
                      if (m.home_pens != null && m.away_pens != null && Number(m.home_pens) !== Number(m.away_pens)) {
                        return Number(m.home_pens) > Number(m.away_pens) ? "home" : "away";
                      }
                      return null;
                    };
                    return (
                      <div className="ko-bracket-grid">
                        {cols.map(([roundLabel, ties], colIdx) => {
                          const hasNextCol = colIdx < cols.length - 1;
                          return (
                            <div className="ko-round-col" key={roundLabel}>
                              <div className="ko-round-title">{roundLabel}</div>
                              <div className="ko-round-ties">
                                {ties.map((m, idx) => {
                                  const win = getWinnerSide(m);
                                  const homeWon = win === "home";
                                  const awayWon = win === "away";
                                  const homeLost = win === "away";
                                  const awayLost = win === "home";
                                  const hasDecidedWinner = Boolean(win);
                                  const hp = (players || []).find((p) => String(p.id) === String(m.home_id)) || { name: nameOf(m.home_id) || "TBD" };
                                  const ap = (players || []).find((p) => String(p.id) === String(m.away_id)) || { name: nameOf(m.away_id) || "TBD" };
                                  return (
                                    <div
                                      className={`ko-tie-card ${hasDecidedWinner ? "is-decided" : ""} ${hasNextCol ? "has-next-round" : ""}`}
                                      key={m.id || `${roundLabel}-${idx}`}
                                    >
                                      <div className={`ko-team-row ${homeWon ? "is-winner is-advancing" : ""} ${homeLost ? "is-eliminated" : ""}`}>
                                        <span className="ko-team-left">
                                          <CrestIcon player={hp} />
                                          <span className="ko-team-name">{m.home_id ? nameOf(m.home_id) : "TBD"}</span>
                                        </span>
                                        <span className="ko-team-score">
                                          {m.status === "played" && m.home_score != null ? m.home_score : "-"}
                                          {m.home_pens != null ? ` (${m.home_pens}p)` : ""}
                                        </span>
                                      </div>
                                      <div className={`ko-team-row ${awayWon ? "is-winner is-advancing" : ""} ${awayLost ? "is-eliminated" : ""}`}>
                                        <span className="ko-team-left">
                                          <CrestIcon player={ap} />
                                          <span className="ko-team-name">{m.away_id ? nameOf(m.away_id) : "TBD"}</span>
                                        </span>
                                        <span className="ko-team-score">
                                          {m.status === "played" && m.away_score != null ? m.away_score : "-"}
                                          {m.away_pens != null ? ` (${m.away_pens}p)` : ""}
                                        </span>
                                      </div>
                                      {hasNextCol && (
                                        <div className={`ko-line-track ${hasDecidedWinner ? "is-progressing" : ""}`} aria-hidden="true">
                                          <span className="ko-line-pulse" />
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                )}
              </section>
            )}

            {tab === 'ai' && (
              <section className="ai-page-shell" aria-label="Dedicated AI Assistant Page">
                <div className="ai-page-top">
                  <div>
                    <h2 className="ai-page-title">eFootball Tournament AI</h2>
                    <p className="ai-page-sub">Instant tournament answers grounded in live standings, stats, and ratings</p>
                  </div>
                  <button type="button" className="link-btn" onClick={() => setTab('home')}>
                    ← Back to Hub
                  </button>
                </div>

                <div className="ai-page-messages">
                  {messages.map((m, i) => (
                    <div className={`gpt-msg ${m.role} ${m.fresh ? 'ai-answer-landed' : ''}`} key={i}>{m.text}</div>
                  ))}
                  {chatBusy && (
                    <div className="gpt-msg bot ai-thinking-bubble" aria-live="polite">
                      <span className="ai-thinking-label">Checking tournament records</span>
                      <span className="ai-thinking-dots" aria-hidden="true">
                        <i /><i /><i />
                      </span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="gpt-bottom">
                  <div className="gpt-chips">
                    <button type="button" className="gpt-chip" disabled={chatBusy} onClick={() => askText('Who is currently 1st in the standings?')}>
                      Who is 1st?
                    </button>
                    <button type="button" className="gpt-chip" disabled={chatBusy} onClick={() => askText('Who is the top scorer?')}>
                      Top scorer
                    </button>
                    <button type="button" className="gpt-chip" disabled={chatBusy} onClick={() => askText('Who has the highest average player rating by team?')}>
                      Highest player ratings
                    </button>
                    <button type="button" className="gpt-chip" disabled={chatBusy} onClick={() => askText('What are the played match results so far?')}>
                      Played results
                    </button>
                  </div>

                  <form
                    className="gpt-composer"
                    onSubmit={(e) => {
                      e.preventDefault()
                      askText(question)
                    }}
                  >
                    <textarea
                      placeholder="Ask anything about this tournament..."
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          askText(question)
                        }
                      }}
                      disabled={chatBusy}
                    />
                    <button type="submit" className="gpt-send" disabled={chatBusy || !question.trim()}>
                      Send
                    </button>
                  </form>
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </main>

      {categoryModal && (
        <div
          className="leader-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Full ${categoryModal.title}`}
          onClick={() => setCategoryModal(null)}
        >
          <div className="leader-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="leader-modal-head">
              <div>
                <div className="leader-modal-eyebrow">Complete Category Breakdown</div>
                <h3 className="leader-modal-title">{categoryModal.title}</h3>
                <p className="leader-modal-desc">
                  All statistics in {categoryModal.title}. Tap any stat to view full rankings.
                </p>
              </div>
              <button
                type="button"
                className="leader-modal-close"
                aria-label="Close category statistics"
                onClick={() => setCategoryModal(null)}
              >
                ✕
              </button>
            </div>

            <div className="category-modal-grid">
              {(categoryModal.items || []).map((st) => (
                <button
                  type="button"
                  className="category-modal-stat-card"
                  key={st.title}
                  onClick={() => {
                    const groupTitle = categoryModal.title
                    setCategoryModal(null)
                    setActiveLeaderStat({ ...st, groupTitle })
                  }}
                >
                  <div className="category-modal-stat-name">{st.title}</div>
                  <div className="category-modal-stat-val">{st.label}</div>
                  <div className="category-modal-stat-sub">{st.sub}</div>
                  {st.description && <div className="category-modal-stat-desc">{st.description}</div>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeLeaderStat && (
        <div
          className="leader-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activeLeaderStat.title}
          onClick={() => setActiveLeaderStat(null)}
        >
          <div className="leader-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="leader-modal-head">
              <div>
                <div className="leader-modal-eyebrow">{activeLeaderStat.groupTitle}</div>
                <h3 className="leader-modal-title">{activeLeaderStat.title}</h3>
                {activeLeaderStat.description && (
                  <p className="leader-modal-desc">{activeLeaderStat.description}</p>
                )}
              </div>
              <button
                  type="button"
                  className="leader-modal-close"
                  aria-label="Close stat leaderboard"
                  onClick={() => setActiveLeaderStat(null)}
                >
                  ✕
                </button>
            </div>

            <div className="leader-modal-list">
              {(activeLeaderStat.ranking || []).length === 0 ? (
                <p className="muted">No recorded data for this stat yet.</p>
              ) : (
                activeLeaderStat.ranking.map((entry, idx) => (
                  <div className={`leader-modal-row ${idx === 0 ? "is-top" : ""}`} key={entry.id || entry.name || idx}>
                    <span className="leader-modal-rank">#{idx + 1}</span>
                    <span className="leader-modal-crest-wrap">
                      {entry.crest ? (
                        <img src={entry.crest} alt="" className="leader-modal-crest" />
                      ) : (
                        <span className="crest-fallback">FC</span>
                      )}
                    </span>
                    <div className="leader-modal-player">
                      <div className="leader-modal-name">{entry.name}</div>
                      {entry.meta && <div className="leader-modal-meta">{entry.meta}</div>}
                    </div>
                    <div className="leader-modal-val">{entry.valueText}</div>
                  </div>
                ))
              )}
            </div>
                {(activeLeaderStat.ranking || []).length > 0 && (
                  <button
                    type="button"
                    className="leader-modal-fab"
                    aria-label="Download ranking as PNG"
                    onClick={() =>
                      downloadStatPng({
                        filename: `${activeLeaderStat.groupTitle || "stat"}-${activeLeaderStat.title || "ranking"}.png`
                          .toLowerCase()
                          .replace(/[^a-z0-9.-]+/g, "-"),
                        title: activeLeaderStat.title || "Stat Leaderboard",
                        subtitle: activeLeaderStat.description || activeLeaderStat.groupTitle || "League Statistics",
                        columns: ["Rank", "Player / Club", "Details", activeLeaderStat.title || "Value"],
                        rows: (activeLeaderStat.ranking || []).map((entry, idx) => ({
                          crest: entry.crest || "",
                          cells: [
                            `#${idx + 1}`,
                            entry.name || "—",
                            entry.meta || "—",
                            entry.valueText || "—",
                          ],
                        })),
                      })
                    }
                  >
                    Download PNG
                  </button>
                )}
          </div>
        </div>
      )}
    </>
  )
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: "" }
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Unexpected render error" }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, fontFamily: "sans-serif" }}>
          <h2>Low-Signal / Render Recovery</h2>
          <p>{this.state.message}</p>
          <button type="button" onClick={() => window.location.reload()}>Retry</button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true)

  useEffect(() => {
    return subscribeConnection(({ online }) => {
      setIsOnline(online)
      if (online) {
        window.location.reload()
      }
    })
  }, [])

  return (
    <AppErrorBoundary>
      {!isOnline && (
        <div style={{ padding: "10px 16px", background: "#fef3c7", color: "#78350f", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Weak or offline signal — waiting for connection.</span>
          <button type="button" onClick={() => window.location.reload()}>Retry</button>
  
      {activeLeaderStat && (
        <div
          className="leader-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activeLeaderStat.title}
          onClick={() => setActiveLeaderStat(null)}
        >
          <div className="leader-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="leader-modal-head">
              <div>
                <div className="leader-modal-eyebrow">{activeLeaderStat.groupTitle}</div>
                <h3 className="leader-modal-title">{activeLeaderStat.title}</h3>
                {activeLeaderStat.description && (
                  <p className="leader-modal-desc">{activeLeaderStat.description}</p>
                )}
              </div>
              <button
                type="button"
                className="leader-modal-close"
                aria-label="Close stat leaderboard"
                onClick={() => setActiveLeaderStat(null)}
              >
                ✕
              </button>
            </div>

            <div className="leader-modal-list">
              {(activeLeaderStat.ranking || []).length === 0 ? (
                <p className="muted">No recorded data for this stat yet.</p>
              ) : (
                activeLeaderStat.ranking.map((entry, idx) => (
                  <div className={`leader-modal-row ${idx === 0 ? "is-top" : ""}`} key={entry.id || entry.name || idx}>
                    <span className="leader-modal-rank">#{idx + 1}</span>
                    <span className="leader-modal-crest-wrap">
                      {entry.crest ? (
                        <img src={entry.crest} alt="" className="leader-modal-crest" />
                      ) : (
                        <span className="crest-fallback">FC</span>
                      )}
                    </span>
                    <div className="leader-modal-player">
                      <div className="leader-modal-name">{entry.name}</div>
                      {entry.meta && <div className="leader-modal-meta">{entry.meta}</div>}
                    </div>
                    <div className="leader-modal-val">{entry.valueText}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      </div>
      )}
      <BrowserRouter>
        <Routes>
          <Route
            path="/admin"
            element={
              <>
                <PwaInstallWidget isAdmin />
                <Admin />
              </>
            }
          />
          <Route
            path="*"
            element={
              <>
                <BgMusicPlayer />
                <PwaInstallWidget />
                <VisitorHome />
              </>
            }
          />
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  )
}
