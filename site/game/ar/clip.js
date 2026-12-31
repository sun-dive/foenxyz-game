// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The AR page's clips: 1080 by 1920 (9:16, what YouTube Shorts, TikTok and Instagram Reels ask for), or 1920 by 1080
// with the phone held sideways; the middle of the picture as drawn, camera and bird, with the sound. A clip saves itself
// to the phone's Downloads once it stops; two buttons save it again and share it. Nothing can be saved over AR, where the
// phone shows no questions, so there it waits until AR is left (hold). On an iPhone or iPad it waits for a button, as only
// the share sheet leads to the photos. Until it is saved or shared a clip is kept in this browser too, piece by piece as
// it records, so a page that goes can't take it along: the next visit offers it.

// what it records in: MP4 where the browser can, which every video site takes
const TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const shares = (file) => { try { return !!navigator.canShare?.({ files: [file] }) } catch { return false } }
const two = (n) => String(n).padStart(2, '0')
const nameOf = (d, type) => `foenxyz-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${type.includes('mp4') ? 'mp4' : 'webm'}`
const fileOf = (clip) => new File(clip.parts, clip.name, { type: clip.type.split(';')[0] })

// changed(saved): called whenever there is something new to show, with the names of any clips just saved
export function makeClips ({ sound, changed }) {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { alpha: false })
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none'
  document.body.append(canvas)
  const type = window.MediaRecorder ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '' : null
  const able = type != null && typeof canvas.captureStream === 'function'

  let rec = null, began = 0, held = false, awake = null
  const waiting = [] // this visit's clips, not saved or shared yet
  let left = [] // clips a page left behind, saved by hand
  let latest = null // the one the buttons save and share
  const kept = keeper()
  const byHand = (clip) => IOS && shares(clip.file)
  const seconds = () => (rec ? (performance.now() - began) / 1000 : 0)

  // the middle of a W by H picture in the clip's shape, as [x, y, width, height]
  function middle (W, H) {
    const a = canvas.width / canvas.height
    return W / H > a ? [(W - H * a) / 2, 0, H * a, H] : [0, (H - W / a) / 2, W, W / a]
  }

  function start () {
    if (!able || rec) return false
    const up = innerHeight >= innerWidth
    canvas.width = up ? 1080 : 1920; canvas.height = up ? 1920 : 1080
    const stream = canvas.captureStream(30)
    for (const t of sound.tracks()) stream.addTrack(t)
    // an MP4 is handed over only as each keyframe comes, and left to itself a phone may make one only every ten seconds:
    // one every two seconds keeps most of a clip that is cut short. The picture is a little softer at each, so no more
    try {
      rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 8e6, videoKeyFrameIntervalDuration: 2000 } : {})
      rec.start(1000); began = performance.now()
    } catch { rec = null; return false }
    // and what is ready is asked for: left to come by itself, a piece waits for the keyframe after its own
    const asking = setInterval(() => { if (rec?.state === 'recording') rec.requestData() }, 500)
    const now = new Date(), made = rec.mimeType || type || 'video/webm'
    const clip = { id: now.getTime(), name: nameOf(now, made), type: made, parts: [], secs: 0 }
    rec.ondataavailable = (e) => {
      if (!e.data.size) return
      clip.parts.push(e.data); clip.secs = Math.max(clip.secs, seconds())
      kept.add(clip, e.data)
    }
    rec.onstop = () => {
      clearInterval(asking)
      stream.getVideoTracks()[0]?.stop()
      awake?.then((lock) => lock.release()).catch(() => {}); awake = null
      rec = null
      if (clip.parts.length) { clip.file = fileOf(clip); latest = clip; waiting.push(clip) }
      changed(settle())
    }
    // the phone would go to sleep over a clip nobody touches
    awake = navigator.wakeLock?.request('screen') ?? null
    awake?.catch(() => {})
    changed([])
    return true
  }

  // each clip as a download of its own; returns their names
  function download (clips) {
    for (const clip of clips) {
      const a = document.createElement('a'), url = URL.createObjectURL(clip.file)
      a.href = url; a.download = clip.name
      document.body.append(a); a.click(); a.remove()
      kept.done(clip)
      // let go once the browser has surely read it
      setTimeout(() => { URL.revokeObjectURL(url); kept.drop(clip) }, 60000)
    }
    return clips.map((clip) => clip.name)
  }
  // this visit's clips, saved as soon as they can be; returns the names of those that were
  function settle () {
    const now = held ? [] : waiting.filter((clip) => !byHand(clip))
    for (const clip of now) waiting.splice(waiting.indexOf(clip), 1)
    return download(now)
  }

  // a clip saved or shared by its button waits no more; the buttons go on to the next that waited with it, if there is one
  function dealt (clip) {
    const list = [waiting, left].find((l) => l.includes(clip))
    if (list == null) return false
    list.splice(list.indexOf(clip), 1); latest = list.at(-1) ?? clip
    return true
  }
  function save () {
    const clip = latest
    dealt(clip); changed(download([clip]))
  }
  async function share () {
    const clip = latest
    try { await navigator.share({ files: [clip.file], title: 'foenxyz' }) } catch { return false }
    if (dealt(clip)) kept.drop(clip)
    changed([])
    return true
  }

  kept.left().then((clips) => {
    left = clips.map((clip) => ({ ...clip, file: fileOf(clip) }))
    latest ??= left.at(-1) ?? null
    if (left.length) changed([])
  })

  return {
    canvas, pen, able, middle, start, save, share,
    stop () { if (rec?.state === 'recording') rec.stop() },
    get recording () { return rec != null },
    get seconds () { return seconds() },
    get unsaved () { return rec != null || waiting.length > 0 },
    // over AR a clip waits; let go, it is saved
    hold (on) { held = on; if (!on && !rec) changed(settle()) },
    // which buttons the latest clip has: Save and Share, where the browser can share it. One a page left behind (last) is
    // saved first, then shared; where clips wait for a button, it has both at once
    get offer () {
      if (held || rec || !latest) return {}
      const last = left.includes(latest)
      return { save: true, share: shares(latest.file) && (!last || byHand(latest)), last }
    },
    // the middle of the picture just drawn, into the clip
    copy (from) {
      const [x, y, w, h] = middle(from.width, from.height)
      pen.drawImage(from, x, y, w, h, 0, 0, canvas.width, canvas.height)
    },
  }
}

