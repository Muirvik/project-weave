import start from './weave.js';

const broken = document.getElementById('broken');
const dutch = document.documentElement.lang !== 'en';
const brand = (window.__WEAVE_BRAND__ && window.__WEAVE_BRAND__.name) || 'Weave';

if (broken) {
  const p = broken.querySelector('p');
  const b = broken.querySelector('button');
  if (p) {
    p.textContent = dutch
      ? brand + ' liep vast. Je berichten zijn bewaard.'
      : brand + ' got stuck. Your messages are safe.';
  }
  if (b) {
    b.textContent = dutch ? 'Laad opnieuw' : 'Reload';
    b.onclick = () => location.reload();
  }
}

const showBroken = () => {
  if (window.__weaveBoot && !window.__weaveBoot.isFinished()) {
    window.__weaveBoot.fail(
      brand + ' kon niet starten. Probeer het opnieuw.',
      brand + ' could not start. Please try again.'
    );
  } else if (broken) {
    broken.hidden = false;
  }
};

addEventListener('weave-broken', showBroken);
start({ module_or_path: new URL('./weave_bg.wasm', import.meta.url) }).catch((e) => {
  console.error(e);
  showBroken();
});
