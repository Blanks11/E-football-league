// Builds src/crestData.js: crest links for the top 5 leagues, Inter Miami, Santos and Al Nassr.
// Run in Termux from the project folder:  node scripts/build-crests.mjs
// It asks Wikipedia for each club's logo, tests every link, and only keeps links that work.
import { writeFileSync } from "node:fs"

const OUT = process.env.OUT || "src/crestData.js"
const REPORT = process.env.REPORT || "scripts/crest-report.txt"
const UA = "EfootballLeagueCrestBuilder/1.0 (hobby league site admin tool)"

// [label, Wikipedia article title, aliases]
const LEAGUES = {
  "Premier League": [
    ["Arsenal", "Arsenal F.C.", ["Gunners"]],
    ["Aston Villa", "Aston Villa F.C.", ["Villa"]],
    ["Bournemouth", "AFC Bournemouth", ["AFC Bournemouth"]],
    ["Brentford", "Brentford F.C.", []],
    ["Brighton", "Brighton & Hove Albion F.C.", ["Brighton and Hove Albion", "Brighton & Hove Albion"]],
    ["Burnley", "Burnley F.C.", []],
    ["Chelsea", "Chelsea F.C.", []],
    ["Crystal Palace", "Crystal Palace F.C.", ["Palace"]],
    ["Everton", "Everton F.C.", []],
    ["Fulham", "Fulham F.C.", []],
    ["Leeds United", "Leeds United F.C.", ["Leeds"]],
    ["Liverpool", "Liverpool F.C.", ["LFC"]],
    ["Manchester City", "Manchester City F.C.", ["Man City", "City"]],
    ["Manchester United", "Manchester United F.C.", ["Man United", "Man Utd", "Man U"]],
    ["Newcastle United", "Newcastle United F.C.", ["Newcastle"]],
    ["Nottingham Forest", "Nottingham Forest F.C.", ["Forest", "Nottm Forest"]],
    ["Sunderland", "Sunderland A.F.C.", []],
    ["Tottenham Hotspur", "Tottenham Hotspur F.C.", ["Tottenham", "Spurs"]],
    ["West Ham United", "West Ham United F.C.", ["West Ham"]],
    ["Wolverhampton Wanderers", "Wolverhampton Wanderers F.C.", ["Wolves", "Wolverhampton"]],
  ],
  "La Liga": [
    ["Alaves", "Deportivo Alavés", ["Alavés"]],
    ["Athletic Club", "Athletic Bilbao", ["Athletic Bilbao", "Bilbao"]],
    ["Atletico Madrid", "Atlético Madrid", ["Atlético Madrid", "Atletico", "Athletico", "Athletico Madrid", "Atleti"]],
    ["Barcelona", "FC Barcelona", ["Barca", "Barça", "FC Barcelona"]],
    ["Celta Vigo", "RC Celta de Vigo", ["Celta"]],
    ["Elche", "Elche CF", []],
    ["Espanyol", "RCD Espanyol", []],
    ["Getafe", "Getafe CF", []],
    ["Girona", "Girona FC", []],
    ["Levante", "Levante UD", []],
    ["Mallorca", "RCD Mallorca", []],
    ["Osasuna", "CA Osasuna", []],
    ["Rayo Vallecano", "Rayo Vallecano", ["Rayo"]],
    ["Real Betis", "Real Betis", ["Betis"]],
    ["Real Madrid", "Real Madrid CF", ["Madrid"]],
    ["Real Oviedo", "Real Oviedo", ["Oviedo"]],
    ["Real Sociedad", "Real Sociedad", ["Sociedad"]],
    ["Sevilla", "Sevilla FC", []],
    ["Valencia", "Valencia CF", []],
    ["Villarreal", "Villarreal CF", []],
  ],
  "Serie A": [
    ["Atalanta", "Atalanta B.C.", []],
    ["Bologna", "Bologna F.C. 1909", []],
    ["Cagliari", "Cagliari Calcio", []],
    ["Como", "Como 1907", []],
    ["Cremonese", "U.S. Cremonese", []],
    ["Fiorentina", "ACF Fiorentina", []],
    ["Genoa", "Genoa CFC", []],
    ["Hellas Verona", "Hellas Verona FC", ["Verona"]],
    ["Inter Milan", "Inter Milan", ["Inter", "Internazionale"]],
    ["Juventus", "Juventus FC", ["Juve"]],
    ["Lazio", "SS Lazio", []],
    ["Lecce", "U.S. Lecce", []],
    ["AC Milan", "AC Milan", ["Milan"]],
    ["Napoli", "S.S.C. Napoli", ["SSC Napoli"]],
    ["Parma", "Parma Calcio 1913", []],
    ["Pisa", "Pisa SC", []],
    ["Roma", "AS Roma", ["AS Roma"]],
    ["Sassuolo", "U.S. Sassuolo Calcio", []],
    ["Torino", "Torino FC", []],
    ["Udinese", "Udinese Calcio", []],
  ],
  "Bundesliga": [
    ["Augsburg", "FC Augsburg", []],
    ["Union Berlin", "1. FC Union Berlin", []],
    ["Werder Bremen", "SV Werder Bremen", ["Bremen"]],
    ["Borussia Dortmund", "Borussia Dortmund", ["Dortmund", "BVB"]],
    ["Eintracht Frankfurt", "Eintracht Frankfurt", ["Frankfurt"]],
    ["Freiburg", "SC Freiburg", []],
    ["Hamburger SV", "Hamburger SV", ["Hamburg"]],
    ["Heidenheim", "1. FC Heidenheim", []],
    ["Hoffenheim", "TSG 1899 Hoffenheim", []],
    ["Koln", "1. FC Köln", ["Köln", "Cologne"]],
    ["RB Leipzig", "RB Leipzig", ["Leipzig"]],
    ["Bayer Leverkusen", "Bayer 04 Leverkusen", ["Leverkusen"]],
    ["Mainz 05", "1. FSV Mainz 05", ["Mainz"]],
    ["Borussia Monchengladbach", "Borussia Mönchengladbach", ["Gladbach", "Monchengladbach", "Mönchengladbach"]],
    ["Bayern Munich", "FC Bayern Munich", ["Bayern", "Bayern Munchen", "Bayern München"]],
    ["St. Pauli", "FC St. Pauli", ["St Pauli"]],
    ["Stuttgart", "VfB Stuttgart", []],
    ["Wolfsburg", "VfL Wolfsburg", []],
  ],
  "Ligue 1": [
    ["Angers", "Angers SCO", []],
    ["Auxerre", "AJ Auxerre", []],
    ["Brest", "Stade Brestois 29", []],
    ["Le Havre", "Le Havre AC", []],
    ["Lens", "RC Lens", []],
    ["Lille", "Lille OSC", []],
    ["Lorient", "FC Lorient", []],
    ["Lyon", "Olympique Lyonnais", ["Olympique Lyonnais"]],
    ["Marseille", "Olympique de Marseille", ["Olympique de Marseille", "OM"]],
    ["Metz", "FC Metz", []],
    ["Monaco", "AS Monaco FC", ["AS Monaco"]],
    ["Nantes", "FC Nantes", []],
    ["Nice", "OGC Nice", []],
    ["Paris FC", "Paris FC", []],
    ["Paris Saint-Germain", "Paris Saint-Germain F.C.", ["PSG", "Paris SG", "Paris Saint Germain"]],
    ["Rennes", "Stade Rennais F.C.", []],
    ["Strasbourg", "RC Strasbourg Alsace", []],
    ["Toulouse", "Toulouse FC", []],
  ],
  "MLS": [
    ["Inter Miami", "Inter Miami CF", ["Miami", "Inter Miami CF"]],
  ],
  "Other": [
    ["Santos", "Santos FC", []],
    ["Al Nassr", "Al Nassr FC", ["Al-Nassr", "Al Nasr", "Al Nasser", "Al-Nasser"]],
  ],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const headers = { "User-Agent": UA, "Api-User-Agent": UA }
const API = "https://en.wikipedia.org/w/api.php?format=json&redirects=1&action=query"

let apiFailures = 0
async function getJson(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, { headers })
      if (res.ok) return await res.json()
      if (res.status === 429 || res.status >= 500) await sleep(2000 * (attempt + 1))
    } catch {}
    await sleep(800 * (attempt + 1))
  }
  apiFailures++
  return null
}

