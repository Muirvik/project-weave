// The herald's crossing. Original scenery shared by the desktop and web entry points.
(function () {
  "use strict";

  function harbor() {
    // All coordinates are local to the illustration. The horizon is at y=182.
    const repeat = (n, draw) => Array.from({length: n}, (_, i) => draw(i)).join("");
    const cypress = (x, y, h) => `<path transform="translate(${x} ${y}) scale(${h / 100})"
      d="M-1 0v-12Q-10-12-8-44L-6-61Q-4-89 0-100Q5-86 7-50L9-35Q10-13 1-12V0Z"/>`;
    const temple = `<g transform="translate(-525 32)" fill="#112d32">
      <path d="M-108 0H108V8H-108ZM-101-7H101V0H-101ZM-94-16H94V-7H-94Z"/>
      ${repeat(8, i => `<g transform="translate(${i * 24 - 84} -16)"><path d="M-7 0L-5-81H5L7 0ZM-9-85H9V-80H-9Z"/><path fill="#bf7350" d="M4-80L5-80L7 0H4Z"/></g>`)}
      <path d="M-101-101H101V-85H-101ZM-108-105L0-142L108-105V-101H-108Z"/>
      <path fill="#925343" d="M-89-106L0-136L89-106L0-130Z M-95-91H95V-89H-95Z"/>
    </g>`;
    // Short, broken reflections follow the disc down the water.
    const glints = repeat(35, i => {
      const t = i / 35, w = (18 + 85 * t) * (1.3 + Math.sin(i * 19.9));
      const x = Math.sin(i * 10.1) * (50 + t * 80) - w / 2;
      return `<path d="M${x.toFixed(1)} ${(184 + t * t * 260).toFixed(1)}h${w.toFixed(1)}l-8 ${(1 + t * 3).toFixed(1)}Z" opacity="${(.95 - t * .84).toFixed(2)}"/>`;
    });
    const birds = [[-205,-4,1],[-171,-26,.65],[-134,-11,.5],[251,64,.55],[267,53,.38]];
    const frame = document.createElement("div");
    // Literal artwork only. No account data or network resources enter this template.
    frame.innerHTML = `<svg class="harbor" aria-hidden="true" focusable="false" viewBox="-1200 -450 2400 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dawn" x2="0" y2="1">
          <stop stop-color="#081b21"/><stop offset=".43" stop-color="#16383e"/><stop offset=".65" stop-color="#37575b"/><stop offset=".78" stop-color="#d5825f"/><stop offset="1" stop-color="#ffdea2"/>
        </linearGradient>
        <linearGradient id="strait" x2="0" y2="1">
          <stop stop-color="#e79a70"/><stop offset=".32" stop-color="#6b7970"/><stop offset=".69" stop-color="#235057"/><stop offset="1" stop-color="#0b252c"/>
        </linearGradient>
        <radialGradient id="corona"><stop stop-color="#fff3ba"/><stop offset="1" stop-color="#ffa15b" stop-opacity="0"/></radialGradient>
      </defs>
      <path fill="url(#dawn)" d="M-1200-450H1200V183H-1200Z"/>
      <g class="sun">
        <circle cy="155" r="245" fill="url(#corona)"/>
        <circle cy="155" r="94" fill="#ffe5ab"/>
        <g fill="none" stroke="#ffe3a3" opacity=".58"><circle cy="155" r="106"/><circle cy="155" r="110"/>
        ${repeat(43,i=>`<path transform="rotate(${i * 4.2 - 88} 0 155)" d="M0 39V${i%3 ? 32 : 20}"/>`)}</g>
      </g>
      <g fill="#ffd7a3" opacity=".44">
        <path d="M-553 78L-320 62L-219 73L-125 75ZM-202 95L-67 97L-317 101ZM105 96L301 82L528 98ZM164 111L30 116L394 114Z"/>
      </g>
      <path fill="#a76b55" d="M-1200 182V38L-496 36L-241 144L-195 135L-121 164L-83 169L-53 182ZM1200 182V40L486 73L313 131L234 115L170 149L132 152L52 182Z"/>
      <path fill="#715855" d="M-1200 182V62L-448 85L-294 139L-270 152L-231 149L-122 182ZM1200 182V60L445 96L208 171L163 173L123 182Z"/>
      <path fill="url(#strait)" d="M-1200 182H1200V450H-1200Z"/>
      <g fill="#ffe7a8" class="glints">${glints}</g>
      <g fill="#113138" opacity=".55">${repeat(24,i=>`<path d="M${(i*197)%1200-600} ${221+(i*61)%226}h${27+i*3}l-53 ${1+i%4}Z"/>`)}</g>
      <g class="gulls" fill="#223639">${birds.map(([x,y,k])=>`<path transform="translate(${x} ${y}) scale(${k})" d="M-18-6Q-8-7 0 1Q9-6 19-4Q8-3 0 6Q-8-3-18-6Z"/>`).join("")}</g>
      <g class="sailing"><g transform="translate(78 281)">
        <path fill="#122d30" d="M-90-11Q-56-2 86-12L67 5H-61Q-78 3-90-11ZM-84-9Q-100-38-79-32Q-95-32-76-8ZM-3-6V-137H0V-6Z"/>
        <path stroke="#60382b" stroke-width="3" d="M-63-104L55-116"/>
        <path fill="#913e20" d="M-57-102L51-114Q21-82 56-23Q-6-38-67-18Q-87-59-57-102"/>
        <path fill="#c76030" d="M-57-102L-35-104Q-64-69-46-24L-67-18Q-87-59-57-102M-16-106L26-111Q2-70 29-28L-14-29Q-35-67-16-106"/>
        <path fill="#ffdd99" d="M-1-137L39-130L-1-124Z"/>
        <path fill="#132d30" opacity=".6" d="M-60 9H69L-21 13L44 18L-50 17L-8 12Z"/>
      </g></g>
      <g class="shore">
        <g fill="#22464a">
          <path d="M-1200 0L-593 0L-440 43L-399 87L-322 124L-297 172L-219 193L-1200 214ZM1200-65L711-65L540 15L407 65L336 145L269 164L248 198L1200 224Z"/>
          ${cypress(-399,93,106)}${cypress(-373,106,81)}${cypress(418,90,128)}${cypress(447,66,156)}
        </g>
        ${temple}
        <g fill="#102c31">
          <path d="M-1200-170L-721-141L-656 12L-630 38L-415 38L-398 78L-399 92L-371 159L-309 190L-293 222L-1200 317ZM1200-182L749-155L662-89L556 1L505 32L418 141L380 201L292 234L1200 293Z"/>
          ${cypress(-659,48,212)}${cypress(-691,38,243)}${cypress(521,59,214)}${cypress(560,23,248)}${cypress(606,9,184)}
          <path d="M307 172L313 95H335L343 179ZM307 87H341V95H307ZM310 87V69H314V87ZM334 87V69H338V87ZM301 69L324 55L346 69Z"/>
          <path fill="#fff3b1" d="M314 69H334V87H314Z"/>
        </g>
        <path fill="#0a2026" d="M-1200 53L-613 203L-497 288L-324 324L-264 373L-149 417L-104 450H-1200ZM1200 108L793 181L648 224L559 314L385 337L341 399L243 416L187 450H1200Z"/>
      </g>
    </svg>`;
    return frame.firstElementChild;
  }

  // A quiet print behind the sign-in form, also when motion is disabled.
  function print(scene) {
    const door = document.querySelector(".door");
    if (door && !door.querySelector(".harbor")) door.prepend(scene || harbor());
  }
  window.__talthoPrint = print;

  function accelerated() {
    try {
      const gl = document.createElement("canvas").getContext("webgl2", {failIfMajorPerformanceCaveat: true});
      if (!gl) return false;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
    } catch { return false; }
  }

  window.__talthoAwaken = function ({boot, mode, hold, onReveal, onEnd}) {
    const full = mode === "full";
    if (!Element.prototype.animate || (full && !accelerated())) return null;
    const mark = boot.querySelector(".boot-mark");
    const motions = [];
    let scene, timer, started, ready = false, stopped = false, leaving = false;
    function move(node, frames, duration, delay = 0, easing = "cubic-bezier(.2,.72,.24,1)") {
      motions.push(node.animate(frames, {duration, delay, easing, fill:"both"}));
    }
    function play() {
      started = performance.now();
      if (!full) {
        move(mark, [{opacity:.65, transform:"translateY(4px)"}, {opacity:1, transform:"none"}], 210);
        return;
      }
      // Reserve the long opening at the start, even on a reload during the crossing.
      try { localStorage.setItem("taltho_boot_full", Date.now()); } catch {}
      scene = harbor();
      boot.prepend(scene);
      boot.classList.add("show");
      const layer = name => scene.querySelector("." + name);
      move(scene, [{opacity:0},{opacity:1}], 820);
      move(layer("sun"), [{transform:"translateY(130px)"},{transform:"translateY(0)"}], 2100);
      move(layer("glints"), [{opacity:0},{opacity:1}], 1600, 300);
      move(layer("shore"), [{transform:"translateY(60px)"},{transform:"translateY(0)"}], 1600);
      move(layer("sailing"), [{transform:"translateX(-190px)"},{transform:"translateX(0)"}], 3200, 0, "linear");
      move(layer("gulls"), [{transform:"translate(52px,56px)"},{transform:"translate(-28px,0)"}], 3100, 0, "linear");
      move(mark, [{opacity:0,transform:"translateY(48px) scale(.5)"},{opacity:1,transform:"none"}], 780, 530);
      move(boot.querySelector(".boot-name"), [{opacity:0,transform:"translateY(12px)"},{opacity:1,transform:"none"}], 520, 960);
    }
    function rest() {
      stopped = true;
      clearTimeout(timer);
      motions.splice(0).forEach(m => m.cancel());
      scene?.remove();
      if (leaving && scene) print(scene);
      scene = null;
      boot.classList.remove("show");
      removeEventListener("pointerdown", skip, true);
      removeEventListener("keydown", skip, true);
      document.removeEventListener("visibilitychange", hide);
    }
    function leave() {
      if (leaving) return;
      leaving = true;
      clearTimeout(timer);
      onReveal();
      boot.classList.add("out");
      if (stopped || document.hidden) { rest(); onEnd(); return; }
      setTimeout(() => { rest(); onEnd(); }, 210);
    }
    function skip(event) {
      if (leaving) return;
      if (event?.type === "keydown") event.preventDefault();
      if (ready) leave();
      else rest();
    }
    function hide() { if (document.hidden) skip(); }
    function begin() {
      try { play(); } catch { rest(); }
    }
    addEventListener("pointerdown", skip, true);
    addEventListener("keydown", skip, true);
    document.addEventListener("visibilitychange", hide);
    // A saved desktop connection will navigate to the web app, which owns its own opening.
    if (!hold) begin();
    return {rest, finish(immediate) {
      ready = true;
      if (immediate || stopped || document.hidden) { rest(); leave(); return; }
      if (hold) begin();
      const left = started + (full ? 2650 : 160) - performance.now();
      if (stopped || left <= 0) leave();
      else timer = setTimeout(leave, left);
    }};
  };
})();
