import { Fragment, useEffect, useRef, useState } from 'react'
import { useValley } from '../store'
import { setAmbience } from '../audio/ambience'
import { duckSong } from '../story/animalSong'
import { NAME, CAPTIONS, MESSAGE, SIGNATURE } from '../story/config'
import { GALLERY_SPOTS, WALK_MAX } from '../story/layout'

const Icon = {
  soundOn: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" /></svg>,
  soundOff: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9.5l5 5M22 9.5l-5 5" fill="none" /></svg>,
  full: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" /></svg>,
  close: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>,
  prev: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" /></svg>,
  next: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" /></svg>,
  mic: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" /></svg>,
}

const CH_GALLERY = { from: 0, to: 0.405 }
const CH_BIRTHDAY = { from: 0.405, to: 0.535 }
const fade = (v, from, to) => {
  const edge = Math.min(0.02, (to - from) * 0.3)
  const tin = Math.min(1, Math.max(0, (v - from) / edge))
  const tout = Math.min(1, Math.max(0, (to - v) / edge))
  return Math.min(tin, tout)
}

export default function Overlay() {
  const { started, scrolled, focus, sound, atCake, blown, photo, photoUrls, set } = useValley()
  const [letter, setLetter] = useState(false)
  const [mic, setMic] = useState('off') // off | listening | denied
  const [blowLevel, setBlowLevel] = useState(0)
  const audioRef = useRef(null)
  const total = CAPTIONS.length

  // ---- blow helpers
  const stopMic = () => {
    const a = audioRef.current
    audioRef.current = null
    if (a) {
      if (a.raf) cancelAnimationFrame(a.raf)
      a.tracks.forEach((t) => t.stop())
      try { a.ctx.close() } catch {}
    }
    setMic((m) => (m === 'listening' ? 'off' : m))
    setBlowLevel(0)
    duckSong(false)
  }
  const blowCandles = () => {
    stopMic()
    setMic('off')
    useValley.getState().blow()
  }
  const startMic = async () => {
    if (mic === 'listening') { stopMic(); setMic('off'); return }
    if (!navigator.mediaDevices?.getUserMedia) { setMic('denied'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      const AC = window.AudioContext || window.webkitAudioContext
      const ctx = new AC()
      try { await ctx.resume() } catch {}
      const src = ctx.createMediaStreamSource(stream)
      const an = ctx.createAnalyser()
      an.fftSize = 1024
      an.smoothingTimeConstant = 0.2
      src.connect(an)
      const data = new Uint8Array(an.fftSize)
      const state = { tracks: stream.getTracks(), ctx, raf: 0 }
      audioRef.current = state
      duckSong(true) // make the animal song quiet so it does not blow the candles
      setMic('listening')
      let hits = 0
      const tick = () => {
        if (audioRef.current !== state) return
        an.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v }
        const rms = Math.sqrt(sum / data.length)
        setBlowLevel(Math.min(1, rms * 5))
        if (rms > 0.15) hits++
        else hits = Math.max(0, hits - 1)
        if (hits >= 5) { blowCandles(); return }
        state.raf = requestAnimationFrame(tick)
      }
      state.raf = requestAnimationFrame(tick)
    } catch {
      setMic('denied')
    }
  }
  useEffect(() => () => stopMic(), [])
  // stop the mic if she walks away from the cake
  useEffect(() => { if (!atCake && mic === 'listening') stopMic() }, [atCake, mic])

  // show the letter a moment after the candles go out
  useEffect(() => {
    if (!blown) return
    const t = setTimeout(() => { setLetter(true) }, 2400)
    return () => clearTimeout(t)
  }, [blown])

  // ?blow jumps straight to the fireworks (handy for previewing)
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('blow')) return
    const t = setTimeout(() => useValley.getState().blow(), 900)
    return () => clearTimeout(t)
  }, [])

  // keyboard for the photo viewer
  useEffect(() => {
    if (photo === null) return
    const onKey = (e) => {
      if (e.key === 'Escape') set({ photo: null })
      if (e.key === 'ArrowRight') set({ photo: (photo + 1) % total })
      if (e.key === 'ArrowLeft') set({ photo: (photo - 1 + total) % total })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [photo, total, set])

  const toggleSound = () => { setAmbience(!sound); set({ sound: !sound }) }
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())

  const photoUrl = photo !== null ? photoUrls[photo] : null
  const galleryN = Math.min(total, Math.max(1, GALLERY_SPOTS.filter((m) => m.p <= scrolled + 0.03).length))
  const onGallery = started && scrolled < CH_GALLERY.to && !photo && !focus && !atCake
  const onBirthday = started && scrolled >= CH_BIRTHDAY.from && scrolled < CH_BIRTHDAY.to && !photo && !focus && !atCake
  const cakeCard = atCake && !blown && !photo
  const progress = Math.min(1, scrolled / WALK_MAX)

  // the message, split into words so each word can fade in one after another
  let wi = 0
  const msgLines = MESSAGE.split('\n').map((line, li) => (
    <span className="msg-line" key={li}>
      {line.split(/\s+/).filter(Boolean).map((word, k) => (
        <Fragment key={k}><span className="word" style={{ '--i': wi++ }}>{word}</span>{' '}</Fragment>
      ))}
    </span>
  ))
  const msgWords = wi

  return (
    <div className="ui">
      <header className="bar">
        <span className="brand">In her garden<small>A little walk made for {NAME}</small></span>
        <nav>
          <button className="pill" onClick={toggleSound} aria-pressed={sound} title="Nature sounds">
            {sound ? Icon.soundOn : Icon.soundOff}<span>{sound ? 'Sound on' : 'Sound off'}</span>
          </button>
          <button className="pill icon" onClick={toggleFull} aria-label="Fullscreen" title="Fullscreen">{Icon.full}</button>
        </nav>
      </header>

      <div className={`scroll-hint ${started && scrolled < 0.02 && !focus && !photo ? 'on' : ''}`}>
        <span className="track"><span className="dot" /></span>
        <span>Swipe up to walk · swipe sideways to look</span>
      </div>

      <div className="journey" aria-hidden="true"><span style={{ transform: `scaleY(${progress})` }} /></div>

      {/* chapter 1: the photo gallery */}
      <div className="chapter" style={{ opacity: onGallery ? fade(scrolled, CH_GALLERY.from, CH_GALLERY.to) || (scrolled < 0.03 ? 1 : 0) : 0 }}>
        <strong>Her, in every frame</strong>
        <em>Photo {galleryN} of {total} · tap a photo to see it big</em>
      </div>

      {/* chapter 2: the birthday banner */}
      <div className="chapter" style={{ opacity: onBirthday ? fade(scrolled, CH_BIRTHDAY.from, CH_BIRTHDAY.to) : 0 }}>
        <strong>Happy Birthday, {NAME}</strong>
        <em>A little surprise waits ahead</em>
      </div>

      {/* blow the candles card */}
      <div className={`cake-card ${cakeCard ? 'on' : ''}`}>
        <div className="cake-text">
          <span className="cake-kicker">Make a wish</span>
          <strong>{mic === 'listening' ? 'Blow into the mic' : mic === 'denied' ? 'Mic is blocked — tap the button' : 'Blow the candles'}</strong>
          <em className="cake-pals">A wish from me, a song from them ♪</em>
        </div>
        {mic === 'listening'
          ? <div className="blow-meter" aria-hidden="true"><span style={{ width: `${Math.round(blowLevel * 100)}%` }} /></div>
          : (
            <div className="cake-actions">
              <button className="pill cake-btn" onClick={blowCandles}>Blow</button>
              <button className="pill mic-btn" onClick={startMic} aria-pressed={false} title="Blow with your breath">{Icon.mic}<span>Mic</span></button>
            </div>
          )}
      </div>

      {/* the fireworks night: her message from him */}
      {blown && !letter && !photo && (
        <button className="pill letter-open" onClick={() => setLetter(true)}>Read my message</button>
      )}
      <section className={`letter ${blown && letter && !photo ? 'on' : ''}`} aria-hidden={!(blown && letter)} style={{ '--n': msgWords }}>
        <button className="pill icon letter-close" aria-label="Hide message" onClick={() => setLetter(false)}>{Icon.close}</button>
        <span className="letter-kicker">A birthday wish, from me to you</span>
        <span className="letter-script">Happy Birthday</span>
        <strong>{NAME}</strong>
        <span className="letter-rule" aria-hidden="true"><i /></span>
        <p className="letter-msg">{msgLines}</p>
        <em>{SIGNATURE}</em>
        <small className="letter-hint">Close this note to see your name in the sky</small>
      </section>

      {/* one more wish while the fireworks write her name in the sky */}
      <div className={`final-wish ${blown && !letter && !photo ? 'on' : ''}`} aria-hidden={!(blown && !letter && !photo)}>
        <span>Once more, with all my heart</span>
        <strong>Happy Birthday, {NAME}!</strong>
      </div>

      {/* flower focus card */}
      <div className={`focus-card ${focus ? 'on' : ''}`}>
        {focus && (
          <>
            <strong>{focus.name}</strong>
            <em>{focus.latin}</em>
            <button className="pill" onClick={() => set({ focus: null })}>Return to the path</button>
          </>
        )}
      </div>

      {/* photo viewer */}
      {photo !== null && (
        <div className="lightbox on" onClick={() => set({ photo: null })}>
          <button className="pill icon lb-close" aria-label="Close photo" onClick={() => set({ photo: null })}>{Icon.close}</button>
          <button className="pill icon lb-prev" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); set({ photo: (photo - 1 + total) % total }) }}>{Icon.prev}</button>
          <figure className="polaroid" onClick={(e) => e.stopPropagation()}>
            {photoUrl
              ? <img src={photoUrl} alt={CAPTIONS[photo] || ''} />
              : <div className="ph-missing"><span>♥</span><small>Add public/photos/photo-{photo + 1}.jpg</small></div>}
            <figcaption>
              <strong>{CAPTIONS[photo]}</strong>
              <small>{photo + 1} / {total}</small>
            </figcaption>
          </figure>
          <button className="pill icon lb-next" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); set({ photo: (photo + 1) % total }) }}>{Icon.next}</button>
        </div>
      )}
    </div>
  )
}