// Method 1: the article's main image (works for clubs whose logo is the page image).
async function lookupMainImages(titles) {
  const found = new Map()
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20)
    const data = await getJson(
      `${API}&prop=pageimages&piprop=original%7Cthumbnail&pithumbsize=256&titles=${encodeURIComponent(batch.join("|"))}`
    )
    const q = data?.query
    if (!q) continue
    const hop = new Map((q.normalized || []).map((n) => [n.from, n.to]))
    const redir = new Map((q.redirects || []).map((r) => [r.from, r.to]))
    const byTitle = new Map(Object.values(q.pages || {}).map((p) => [p.title, p]))
    for (const t of batch) {
      let name = hop.get(t) || t
      name = redir.get(name) || name
      const page = byTitle.get(name)
      const url = page?.thumbnail?.source || page?.original?.source || ""
      if (url) found.set(t, { url: url.split("?")[0], via: "main image" })
    }
    await sleep(300)
  }
  return found
}

// Method 2: look through every file used in the article and pick the one that looks like the crest.
const NOISE =
  /(\bkits?\b|kit[ _](home|away|third)|shorts|socks|\bbody\b|pattern|\barm\b|flag|stadium|ground|\bpark\b|arena|photo|commons-logo|wiki|symbol|question|edit-|crystal[ _]clear|increase|decrease|steady|ambox|portal|padlock|\bcup\b|trophy|medal|pictogram|soccer ball|\bball\b|red pog|gnome|speaker|merge|split|disambig|folder|ooui|nuvola|protection|\binfo\b|template|\bstub\b|sound|audio|\bmap\b|location|badge of honour|champions|league logo|premier league|la liga|serie a|bundesliga|ligue 1)/i
