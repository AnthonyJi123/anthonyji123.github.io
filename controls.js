const theme = document.querySelector('#theme');
const sound = document.querySelector('#sound');
const canvas = document.querySelector('canvas');
document.querySelector('.controls').hidden = false;

function setDark(enabled) {
  document.documentElement.classList.toggle('dark', enabled);
  theme.setAttribute('aria-pressed', enabled);
}
try {
  setDark(localStorage.getItem('theme') === 'dark');
} catch (error) {
  if (error.name !== 'SecurityError') throw error;
}
theme.addEventListener('click', () => {
  const dark = !document.documentElement.classList.contains('dark');
  setDark(dark);
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  } catch (error) {
    if (!['SecurityError', 'QuotaExceededError'].includes(error.name)) throw error;
  }
});

// A quiet perfect fifth mirrors the knot's 2:3 winding ratio. Slow,
// independent swells keep the chord moving when the sculpture is still.
function createChord() {
  const context = new AudioContext();
  const volume = context.createGain();
  volume.gain.value = 0;
  volume.connect(context.destination);
  const tones = [146.83, 220.245, 293.66, 369.99, 440.49].map((frequency, i) => {
    const tone = context.createOscillator();
    const envelope = context.createGain();
    const swell = context.createOscillator();
    const depth = context.createGain();
    tone.frequency.value = frequency;
    envelope.gain.value = .038 / (i + 1);
    swell.frequency.value = .065 + i * .019;
    depth.gain.value = .8 * envelope.gain.value;
    swell.connect(depth).connect(envelope.gain);
    tone.connect(envelope).connect(volume);
    swell.start();
    tone.start();
    return tone;
  });
  canvas.addEventListener('turn', ({ detail: yaw }) => {
    tones.forEach((tone, i) => {
      tone.detune.setTargetAtTime(Math.sin(yaw * (i + 1)) * 7, context.currentTime, .1);
    });
  });
  return { context, volume };
}

let chord;
let suspend;
function setSound(enabled) {
  if (!chord && !enabled) return;
  chord ??= createChord();
  const { context, volume } = chord;
  clearTimeout(suspend);
  if (enabled) context.resume();
  else suspend = setTimeout(() => context.suspend(), 350);
  volume.gain.setTargetAtTime(enabled ? 1 : 0, context.currentTime, enabled ? .22 : .04);
  sound.setAttribute('aria-pressed', enabled);
  sound.querySelector('span').textContent = enabled ? 'Sound on' : 'Sound off';
}
if (window.AudioContext) {
  sound.hidden = false;
  sound.addEventListener('click', () => setSound(sound.getAttribute('aria-pressed') !== 'true'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setSound(false);
  });
}
