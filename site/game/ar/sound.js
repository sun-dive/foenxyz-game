// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The AR page's sound: the bird's own, made here, which are heard and go into the clip; and the phone's microphone,
// which goes into the clip only, never to the speaker.
export function makeSound () {
  let ctx = null, clip = null, mic = null, on = true
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    clip = ctx.createMediaStreamDestination()
    // Chrome gives a recording nothing while no sound plays, and its recorder then joins the sounds end to end, out of
    // step with the picture: a silent source keeps the recording fed from the start
    const hold = ctx.createConstantSource()
    hold.offset.value = 0; hold.connect(clip); hold.start()
  } catch { ctx = null }
  const play = (node) => { node.connect(ctx.destination); node.connect(clip) }

  return {
    get mic () { return mic != null },
    get on () { return on },
    // a browser keeps a page silent until it is tapped
    wake () { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}) },
    // the microphone, into the clip
    hear (stream) {
      if (ctx == null || mic) return
      mic = ctx.createGain()
      ctx.createMediaStreamSource(stream).connect(mic); mic.connect(clip)
    },
    mute () {
      on = !on
      mic?.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.015)
    },
    // what a clip records
    tracks: () => clip?.stream.getAudioTracks() ?? [],

    // three quick rising notes
    chirp () {
      if (ctx == null) return
      const t0 = ctx.currentTime + 0.02
      for (const [at, f0, f1] of [[0, 2600, 4300], [0.12, 2900, 4700], [0.26, 3200, 3700]]) {
        const o = ctx.createOscillator(), g = ctx.createGain()
        o.type = 'sine'
        o.frequency.setValueAtTime(f0, t0 + at); o.frequency.exponentialRampToValueAtTime(f1, t0 + at + 0.07)
        g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.3, t0 + at + 0.012)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.09)
        o.connect(g); play(g)
        o.start(t0 + at); o.stop(t0 + at + 0.1)
      }
    },
    // a breath of air, `at` seconds from now: a wing's beat, or a beak's tap when it is short and high
    whoosh (len, from, to, level, at = 0) {
      if (ctx == null) return
      const t0 = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
      const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain()
      src.buffer = buf; band.type = 'bandpass'
      band.frequency.setValueAtTime(from, t0); band.frequency.exponentialRampToValueAtTime(to, t0 + len)
      g.gain.setValueAtTime(level, t0)
      src.connect(band); band.connect(g); play(g)
      src.start(t0)
    },
  }
}