const OLD = /(\b(19\d\d|200\d)\b|\d{4}\s?[-–]\s?\d{2,4}|\bold\b|former|histor|original|early|until|since)/i
const STOPWORDS = new Set(["fc", "cf", "afc", "sc", "ac", "as", "ss", "calcio", "the", "de", "del", "and"])
const tokensOf = (...texts) =>
  [...new Set(
    texts.join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ")
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
  )]

export function pickCrestFile(fileTitles, label, title) {
  const toks = tokensOf(label, title)
  let best = null
  for (const ft of fileTitles) {
    const name = decodeURIComponent(ft).replace(/^File:/i, "").replace(/_/g, " ")
    const ext = (name.split(".").pop() || "").toLowerCase()
    if (ext !== "svg" && ext !== "png") continue
    if (NOISE.test(name)) continue
    const low = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    const hits = toks.filter((t) => low.includes(t)).length
    if (hits === 0) continue
    let score = hits * 3
    if (ext === "svg") score += 5
    if (/(logo|crest|badge|emblem|shield)/i.test(name)) score += 4
    if (OLD.test(name)) score -= 6
    score -= name.length / 100 // simpler names win ties
    if (!best || score > best.score) best = { score, ft }
  }
  return best ? best.ft : ""
}

async function articleFiles(title) {
  const files = []
  let cont = ""
  for (let page = 0; page < 8; page++) {
    const data = await getJson(`${API}&prop=images&imlimit=max&titles=${encodeURIComponent(title)}${cont}`)
    if (!data) break
    for (const p of Object.values(data.query?.pages || {})) for (const im of p.images || []) files.push(im.title)
    if (!data.continue) break
    cont = Object.entries(data.continue).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join("")
    await sleep(200)
  }
  return files
}

// File name -> small image link (256px wide), or "" when Wikipedia has no such file.
async function imageUrlFor(fileTitle) {
  const data = await getJson(`${API}&prop=imageinfo&iiprop=url%7Cmime&iiurlwidth=256&titles=${encodeURIComponent(fileTitle)}`)
  const info = Object.values(data?.query?.pages || {})[0]?.imageinfo?.[0]
  return (info?.thumburl || info?.url || "").split("?")[0]
}

// Method 0 (best): read the logo file name written in the club's own infobox.
export function infoboxImageName(wikitext) {
  const text = String(wikitext || "").replace(/<!--[\s\S]*?-->/g, "")
  const m = text.match(/^\s*\|\s*image\s*=\s*(.+)$/im) || text.match(/^\s*\|\s*logo\s*=\s*(.+)$/im)
  if (!m) return ""
  let v = m[1].trim()
  v = v.replace(/^\[\[/, "").replace(/\]\]$/, "").replace(/^(file|image):/i, "")
  v = v.split("|")[0].trim()
  if (!/\.(svg|png)$/i.test(v)) return ""
  return "File:" + v
}

