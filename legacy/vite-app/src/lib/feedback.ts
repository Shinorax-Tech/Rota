import { useSyncExternalStore } from 'react'

/**
 * A little buzz and a soft "ding" when you tick something off. Both can be switched off in the
 * flat menu (saved per phone). Everything here fails silently: no vibration motor, no sound.
 *
 * Vibration: Android uses navigator.vibrate. iPhone Safari has no vibration API, but from
 * iOS 18 tapping a switch-style checkbox gives a system tick, so we tap a hidden one.
 * Sound: synthesised with Web Audio (no file to download); on iPhone it follows the
 * silent switch, and it mixes with music instead of pausing it.
 */
export type FeedbackPrefs = { haptics: boolean; sound: boolean }
const KEY = 'rota:feedback'
// Sound starts off; people switch it on in the flat menu if they want the ding
const DEFAULTS: FeedbackPrefs = { haptics: true, sound: false }
const listeners = new Set<() => void>()

let cached: FeedbackPrefs | null = null
export function getFeedbackPrefs(): FeedbackPrefs {
  if (cached) return cached
  try {
    cached = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    cached = DEFAULTS
  }
  return cached!
}

export function setFeedbackPrefs(patch: Partial<FeedbackPrefs>) {
  cached = { ...getFeedbackPrefs(), ...patch }
  localStorage.setItem(KEY, JSON.stringify(cached))
  listeners.forEach((l) => l())
}

export const useFeedbackPrefs = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    getFeedbackPrefs,
  )

// ─── Vibration ─────────────────────────────────────────────────────────────

const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

/** iOS 18+: a switch checkbox ticks the Taptic Engine when tapped (must run inside a tap) */
function iosTick() {
  const label = document.createElement('label')
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  label.setAttribute('aria-hidden', 'true')
  label.style.display = 'none'
  label.appendChild(input)
  document.body.appendChild(label)
  label.click()
  label.remove()
}

function buzz(pattern: number | number[]) {
  try {
    if (canVibrate()) navigator.vibrate(pattern)
    else iosTick()
  } catch {
    // no vibration on this device
  }
}

// ─── Sound ─────────────────────────────────────────────────────────────────

let audio: AudioContext | null = null
function ctx() {
  if (!audio) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    // Play alongside music instead of interrupting it (Safari 16.4+)
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
    audio = new AC()
  }
  if (audio.state === 'suspended') void audio.resume()
  return audio
}

/** One soft bell note: a sine with a quick attack and a short ring-out */
function note(ac: AudioContext, freq: number, at: number, volume: number, length = 0.35) {
  const osc = ac.createOscillator()
  const overtone = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = 'sine'
  overtone.type = 'sine'
  osc.frequency.value = freq
  overtone.frequency.value = freq * 2
  const t = ac.currentTime + at
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume, t + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  const soft = ac.createGain()
  soft.gain.value = 0.25
  osc.connect(gain)
  overtone.connect(soft).connect(gain)
  gain.connect(ac.destination)
  osc.start(t)
  overtone.start(t)
  osc.stop(t + length + 0.05)
  overtone.stop(t + length + 0.05)
}

function chime(notes: number[], gap: number, volume: number) {
  try {
    const ac = ctx()
    if (!ac) return
    notes.forEach((f, i) => note(ac, f, i * gap, volume, i === notes.length - 1 ? 0.6 : 0.3))
  } catch {
    // no sound on this device
  }
}

// ─── What the app calls ────────────────────────────────────────────────────

/** Ticked a chore or task off. Call it straight from the tap, before anything is awaited */
export function choreDone() {
  const p = getFeedbackPrefs()
  if (p.haptics) buzz(18)
  if (p.sound) chime([1318.5, 1760], 0.07, 0.12) // E6 → A6, a soft "ding-ding"
}

/** That was your last job this week: a slightly bigger moment */
export function weekDone() {
  const p = getFeedbackPrefs()
  if (p.haptics) buzz([18, 70, 18, 70, 36])
  if (p.sound) chime([1046.5, 1318.5, 1568, 2093], 0.085, 0.12) // C6 E6 G6 C7
}

/** A light tick for smaller things, like crossing off a shopping item */
export function lightTick() {
  if (getFeedbackPrefs().haptics) buzz(10)
}

/** For the settings screen: let people hear and feel what they're switching on */
export function previewFeedback(which: keyof FeedbackPrefs) {
  if (which === 'haptics') buzz(18)
  else chime([1318.5, 1760], 0.07, 0.12)
}
