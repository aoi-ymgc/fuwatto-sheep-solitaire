import { loadJSON, saveJSON } from "./storage.js";
let enabled = loadJSON("fuwatto-sound", true);
let context;

function tone(frequency, duration, { type = "triangle", volume = 0.035, delay = 0 } = {}) {
  if (!enabled) return;
  try {
    context ||= new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  } catch { /* Audio is optional (e.g. unavailable before a user gesture). */ }
}

// A short, filtered paper rustle. Reuse the noise buffer between moves.
let paper;
function rustle(duration, pitch) {
  if (!enabled) return;
  try {
    context ||= new AudioContext();
    if (!paper) {
      paper = context.createBuffer(1, Math.ceil(context.sampleRate*.2), context.sampleRate);
      const data = paper.getChannelData(0);
      for (let i=0; i<data.length; i++) data[i]=Math.random()*2-1;
    }
    const source=context.createBufferSource();
    const band=context.createBiquadFilter();
    const volume=context.createGain();
    const t=context.currentTime;
    source.buffer=paper;
    band.type="bandpass";
    band.frequency.setValueAtTime(pitch,t);
    band.frequency.exponentialRampToValueAtTime(pitch*.4,t+duration);
    volume.gain.setValueAtTime(.001,t);
    volume.gain.linearRampToValueAtTime(.105,t+.012);
    volume.gain.exponentialRampToValueAtTime(.001,t+duration);
    source.connect(band).connect(volume).connect(context.destination);
    source.start(t);
    source.stop(t+duration);
  } catch { /* Sound may be unavailable. */ }
}

export const sound = {
  get enabled() { return enabled; },
  toggle() { enabled = !enabled; saveJSON("fuwatto-sound", enabled); return enabled; },
  card() { rustle(.085, 2700); },
  flip() { rustle(.13, 3300); },
  stock() { rustle(.16, 3800); },
  foundation() { tone(600, 0.12); tone(760, 0.16, { delay: 0.08 }); },
  invalid() { tone(150, 0.12, { type: "sine" }); },
  clear() { tone(523, 0.12); tone(659, 0.14, { delay: 0.12 }); tone(784, 0.26, { delay: 0.25 }); },
  click() { tone(330, 0.05); },
};

export function bindSound(button, onToggle = () => {}) {
  const sync = () => {
    enabled = loadJSON("fuwatto-sound", enabled);
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", "効果音");
    button.title = enabled ? "効果音をオフにする" : "効果音をオンにする";
  };
  sync();
  window.addEventListener("pageshow", sync);
  button.addEventListener("click", () => {
    onToggle();
    sound.toggle();
    sync();
    sound.click();
  });
}