async function infoboxLookup(title) {
  const data = await getJson(
    `https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=parse&prop=wikitext&section=0&redirects=1&page=${encodeURIComponent(title)}`
  )
  const file = infoboxImageName(data?.parse?.wikitext)
  if (!file) return null
  const url = await imageUrlFor(file)
  return url ? { url, via: "infobox" } : null
}

async function lookupFromArticleFiles(c) {
  const files = await articleFiles(c.title)
  const pick = pickCrestFile(files, c.label, c.title)
  if (!pick) return null
  const url = await imageUrlFor(pick)
  return url ? { url, via: "article files" } : null
}

const BAD_NAME = /(stadium|ground|park|arena|kit|shirt|jersey|squad|team|players|map|photo|\.jpe?g|\.gif|\.webp)/i
async function check(url) {
  for (const opts of [{ method: "HEAD" }, { method: "GET", headers: { Range: "bytes=0-0" } }]) {
    try {
      const res = await fetch(url, { ...opts, headers: { ...headers, ...(opts.headers || {}) } })
      if (res.ok && String(res.headers.get("content-type") || "").startsWith("image/")) return ""
      if (res.status === 429) await sleep(2500)
      var why = `status ${res.status}`
    } catch (e) {
      var why = "network error"
    }
  }
  return why
}
const fileOf = (url) => decodeURIComponent(url.split("/").pop() || "")

async function resolve(c, mainImages) {
  const why = []
  const tries = [
    ["infobox", () => infoboxLookup(c.title)],
    ["main image", async () => mainImages.get(c.title) || null],
    ["article files", () => lookupFromArticleFiles(c)],
  ]
  for (const [name, fn] of tries) {
    const hit = await fn()
    if (!hit) { why.push(`${name}: nothing found`); continue }
    if (BAD_NAME.test(fileOf(hit.url))) { why.push(`${name}: looks like a photo (${fileOf(hit.url)})`); continue }
    const bad = await check(hit.url)
    if (bad) { why.push(`${name}: link failed (${bad}) ${hit.url}`); continue }
    return { hit }
  }
  return { why }
}

async function main() {
  const all = []
  for (const [league, clubs] of Object.entries(LEAGUES)) for (const c of clubs) all.push({ league, label: c[0], title: c[1], aliases: c[2] })

  console.log(`Looking up ${all.length} clubs...`)
  const mainImages = await lookupMainImages(all.map((c) => c.title))

  const good = []
  const problems = []
  let next = 0
  async function worker() {
    while (next < all.length) {
      const c = all[next++]
      const r = await resolve(c, mainImages)
      if (!r.hit) { problems.push(`${c.label} ("${c.title}"): ${r.why.join(" | ")}`); continue }
      good.push({ ...c, ...r.hit })
      await sleep(150)
    }
  }
  await worker() // one at a time on purpose, Wikipedia blocks fast parallel requests

  const order = new Map(all.map((c, i) => [c.label, i]))
  good.sort((a, b) => order.get(a.label) - order.get(b.label))
  const body = good
    .map((c) => `  { label: ${JSON.stringify(c.label)}, league: ${JSON.stringify(c.league)}, aliases: ${JSON.stringify(c.aliases)}, url: ${JSON.stringify(c.url)} },`)
    .join("\n")
  const stamp = new Date().toISOString().slice(0, 10)
  writeFileSync(OUT, `// Generated by scripts/build-crests.mjs on ${stamp}. Do not edit by hand, run the script again.\nexport const CREST_DATA = [\n${body}\n]\n`)
  writeFileSync(
    REPORT,
    good.map((c) => `${c.label} | ${c.via} | ${fileOf(c.url)}`).join("\n") + "\n"
  )

  console.log(`\nSaved ${good.length} of ${all.length} crests to ${OUT}`)
  console.log(`A list of the chosen image for every club is in ${REPORT}. Send that file to Claude to double check.`)
  if (apiFailures > 0) console.log(`\nNote: ${apiFailures} Wikipedia requests failed (slow network or too many requests). Run the script again.`)
  if (problems.length) {
    console.log(`\n${problems.length} need attention. Copy this list and send it to Claude:`)
    for (const p of problems) console.log(" - " + p)
  }
}

if (!process.env.CREST_NO_RUN) await main()
