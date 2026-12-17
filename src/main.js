const cards = [...document.querySelectorAll('.game')];
const sound = document.querySelector('#sound');
const full = document.querySelector('#full');

let audio;
let enabled = true;
try { enabled = localStorage.getItem('playbox.sound') !== 'off'; } catch {}

function tone(frequency, delay = 0) {
  if (!enabled || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + delay;
    osc.type = 'square';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(.027, start);
    gain.gain.exponentialRampToValueAtTime(.0001, start + .11);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + .12);
  } catch { sound.hidden = true; }
}
function updateSound() {
  sound.setAttribute('aria-pressed', String(enabled));
  sound.title = enabled ? '关闭大厅音效' : '打开大厅音效';
}
sound.hidden = !window.AudioContext;
updateSound();
sound.addEventListener('click', () => {
  enabled = !enabled;
  updateSound();
  try { localStorage.setItem('playbox.sound', enabled ? 'on' : 'off'); } catch {}
  tone(660);
  tone(990, .07);
});

full.hidden = !document.fullscreenEnabled;
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    full.title = '当前窗口不支持全屏';
  }
});
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement;
  full.setAttribute('aria-pressed', String(active));
  full.title = active ? '退出全屏' : '全屏';
  tone(active ? 880 : 440);
});

for (const card of cards) {
  card.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && navigator.userActivation?.hasBeenActive) tone(524);
  });
  card.addEventListener('click', () => tone(784));
}
if (!cards.length) document.querySelector('.hints').hidden = true;
document.addEventListener('keydown', event => {
  if (!cards.length || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const current = cards.indexOf(document.activeElement);
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
  if (step) {
    event.preventDefault();
    const next = current < 0 ? (step > 0 ? 0 : cards.length - 1)
      : (current + step + cards.length) % cards.length;
    cards[next].focus();
    tone(524);
  } else if (event.key === 'Enter' && document.activeElement === document.body && !event.repeat) {
    cards[0].click();
  }
});
