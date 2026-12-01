/**
 * Procedural Web Audio mechanical sound effects & haptics for ALTGYM.
 * Zero external audio assets required.
 */
import { triggerNativeHaptic } from './nativeBridge';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Plays a metallic pin-insert click + cast-iron plate resonance pitched by weight.
 */
export function playPlatePinSound(weightKg: number, direction: 'up' | 'down' = 'up') {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const normalized = Math.min(1, Math.max(0, weightKg / 120));

  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = 'triangle';
  const startFreq = direction === 'up' ? 1450 - normalized * 350 : 1100 - normalized * 250;
  clickOsc.frequency.setValueAtTime(startFreq, now);
  clickOsc.frequency.exponentialRampToValueAtTime(320, now + 0.045);

  clickGain.gain.setValueAtTime(0.16, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.start(now);
  clickOsc.stop(now + 0.06);

  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'sine';
  const bodyFreq = 190 - normalized * 75;
  bodyOsc.frequency.setValueAtTime(bodyFreq, now + 0.01);
  bodyOsc.frequency.exponentialRampToValueAtTime(Math.max(55, bodyFreq * 0.55), now + 0.14);

  bodyGain.gain.setValueAtTime(0.22, now + 0.01);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(now + 0.01);
  bodyOsc.stop(now + 0.17);
}

/**
 * Plays a heavier iron-stack settle clank when testing a lift or confirming a set.
 */
export function playStackClankSound(weightKg: number) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const normalized = Math.min(1, Math.max(0, weightKg / 120));

  [0, 0.09].forEach((offset, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'sawtooth' : 'triangle';

    const baseFreq = (idx === 0 ? 140 : 210) - normalized * 45;
    osc.frequency.setValueAtTime(baseFreq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(50, now + offset + 0.12);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950 - normalized * 250, now + offset);

    gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.1, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.15);
  });
}

/**
 * Plays crisp timer countdown ticks (3-2-1) or a double rest-complete signal.
 */
export function playCountdownCue(kind: 'tick' | 'finish') {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  if (kind === 'tick') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
    return;
  }

  [0, 0.14].forEach((offset, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(idx === 0 ? 740 : 1046, now + offset);
    gain.gain.setValueAtTime(0.16, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.19);
  });
}

export function triggerHaptic(pattern: number | number[]) {
  const intensity = Array.isArray(pattern)
    ? 'success'
    : pattern >= 60
      ? 'heavy'
      : pattern <= 30
        ? 'light'
        : 'medium';
  void triggerNativeHaptic(intensity);
}

export function speakRussianCue(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ru-RU';
    utter.rate = 1.08;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors
  }
}
