import start from './weave.js';

const broken = document.getElementById('broken');
const show = () => { broken.hidden = false; };
broken.querySelector('button').onclick = () => location.reload();
addEventListener('weave-broken', show);
start({ module_or_path: new URL('./weave_bg.wasm', import.meta.url) }).catch((e) => { console.error(e); show(); });
