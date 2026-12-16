// Lightweight Web Audio API chess sound synthesizer (zero external audio files)

let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone({ freq, endFreq, duration, type = 'triangle', gain = 0.14, delay = 0 }) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;

  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }

  vol.gain.setValueAtTime(0.001, now);
  vol.gain.exponentialRampToValueAtTime(gain, now + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playChessSound(kind, enabled = true) {
  if (!enabled) return;
  try {
    if (kind === 'capture') {
      playTone({ freq: 240, endFreq: 95, duration: 0.085, type: 'sawtooth', gain: 0.14 });
    } else if (kind === 'castle') {
      playTone({ freq: 190, endFreq: 130, duration: 0.065, type: 'triangle', gain: 0.13 });
      playTone({ freq: 240, endFreq: 160, duration: 0.065, type: 'triangle', gain: 0.12, delay: 0.07 });
    } else if (kind === 'check') {
      playTone({ freq: 520, endFreq: 360, duration: 0.11, type: 'sine', gain: 0.15 });
    } else if (kind === 'promote') {
      playTone({ freq: 360, endFreq: 540, duration: 0.11, type: 'triangle', gain: 0.14 });
    } else if (kind === 'illegal') {
      playTone({ freq: 150, endFreq: 95, duration: 0.14, type: 'sawtooth', gain: 0.14 });
    } else {
      playTone({ freq: 200, endFreq: 120, duration: 0.065, type: 'triangle', gain: 0.13 });
    }
  } catch {
    // ignore audio errors
  }
}