// ---- the clips kept in this browser: each piece under [the clip, its place], what it is under [the clip, 'about'] ----
function keeper () {
  let db = null
  const open = () => (db ??= new Promise((ok, no) => {
    const r = indexedDB.open('foenxyz-ar', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('clips')
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
  }))
  const run = async (mode, work) => {
    const d = await open()
    return new Promise((ok, no) => {
      const t = d.transaction('clips', mode), out = work(t.objectStore('clips'))
      t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error)
    })
  }
  // a browser that keeps nothing (a private window) still films
  const quietly = (p) => p.catch(() => {})
  const about = ({ name, type, parts, secs }, done = false) => ({ name, type, secs, n: parts.length, done })
  const all = (id) => IDBKeyRange.bound([id], [id, []])
  return {
    // the part just added to a clip
    add (clip, part) {
      const at = clip.parts.length - 1, now = about(clip)
      return quietly(run('readwrite', (s) => { s.put(part, [clip.id, at]); s.put(now, [clip.id, 'about']) }))
    },
    done: (clip) => quietly(run('readwrite', (s) => { s.put(about(clip, true), [clip.id, 'about']) })),
    drop: (clip) => quietly(run('readwrite', (s) => { s.delete(all(clip.id)) })),
    // the whole ones left behind, oldest first; any saved, with a piece missing, or cut short before their first picture
    // (an MP4's first piece is its header, about 1 kB), are cleared away
    async left () {
      try {
        const rows = await run('readonly', (s) => {
          const out = []
          s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { out.push([...c.key, c.value]); c.continue() } }
          return out
        })
        const clips = new Map()
        for (const [id, k, v] of rows) {
          if (!clips.has(id)) clips.set(id, { id, parts: [] })
          if (k === 'about') Object.assign(clips.get(id), v); else clips.get(id).parts[k] = v
        }
        const whole = [], gone = []
        for (const c of clips.values()) {
          const all = c.parts.length === c.n && Array.from(c.parts, Boolean).every(Boolean)
          ;(!c.done && all && c.parts.reduce((n, p) => n + p.size, 0) > 1e4 ? whole : gone).push(c)
        }
        for (const c of gone) this.drop(c)
        return whole
      } catch { return [] }
    },
  }
}
