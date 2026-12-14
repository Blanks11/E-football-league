import { crestInitials, markCrestBroken } from './crests.js'
const load = src => new Promise(done => {
  if (!src) return done(null)
  const i = new Image()
  i.crossOrigin = 'anonymous'
  i.onload = () => done(i)
  i.onerror = () => { markCrestBroken(src); done(null) }
  i.src = src
})
const THEMES = {
  light: { bg: '#c7cbd7', card: '#dde0e9', ink: '#06066b', soft: '#06066b', note: '#06066b', head: '#06066b', headInk: '#ffffff', hi: '#ffd21f', hiInk: '#06066b', top: '#f3e49a', topInk: '#06066b' },
  dark: { bg: '#111318', card: '#1d2129', ink: '#f3f4f6', soft: '#9ca3af', head: '#2b303c', headInk: '#ffffff', hi: '#e5e7eb', hiInk: '#111318' },
}

export async function downloadStatPng({ filename, title, subtitle, columns = [], rows = [], cards, fixtureRows }) {
  const c = THEMES[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light']
  const items = fixtureRows || (cards?.length ? cards : rows)
  const urls = [...new Set(items.flatMap(x => [x.crest, x.homeCrest, x.awayCrest]).filter(Boolean))]
  const images = new Map(await Promise.all(urls.map(async u => [u, await load(u)])))
  const logo = await load('/hero-logo.png')
  await document.fonts?.ready
  const W = 1080, P = 44, top = 250
  const step = fixtureRows ? 148 : cards?.length ? 124 : 72
  const H = top + Math.max(items.length, 1) * step + (fixtureRows || cards?.length ? 0 : 56) + 100
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return
  const box = (x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
  const text = (s, x, y, size, color, align = 'left', max) => {
    g.font = '800 ' + size + 'px "Space Grotesk", system-ui, sans-serif'
    g.fillStyle = color
    g.textAlign = align
    g.fillText(String(s ?? '-'), x, y, max)
  }
  const crest = (url, x, y, size, label) => {
    const i = images.get(url)
    if (!i) {
      if (label === undefined) return
      g.beginPath()
      g.arc(x, y, size / 2, 0, Math.PI * 2)
      g.fillStyle = c.head
      g.fill()
      text(crestInitials(label), x, y + size * 0.14, Math.round(size * 0.4), c.headInk, 'center', size * 0.8)
      return
    }
    const iw = i.naturalWidth || i.width || size
    const ih = i.naturalHeight || i.height || size
    const k = size / Math.max(iw, ih)
    g.drawImage(i, x - iw * k / 2, y - ih * k / 2, iw * k, ih * k)
  }

  g.fillStyle = c.bg
  g.fillRect(0, 0, W, H)
  box(0, 0, W, 210, [0, 0, 48, 48], c.head)
  box(P, 34, 120, 10, 5, '#ffd21f')
  text(title, P, 118, 52, c.headInk, 'left', W - P * 2)
  text(subtitle || 'eFootball League Hub', P, 166, 24, c.headInk, 'left', W - P * 2)

  const cols = columns.length
  const nameAt = columns.findIndex(n => n === 'Player' || n === 'Player / Club')
  const unit = (W - P * 2 - 40) / (cols + 2.4 + (columns.includes('Last 3') ? 0.2 : 0))
  const colX = i => P + 20 + unit * (i + (nameAt >= 0 && i > nameAt ? 2.4 : 0))
  let y = top
  if (!fixtureRows && !cards?.length) {
    columns.forEach((n, i) => text(n, colX(i), y + 24, 20, c.soft, 'left', i === nameAt ? unit * 3.4 - 20 : unit - 8))
    y += 56
  }
  if (!items.length) text('Nothing to show yet', W / 2, y + 40, 28, c.soft, 'center')
  items.forEach((r, n) => {
    if (fixtureRows) {
      box(P, y, W - P * 2, 132, 34, c.card)
      crest(r.homeCrest, P + 60, y + 58, 64, r.homeName)
      crest(r.awayCrest, W - P - 60, y + 58, 64, r.awayName)
      text(r.homeName, P + 108, y + 68, 28, c.ink, 'left', 300)
      text(r.awayName, W - P - 108, y + 68, 28, c.ink, 'right', 300)
      box(W / 2 - 70, y + 30, 140, 56, 28, c.hi)
      text(r.statusLabel || 'VS', W / 2, y + 68, 28, c.hiInk, 'center', 120)
      if (r.note) text(r.note, W / 2, y + 114, 18, c.note || c.soft, 'center', W - P * 4)
    } else if (cards?.length) {
      box(P, y, W - P * 2, 108, 34, c.card)
      crest(r.crest, P + 60, y + 54, 62, r.m || r.k)
      text(r.k, P + 112, y + 42, 20, c.soft, 'left', 620)
      text(r.m, P + 112, y + 80, 26, c.ink, 'left', 620)
      text(r.v, W - P - 32, y + 70, 42, c.ink, 'right', 220)
    } else {
      const first = n === 0
      box(P, y, W - P * 2, 62, 31, first ? c.top || c.hi : c.card)
      r.cells.forEach((v, i) => {
        const ink = first ? c.topInk || c.hiInk : c.ink
        let x = colX(i)
        if (i === nameAt) { crest(r.crest, x + 18, y + 31, 36, v); x += 46 }
        if (i === nameAt && first && columns[nameAt] === 'Player') {
          g.font = '800 23px "Space Grotesk", system-ui, sans-serif'
          const cx = x + Math.min(g.measureText(String(v)).width, unit * 3.4 - 90) + 14
          const ck = 0.72
          g.beginPath()
          ;[[0, 40], [-2, 18], [9, 27], [17, 12], [25, 27], [36, 18], [34, 40]].forEach(([px, py], j) => g[j ? 'lineTo' : 'moveTo'](cx + px * ck, y + 40 - (40 - py) * ck))
          g.closePath()
          g.fillStyle = '#f5b800'
          g.fill()
          g.lineWidth = 1.5
          g.strokeStyle = '#7a5200'
          g.stroke()
          box(cx, y + 40 + 2 * ck, 34 * ck, 6 * ck, 2, '#7a5200')
          box(cx + 14 * ck, y + 40 - 11 * ck, 6 * ck, 6 * ck, 3, '#d7263d')
        }
        if (Array.isArray(v)) {
          // form guide: newest result is last and gets a ring
          v.forEach((res, j) => {
            const bx = x + j * 25
            const color = res === 'W' ? '#15803d' : res === 'L' ? '#dc2626' : '#6b7280'
            box(bx, y + 21, 20, 20, 5, color)
            text(res, bx + 10, y + 35, 12, '#ffffff', 'center')
            if (j === v.length - 1) {
              g.strokeStyle = color
              g.lineWidth = 1.5
              g.beginPath()
              g.roundRect(bx - 2, y + 19, 24, 24, 7)
              g.stroke()
            }
          })
          return
        }
        text(v, x, y + 40, 23, ink, 'left', i === nameAt ? unit * 3.4 - (first && columns[nameAt] === 'Player' ? 90 : 52) : unit - 8)
      })
    }
    y += step
  })
  text('eFootball League Hub', P, H - 42, 20, c.soft)
  if (logo) {
    box(W - P - 130, H - 92, 144, 80, 24, '#06066b')
    const k = Math.min(150 / logo.width, 60 / logo.height)
    g.drawImage(logo, W - P - logo.width * k, H - 24 - logo.height * k, logo.width * k, logo.height * k)
  }
  const a = document.createElement('a')
  a.download = filename || 'efootball.png'
  a.href = canvas.toDataURL('image/png')
  document.body.appendChild(a)
  a.click()
  a.remove()
}
