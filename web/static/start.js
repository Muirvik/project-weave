import './settings/index.js';
import start from './taltho.js';

// A page restored from the back/forward cache may belong to a previous session.
addEventListener('pagehide',event=>{
  if(event.persisted && document.querySelector('.app')) document.documentElement.hidden=true;
});
addEventListener('pageshow',event=>{if(event.persisted)location.reload()});

const broken = document.getElementById('broken');
const dutch = document.documentElement.lang !== 'en';
const brand = (window.__TALTHO_BRAND__ && window.__TALTHO_BRAND__.name) || 'Taltho';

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
  if (window.__talthoBoot && !window.__talthoBoot.isFinished()) {
    window.__talthoBoot.fail(
      brand + ' kon niet starten. Probeer het opnieuw.',
      brand + ' could not start. Please try again.'
    );
  } else if (broken) {
    broken.hidden = false;
  }
};

addEventListener('taltho-broken', showBroken);
start({ module_or_path: new URL('./taltho_bg.wasm', import.meta.url) }).catch((e) => {
  console.error(e);
  showBroken();
});
