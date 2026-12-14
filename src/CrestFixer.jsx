import React, { useEffect, useState } from "react"
import { supabase } from "./supabase.js"

// Loads the image the same way the PNG downloads do (with CORS), so "usable" means usable everywhere
function probe(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(false)
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = url
  })
}

export function CrestCheck({ url }) {
  const [ok, setOk] = useState(null)
  useEffect(() => {
    let live = true
    setOk(null)
    probe(url).then((v) => { if (live) setOk(v) })
    return () => { live = false }
  }, [url])
  if (ok === null) return <span className="muted" style={{ fontSize: 12 }}>...</span>
  return ok
    ? <span style={{ color: "#16a34a", fontWeight: 800 }}>OK</span>
    : <span style={{ color: "#dc2626", fontWeight: 800, fontSize: 12 }}>Link not usable</span>
}

export default function CrestFixer({ players, sessionId, presets = [], onSaved }) {
  const [status, setStatus] = useState({})
  const [edits, setEdits] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [msg, setMsg] = useState("")
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      const next = {}
      await Promise.all((players || []).map(async (p) => { next[p.id] = await probe(p.crest_url || p.crest || "") }))
      if (live) setStatus(next)
    })()
    return () => { live = false }
  }, [players])

  const rows = (players || []).filter((p) => showAll || status[p.id] === false)

  async function save(p) {
    const url = String(edits[p.id] ?? p.crest_url ?? p.crest ?? "").trim()
    setBusyId(p.id)
    setMsg("")
    let res = await supabase.from("players").update({ crest_url: url || null }).eq("id", p.id)
    if (res.error && /crest_url/.test(res.error.message || "")) {
      res = await supabase.from("players").update({ crest: url || null }).eq("id", p.id)
    }
    setBusyId(null)
    if (res.error) return setMsg(res.error.message)
    setEdits((e) => { const n = { ...e }; delete n[p.id]; return n })
    setMsg("Saved crest for " + p.name + ".")
    if (onSaved) onSaved()
  }

  async function upload(p, file) {
    if (!file) return
    setBusyId(p.id)
    setMsg("")
    try {
      const bmp = await createImageBitmap(file)
      const k = Math.min(1, 256 / Math.max(bmp.width, bmp.height))
      const canvas = document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(bmp.width * k))
      canvas.height = Math.max(1, Math.round(bmp.height * k))
      canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"))
      const path = (sessionId || "shared") + "/" + p.id + "-" + Date.now() + ".png"
      const up = await supabase.storage.from("crests").upload(path, blob, { contentType: "image/png", upsert: true })
      if (up.error) throw up.error
      const url = supabase.storage.from("crests").getPublicUrl(path).data?.publicUrl || ""
      const ok = await probe(url)
      setEdits((e) => ({ ...e, [p.id]: url }))
      setMsg(ok
        ? "Uploaded. Press Save for " + p.name + "."
        : "Uploaded, but the link does not load. The crests storage bucket may not be public.")
    } catch (e) {
      setMsg(String((e && e.message) || e))
    }
    setBusyId(null)
  }

  return (
    <div style={{ marginTop: 22, paddingTop: 14, borderTop: "1px solid rgba(128,128,128,0.35)" }}>
      <h3 style={{ margin: "0 0 6px" }}>Fix club crests</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        Players whose crest link is missing or not usable are listed here. Paste a new link, pick a preset, or upload an image from your phone, then press Save.
      </p>
      <label className="muted" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
        Show all players
      </label>
      {rows.length === 0 && <p className="muted">{Object.keys(status).length ? "Every crest loads." : "Checking crests..."}</p>}
      {rows.map((p) => {
        const url = edits[p.id] ?? p.crest_url ?? p.crest ?? ""
        return (
          <div key={p.id} style={{ display: "grid", gap: 6, padding: "10px 0", borderBottom: "1px solid rgba(128,128,128,0.25)" }}>
            <strong>{p.name}{p.club_name || p.club ? " (" + (p.club_name || p.club) + ")" : ""}</strong>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {url ? <img src={url} alt="" style={{ width: 28, height: 28, objectFit: "contain" }} /> : null}
              {url ? <CrestCheck url={url} /> : <span className="muted" style={{ fontSize: 12 }}>No crest</span>}
            </div>
            <input
              className="admin-input"
              value={url}
              placeholder="Crest image URL"
              onChange={(e) => setEdits((x) => ({ ...x, [p.id]: e.target.value }))}
            />
            <select
              className="admin-input"
              value=""
              onChange={(e) => { if (e.target.value) setEdits((x) => ({ ...x, [p.id]: e.target.value })) }}
            >
              <option value="">Pick a preset crest</option>
              {presets.map((c) => <option key={c.label} value={c.url}>{c.label}</option>)}
            </select>
            <div className="admin-btn-row">
              <label className="admin-btn-primary" style={{ cursor: "pointer", textAlign: "center" }}>
                Upload image
                <input type="file" accept="image/*" style={{ display: "none" }} disabled={busyId === p.id} onChange={(e) => upload(p, e.target.files && e.target.files[0])} />
              </label>
              <button type="button" className="admin-btn-primary" disabled={busyId === p.id} onClick={() => save(p)}>Save</button>
            </div>
          </div>
        )
      })}
      {msg && <p className="warn" style={{ marginTop: 10 }}>{msg}</p>}
    </div>
  )
}
