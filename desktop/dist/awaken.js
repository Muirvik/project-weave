// The startup show: one spark bursts into a turning globe of woven light, which becomes the face of the app
// and opens the screen with a wave. The desktop start page uses an exact copy of this file.
(function () {
  var BURST = 0.55;       // seconds of ember before the spark bursts
  var FORM = 1.5;         // seconds from burst to finished globe
  var BUNDLES = 64;       // yarns in the globe, half of them in each direction
  var MOST_AGENTS = 8;

  var clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var step = function (a, b, x) { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  var mix = function (a, b, k) { return a + (b - a) * k; };
  var out = function (x) { x = 1 - clamp(x); return 1 - x * x * x; };
  var both = function (x) { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2; };
  var spring = function (x) { x = clamp(x); return 1 - Math.exp(-6 * x) * Math.cos(7.5 * x) * (1 - x); };

  var HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";
  var RANDOM = "float rnd(float n){return fract(sin(n*12.9898+4.1414)*43758.5453);}\n";

  // Every line is a ribbon that the graphics card works out from its number alone.
  var LINES = HEAD + RANDOM + [
    "uniform float time,burst,form,spin,bright,seg,strands,globe,dpr,agents;",
    "uniform vec2 size,mid;uniform float radius,orbit;uniform vec3 thread[4];",
    "uniform vec4 agent[8];uniform vec3 agentInk[8];uniform int kind;",
    "out vec4 ink;out float across;",
    "const float PI=3.14159265;",
    "vec3 turn(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);}",
    "vec3 lean(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}",
    "vec3 roll(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}",
    "vec3 camera(vec3 p){return roll(lean(turn(p,spin),.42),-.3);}",
    "vec2 flat2(vec3 p){return p.xy*3.6/max(3.6-p.z,.6);}",
    // One yarn: many strands beside each other, going over and under the yarns of the other direction.
    "vec3 yarn(float n,float u){",
    " float b=floor(n/strands),r=rnd(n),r2=rnd(n+71.),way=mod(b,2.)*2.-1.;",
    " float th=mix(.05,PI-.05,u),tw=(u-.5)*PI*1.25;",
    " float spread=(mod(n,strands)+.5)/strands-.5;",
    " float ph=b*2.*PI/globe+way*(tw+(1.-form)*(3.+2.*r)*(u-.5))+spread*.075;",
    " float over=way*cos(globe*.5*tw+b*PI*.5)*.011;",
    " float rr=1.+over-spread*spread*.06+(r2-.5)*.006;",
    " vec3 woven=rr*vec3(sin(th)*cos(ph),cos(th),sin(th)*sin(ph));",
    " float a=r*6.2831,z=r2*2.-1.,q=sqrt(1.-z*z);",
    " float reach=(.5+2.3*rnd(n+9.))*(1.-exp(-max(burst,0.)*3.2));",
    " vec3 wild=vec3(q*cos(a),z,q*sin(a))*reach*(1.-u*.55);",
    " wild=turn(wild,(1.6*length(wild)+burst)*(.5+r2*.8));",
    " float k=smoothstep(0.,1.,clamp(form*1.7-rnd(b+33.)*.45-r*.25,0.,1.));",
    " return mix(wild,woven,k);}",
    // Far loops, like the field lines around a magnet.
    "vec3 loop(float n,float u){",
    " float th=mix(.16,PI-.16,u),l=1.22+1.5*pow(rnd(n),1.6),s=sin(th);",
    " vec3 p=vec3(s*cos(0.),cos(th),0.)*l*s*s;return turn(p,rnd(n+5.)*6.2831-time*.12);}",
    // The path of an agent around the globe; the script uses the same sum for the faces.
    "vec3 track(int a,float n,float u){",
    " float t=time-u*.5;vec4 g=agent[a];float an=g.x+t*2.;float o=1.-pow(1.-clamp((t-g.z)/.6,0.,1.),3.);",
    " vec3 p=vec3(cos(an),0.,sin(an))*o*(1.+(rnd(n)-.5)*.07*u);return roll(lean(p,.3),g.y);}",
    "vec3 at(float n,float u,int a){return kind==0?camera(yarn(n,u)):kind==1?camera(loop(n,u)):track(a,n,u);}",
    "void main(){",
    " float n=float(gl_InstanceID),u=float(gl_VertexID>>1)/seg,side=float(gl_VertexID&1)*2.-1.;",
    " int a=int(mod(n,max(agents,1.)));float r=rnd(n+17.);",
    " vec3 p=at(n,u,a),q=at(n,u+.004,a);float px=kind==2?orbit:radius;",
    " vec2 s=flat2(p)*px,e=flat2(q)*px-s;vec2 w=vec2(-e.y,e.x)/max(length(e),1e-4);",
    " float near=smoothstep(-1.1,1.1,p.z),glow,wide;vec3 c;",
    " if(kind==0){",
    "  float b=floor(n/strands);c=thread[int(mod(floor(b*.5)+mod(b,2.)*2.,4.))];",
    "  float run=fract(u*.8-time*(.24+.2*r)+r*7.),pulse=exp(-run*16.)+.5*exp(-run*5.);",
    "  float pole=mix(.12,1.,smoothstep(.1,.75,sin(u*PI)));",
    "  glow=(.085+1.05*pulse*step(.55,rnd(n+3.)))*mix(.16,1.,near*near)*mix(1.,pole,form);",
    "  glow*=mix(2.2*smoothstep(0.,.12,u)*smoothstep(1.,.3,u)+.3,1.,form);",
    "  c=mix(c,vec3(1.),pulse*.3);wide=mix(.8,1.35,near);",
    " }else if(kind==1){",
    "  c=thread[int(mod(n,4.))];float run=fract(u*.9-time*(.3+.2*r)+r*5.);",
    "  glow=(.05+.8*exp(-run*11.))*smoothstep(0.,.2,form-abs(u-.5)*1.4)*mix(.3,1.,near)*form*smoothstep(.95,1.25,length(p));",
    "  c=mix(c,vec3(1.),exp(-run*22.)*.6);wide=1.;",
    " }else{",
    "  c=agentInk[a];glow=.55*pow(1.-u,1.6)*agent[a].w*mix(.35,1.,near)*step(agent[a].z,time-u*.5);wide=mix(1.6,.7,u);",
    " }",
    " wide*=dpr;s=mid+s+w*side*(wide+1.);across=side*(wide+1.)/wide;",
    " ink=vec4(c,1.)*glow*bright;",
    " gl_Position=vec4(s/size*2.,0.,1.);}"
  ].join("\n");
  var LINES_INK = HEAD + "in vec4 ink;in float across;out vec4 o;void main(){o=ink*exp(-across*across*2.4);}";

  // Dust: pulled in by the ember, blown away by the burst, then drifting.
  var DUST = HEAD + RANDOM + [
    "uniform float time,burst,bright,dpr;uniform vec2 size,mid;uniform float reach;uniform vec3 thread[4];out vec4 ink;",
    "void main(){float n=float(gl_VertexID),r=rnd(n),a=rnd(n+3.)*6.2831,l;",
    " if(burst<0.){float f=fract(r*9.+time*(.5+r*.5));l=pow(1.-f,1.7)*(.25+.5*rnd(n+8.));a+=l*2.2;ink=vec4(smoothstep(0.,.3,f)*smoothstep(1.,.85,f));}",
    " else{l=(.08+1.1*sqrt(rnd(n+8.)))*(1.-exp(-burst*(2.+2.*r)))+burst*.012;a+=burst*.035;ink=vec4(.35+.65*sin(time*(1.+3.*r)+n)*sin(time+n));ink*=smoothstep(0.,.25,burst);}",
    " vec3 c=mix(thread[int(mod(n,4.))],vec3(1.),.35);ink=vec4(c,1.)*abs(ink.x)*bright*(.6+1.6*rnd(n+1.));",
    " gl_Position=vec4((mid+vec2(cos(a),sin(a))*l*reach)/size*2.,0.,1.);gl_PointSize=(2.+4.*rnd(n+2.)*rnd(n+4.))*dpr;}"
  ].join("\n");
  var DUST_INK = HEAD + "in vec4 ink;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;o=ink*exp(-d*d*3.)*step(d,1.);}";

  var FULL = HEAD + "out vec2 uv;void main(){uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(uv*2.-1.,0.,1.);}";
  var BLUR = HEAD + [
    "in vec2 uv;out vec4 o;uniform sampler2D pic;uniform vec2 way;",
    "void main(){o=texture(pic,uv)*.196;",
    " o+=(texture(pic,uv+way*1.41)+texture(pic,uv-way*1.41))*.297*.99;",
    " o+=(texture(pic,uv+way*3.29)+texture(pic,uv-way*3.29))*.0945;",
    " o+=(texture(pic,uv+way*5.18)+texture(pic,uv-way*5.18))*.0104;}"
  ].join("\n");
  // Puts it together: light on black, or coloured ink on white paper, with the opening of the wave.
  var FINISH = HEAD + RANDOM + [
    "in vec2 uv;out vec4 o;uniform sampler2D pic,soft,wide;uniform vec2 size,mid;uniform vec3 ground,brand,thread[4];",
    "uniform float dark,core,coreSize,flash,ring,ringGlow,wave,waveGlow,dpr,time;",
    "void main(){vec2 p=(uv-.5)*size-mid;float d=length(p),a=atan(p.y,p.x);",
    " vec4 l=texture(pic,uv)+texture(soft,uv)*.75+texture(wide,uv)*.6;",
    " float h=exp(-d*d/(coreSize*coreSize))*core,g=coreSize/(d+coreSize);h+=core*.22*g*g;",
    " l+=vec4(mix(brand,vec3(1.),clamp(h*.9,0.,.92)),1.)*h;",
    " float f=flash*exp(-d/(.3*size.y));l+=vec4(mix(brand,vec3(1.),.25+.5*clamp(f-.4,0.,1.)),1.)*f;",
    " float rw=3.*dpr+ring*.02,rg=(d-ring)/rw;l+=vec4(mix(brand,vec3(1.),.4),1.)*exp(-rg*rg)*ringGlow;",
    // The edge of the wave is a braid of coloured threads.
    " float shut=1.;if(wave>0.){float bend=(sin(a*5.+time*3.)+sin(a*9.-time*4.))*wave*.006;",
    "  shut=smoothstep(-10.*dpr,10.*dpr,d-wave-bend);",
    "  for(int i=0;i<4;i++){float k=float(i),off=sin(a*(7.+k*2.)+time*(5.+k)+k*1.57)*(7.*dpr+wave*.018)+bend;",
    "   float x=(d-wave-off)/(1.7*dpr);vec3 c=thread[i];l+=vec4(mix(c,vec3(1.),.25),1.)*(1./(1.+x*x*.6)+.1*exp(-x*x*.0009))*waveGlow;}}",
    " vec3 c;float cover;",
    " if(dark>.5){vec3 x=max(mix(vec3(dot(l.rgb,vec3(.3,.5,.2))),l.rgb,1.75),0.);vec3 m=1.-exp(-x*1.4);c=ground*shut+m*(1.-ground*shut);cover=shut;}",
    " else{vec3 k=max(vec3(l.a)-l.rgb*1.02,0.)*1.25+l.a*.05;vec3 m=exp(-k);float t=1.-min(m.r,min(m.g,m.b));",
    "  vec3 over=t>.001?(m-(1.-t)):vec3(0.);cover=mix(t,1.,shut);c=mix(over,ground*m,shut);}",
    " c+=(rnd(dot(gl_FragCoord.xy,vec2(1.,57.31))*.013+time)-.5)/255.*shut;",
    " o=vec4(clamp(c,0.,1.),cover);}"
  ].join("\n");

  function program(gl, vertex, fragment) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(function (part) {
      var s = gl.createShader(part[0]);
      gl.shaderSource(s, part[1]);
      gl.compileShader(s);
      gl.attachShader(p, s);
      p.log = function () { return gl.getShaderInfoLog(s) || gl.getProgramInfoLog(p); };
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("startup show: " + p.log());
    var spots = {};
    return {
      use: function () { gl.useProgram(p); return this; },
      set: function (name, value) {
        var at = name in spots ? spots[name] : (spots[name] = gl.getUniformLocation(p, name));
        if (at === null) return this;
        if (typeof value === "number") gl.uniform1f(at, value);
        else gl["uniform" + (value.wide || value.length) + "fv"](at, value.data || value);
        return this;
      },
      whole: function (name, value) { gl.uniform1i(gl.getUniformLocation(p, name), value); return this; }
    };
  }

  function rgb(text) {
    var m = /^#(..)(..)(..)$/.exec(text);
    if (m) return m.slice(1).map(function (h) { return parseInt(h, 16) / 255; });
    m = (text || "").match(/[\d.]+/g) || [0, 0, 0];
    return m.slice(0, 3).map(function (v) { return v / 255; });
  }

  // Starts the show in `o.boot`. Gives null when this computer cannot draw it.
  window.__weaveAwaken = function (o) {
    var boot = o.boot, canvas = document.createElement("canvas"), gl, lines, dust, blur, finish;
    canvas.className = "boot-sky";
    canvas.setAttribute("aria-hidden", "true");
    try {
      gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
      if (!gl) return null;
      // Without a graphics card the drawing would crawl: then the simple version is better.
      var info = gl.getExtension("WEBGL_debug_renderer_info");
      if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) return null;
      lines = program(gl, LINES, LINES_INK);
      dust = program(gl, DUST, DUST_INK);
      blur = program(gl, FULL, BLUR);
      finish = program(gl, FULL, FINISH);
    } catch (e) {
      console.warn(e);
      return null;
    }
    var deep = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    gl.bindVertexArray(gl.createVertexArray());

    var part = function (name) { return boot.querySelector(name); };
    var mark = part(".boot-mark"), text = part(".boot-lines"), name = part(".boot-name");
    var eyes = boot.querySelectorAll(".boot-eye"), look = part(".boot-face"), smile = part(".boot-smile");
    var flat = [];
    o.brand.threads.slice(0, 4).forEach(function (c) { flat = flat.concat(rgb(c)); });
    var threads = { data: new Float32Array(flat), wide: 3 };

    var clock = 0, before = null, burst = o.hold ? Infinity : BURST, ready = false, finale = null, calm = null;
    var over = false, revealed = false, hurry = false, agents = [], home = null, frame = 0, watchdog = 0;
    var w = 0, h = 0, dpr = 1, limit = 2, strands = 16, slow = 0, worst = 0, counted = 0, targets = [], cx = 0, cy = 0, big = 0, halo = 0;
    var short = o.mode === "short";
    boot.insertBefore(canvas, boot.firstChild);
    boot.classList.add("show");

    function target(width, height) {
      var pic = gl.createTexture(), box = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (s) { gl.texParameteri(gl.TEXTURE_2D, s[0], s[1]); });
      gl.bindFramebuffer(gl.FRAMEBUFFER, box);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0);
      return { pic: pic, box: box, w: width, h: height };
    }

    function resize() {
      w = boot.clientWidth || innerWidth;
      h = boot.clientHeight || innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, limit, Math.sqrt(4.2e6 / (w * h)));
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      targets.forEach(function (t) { gl.deleteTexture(t.pic); gl.deleteFramebuffer(t.box); });
      var fourth = function (n) { return Math.max(1, n >> 2); };
      targets = [target(canvas.width, canvas.height)];
      for (var i = 0; i < 4; i++) targets.push(target(fourth(canvas.width), fourth(canvas.height)));
      // These sizes ignore the transforms that the show itself puts on the face.
      cx = w / 2;
      middle();
      big = Math.min(w * 0.35, h * 0.29, 330);
      halo = 64;
    }

    function put(to, clear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.box : null);
      gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
      if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    }

    function sheet(from, to, x, y) {
      put(to);
      gl.bindTexture(gl.TEXTURE_2D, from.pic);
      blur.use().set("way", [x / to.w, y / to.h]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // The faces that the app already drew under this screen, so the show stars the user's own agents.
    // A message under the name moves the face, so the height is read again for every picture.
    function middle() { cy = mark.parentNode.offsetTop + mark.clientHeight / 2; }

    function gather() {
      var seen = {}, list = [];
      var found = [].slice.call(document.querySelectorAll("#app .face")).map(function (el) { return { el: el, box: el.getBoundingClientRect() }; });
      home = found.filter(function (f) { return f.el.closest(".door"); })[0] || null;
      found.filter(function (f) {
        return f !== home && f.box.width > 0 && f.box.left >= 0 && f.box.right <= w && f.box.top >= 0 && f.box.bottom <= h;
      }).sort(function (a, b) { return b.box.width - a.box.width; }).forEach(function (f) {
        var body = f.el.querySelector(".body"), ink = getComputedStyle(f.el).color, key = ink + (body && body.getAttribute("d"));
        if (seen[key] || list.length >= MOST_AGENTS) return;
        seen[key] = true;
        var twin = f.el.cloneNode(true);
        twin.classList.add("boot-agent");
        twin.classList.remove("busy");
        boot.appendChild(twin);
        f.el.style.visibility = "hidden";
        list.push({ at: f.box.left, el: f.el, twin: twin, ink: rgb(ink) });
      });
      // Everyone gets the place in the ring from where the way home is free, so nobody bumps into another.
      var count = list.length, left = clock + (short || calm !== null ? 0.05 : 2.2) + 0.2;
      var places = list.map(function (_, i) { return i / count * 6.2832 + 0.6; }).sort(function (a, b) { return Math.cos(a) - Math.cos(b); });
      list.sort(function (a, b) { return a.at - b.at; }).forEach(function (a, i) {
        a.phase = places[i] - left * 2;
        a.tilt = (i % 2 ? 0.34 : -0.3) + (i % 3 - 1) * 0.09;
        a.born = clock + 0.05 + i * 0.05;
      });
      agents = list;
    }

    function land(a) {
      if (a.done) return;
      a.done = true;
      a.el.style.visibility = "";
      a.twin.remove();
    }

    function reveal() {
      if (revealed) return;
      revealed = true;
      o.onReveal();
    }

    function end() {
      if (over) return;
      over = true;
      cancelAnimationFrame(frame);
      clearTimeout(watchdog);
      removeEventListener("resize", resize);
      removeEventListener("pointerdown", skip, true);
      removeEventListener("keydown", skip, true);
      document.removeEventListener("visibilitychange", hidden);
      agents.forEach(land);
      if (home) home.el.style.visibility = "";
      reveal();
      o.onEnd();
      canvas.remove();
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    }

    function skip() { hurry = true; if (ready) leave(); }
    function leave() {
      if (over || boot.classList.contains("out")) return;
      reveal();
      boot.classList.add("out");
      agents.forEach(land);
      setTimeout(end, 180);
    }
    // A tab in the background draws nothing, so there the app opens at once.
    function hidden() { if (document.hidden && ready) end(); }

    function draw(now) {
      if (over) return;
      frame = requestAnimationFrame(draw);
      var step1 = before === null ? 0 : (now - before) / 1000;
      before = now;
      // A hiccup while the app loads must not swallow the burst.
      clock += Math.min(step1, 0.1);
      pace(step1);
      if (over) return;
      if (ready && finale === null && clock >= (short || calm !== null ? 0.32 : burst + FORM)) {
        finale = clock;
        gather();
      }
      paint();
    }

    // Too slow for this computer: first draw less, and if that does not help, stop politely.
    function pace(took) {
      if (clock < 0.15 || !took || document.hidden) return;
      slow += took; counted++; worst = Math.max(worst, took);
      if (counted < 12) return;
      // One hiccup while the app loads does not count.
      var mean = (slow - worst) / (counted - 1);
      slow = counted = worst = 0;
      if (mean > 0.09) { if (ready) leave(); else hurry = true; }
      else if (mean > 0.024 && limit > 1) { limit = 1; strands = 8; resize(); }
      else if (mean > 0.034 && strands > 5) { limit = 0.7; strands = 5; resize(); }
    }

    function paint() {
      middle();
      var since = clock - burst, f = finale === null ? -1 : clock - finale, compact = short || calm !== null;
      var form = short ? 1 : step(0.12, FORM - 0.1, since);
      var gatherAt = agents.length ? 1.15 : 0.2;
      var shrink = short ? 1 : calm !== null ? both((clock - calm) / 0.6) : f < 0 ? 0 : both((f - gatherAt) / 0.55);
      var opens = compact ? 0.05 : gatherAt + 1.05;
      var awake = short ? step(0, 0.2, clock) : calm !== null ? step(0.35, 0.6, clock - calm) : f < 0 ? 0 : step(gatherAt + 0.36, gatherAt + 0.6, f);
      var wide = f < 0 ? 0 : clamp((f - opens) / (compact ? 0.55 : 0.8));
      var far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 90;
      var wave = wide > 0 ? halo * 0.5 + far * (0.35 * wide + 0.65 * wide * wide) : 0;
      var swell = f < 0 || compact ? 0 : Math.sin(Math.PI * clamp((f - gatherAt + 0.3) / 0.34)) * 0.07;
      var pop = since < 0 ? 0 : 1 + 0.16 * Math.exp(-since * 2.2) * Math.sin(since * 5);
      var radius = short ? halo : mix(big * pop * (1 + swell), halo, shrink);
      if (wave) radius = Math.max(halo, wave);
      var glow = mix(1, 0.5, shrink) * (wave ? Math.pow(1 - wide, 1.5) * 1.3 : 1) * (short ? step(0, 0.25, clock) : 1);
      var ember = since < 0 ? step(0, 0.4, clock) * (0.75 + 0.25 * Math.sin(clock * 9)) : 0;
      var heart = since < 0 ? ember : short ? 0 : (1.9 * Math.exp(-since * 2.6) + 0.34 + 0.08 * Math.sin(clock * 4)) * (1 - 0.6 * shrink);
      var spin = clock * 0.55 + (short ? 0 : 2.6 * out(since / 2)) + shrink * 1.6;
      var size = [canvas.width, canvas.height], mid = [(cx - w / 2) * dpr, (h / 2 - cy) * dpr];
      if (wave) heart *= 1 - clamp(wide * 4);

      if (wave) reveal();
      if (wide >= 1) return end();

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      put(targets[0], true);
      if (since > 0 || short) {
        var seg = shrink >= 1 ? 48 : w < 600 ? 64 : 84, orbit = orbitSize(shrink) * dpr;
        lines.use().set("time", clock).set("burst", short ? 9 : since).set("form", form).set("spin", spin).set("seg", seg)
          .set("strands", strands).set("globe", BUNDLES).set("dpr", Math.max(dpr, 0.8)).set("size", size).set("mid", mid)
          .set("radius", radius * dpr).set("orbit", orbit).set("thread", threads).set("agents", agents.length)
          .set("bright", glow * 11 / strands).whole("kind", 0);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (seg + 1) * 2, BUNDLES * strands);
        if (!short) {
          lines.set("bright", glow * (1 - 0.75 * shrink)).whole("kind", 1);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (seg + 1) * 2, w < 600 ? 90 : 170);
        }
        if (agents.length && !wave) {
          var spots = new Float32Array(32), inks = new Float32Array(24);
          agents.forEach(function (a, i) {
            spots.set([a.phase, a.tilt, a.born, 1 - step(opens - 0.25, opens, f)], i * 4);
            inks.set(a.ink, i * 3);
          });
          lines.set("bright", 1).set("agent", { data: spots, wide: 4 }).set("agentInk", { data: inks, wide: 3 }).whole("kind", 2);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (seg + 1) * 2, agents.length * 9);
        }
      }
      if (!short) {
        dust.use().set("time", clock).set("burst", since === -Infinity ? -1 : since).set("bright", (since < 0 ? ember : 0.8) * (1 - wide)).set("dpr", dpr)
          .set("size", size).set("mid", mid).set("reach", Math.max(w, h) * 0.6 * dpr).set("thread", threads);
        gl.drawArrays(gl.POINTS, 0, since < 0 ? 70 : w < 600 ? 260 : 620);
      }

      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      sheet(targets[0], targets[1], 0.6, 0);
      sheet(targets[1], targets[2], 0, 1);
      sheet(targets[2], targets[3], 3, 0);
      sheet(targets[3], targets[4], 0, 3);
      sheet(targets[4], targets[3], 7, 0);
      sheet(targets[3], targets[4], 0, 7);
      put(null, true);
      [targets[0], targets[2], targets[4]].forEach(function (t, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.pic); });
      gl.activeTexture(gl.TEXTURE0);
      finish.use().whole("pic", 0).whole("soft", 1).whole("wide", 2).set("size", size).set("mid", mid).set("ground", paper()).set("dark", dark ? 1 : 0)
        .set("brand", rgb(o.brand.color)).set("thread", threads).set("core", heart).set("coreSize", (since < 0 ? 8 + 5 * ember : mix(big * 0.13, halo * 0.6, shrink)) * dpr)
        .set("flash", since < 0 || short ? 0 : 1.5 * Math.exp(-since * 7)).set("ring", Math.max(since, 0) * Math.max(w, h) * 0.95 * dpr)
        .set("ringGlow", since < 0 || short ? 0 : 0.95 * Math.exp(-since * 4.2)).set("wave", wave * dpr).set("waveGlow", wave ? 1.1 * Math.pow(1 - wide, 0.7) : 0)
        .set("dpr", dpr).set("time", clock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      pose(f, opens, wide, awake, shrink, radius, since);
    }

    var ground = null, dark = true;
    function paper() {
      if (!ground) {
        ground = rgb(getComputedStyle(boot).getPropertyValue("background-color"));
        dark = ground[0] + ground[1] + ground[2] < 1.5;
      }
      return ground;
    }

    function orbitSize(shrink) {
      return Math.min(mix(big * 1.42, halo * 1.95, shrink), (w / 2 - 30) / 1.18);
    }

    // The face, the name and the agents are ordinary page elements that follow the same clock.
    function pose(f, opens, wide, awake, shrink, radius, since) {
      var closing = short || calm !== null ? 0 : f - opens;
      var go = wide > 0 ? both(wide * 1.25) : 0, dx = 0, dy = 0, size = 1.28 * mix(0.55, 1, short ? 1 : spring(awake)), seen = clamp(awake * 1.6);
      if (wide > 0 && home) {
        var b = home.el.getBoundingClientRect();
        dx = (b.left + b.width / 2 - cx) * go;
        dy = (b.top + b.height / 2 - cy) * go;
        size = mix(1.28, b.width / 100 * 1.6, go);
        home.el.style.visibility = go >= 1 ? "" : "hidden";
        if (go >= 1) seen = 0;
      } else if (wide > 0) {
        size = 1.28 + wide * 0.9;
        seen = 1 - clamp(wide * 3.2);
      }
      mark.style.opacity = seen;
      mark.style.transform = "translate(" + dx + "px," + dy + "px) scale(" + size + ")";
      var lids = short ? 1 : step(0.55, 1, awake), nod = closing > -0.3 && closing < -0.12 ? Math.abs(closing + 0.21) / 0.09 : 1;
      if (calm !== null) nod = 1;
      for (var i = 0; i < eyes.length; i++) eyes[i].style.transform = "scaleY(" + Math.max(0.08, lids * nod) + ")";
      smile.style.strokeDashoffset = 100 * (1 - lids);
      look.style.transform = wide > 0 ? "" : "translate(" + Math.sin(clock * 2.1) * 2.4 * lids + "px," + Math.cos(clock * 1.7) * lids + "px)";

      var said = short ? 1 : calm !== null ? 1 : step(FORM * 0.55, FORM * 0.95, since);
      name.style.opacity = said;
      name.style.letterSpacing = mix(0.34, -0.02, out(short || calm !== null ? 1 : (since - FORM * 0.55) / 0.9)) + "em";
      text.style.opacity = 1 - clamp(wide * 6);
      text.style.transform = "translateY(" + (wide > 0 ? halo : Math.max(since < 0 && !short ? 20 : 0, radius)) * 1.12 + "px)";

      var around = orbitSize(shrink), body = w < 600 ? 46 : 66;
      agents.forEach(function (a, i) {
        if (a.done) return;
        var angle = a.phase + clock * 2, grown = out((clock - a.born) / 0.6);
        // Same sums as `track` in the drawing above.
        var x = Math.cos(angle) * grown, y0 = 0, z0 = Math.sin(angle) * grown, c = Math.cos(0.3), s = Math.sin(0.3);
        var y = c * y0 - s * z0, z = s * y0 + c * z0, ct = Math.cos(a.tilt), st = Math.sin(a.tilt), px = ct * x - st * y;
        y = st * x + ct * y;
        var deep = 3.6 / (3.6 - z), near = step(-0.9, 0.5, z);
        var left = cx + px * around * deep, top = cy - y * around * deep, big1 = body * (0.62 + 0.38 * near) * deep * (0.2 + 0.8 * grown);
        var fly = wide > 0 ? both((f - opens - i * 0.025) / 0.62) : 0, b = a.el.getBoundingClientRect();
        if (fly >= 1) return land(a);
        left = mix(left, b.left + b.width / 2, fly);
        top = mix(top, b.top + b.height / 2, fly) - Math.sin(Math.PI * fly) * 46;
        big1 = mix(big1, b.width, fly);
        a.twin.style.opacity = clamp((clock - a.born) / 0.12) * mix(0.35 + 0.65 * near, 1, fly);
        a.twin.style.zIndex = near > 0.5 || fly ? 3 : 1;
        a.twin.style.transform = "translate(" + (left - 50) + "px," + (top - 50) + "px) scale(" + big1 / 100 + ")";
      });
    }

    addEventListener("resize", resize);
    addEventListener("pointerdown", skip, true);
    addEventListener("keydown", skip, true);
    document.addEventListener("visibilitychange", hidden);
    canvas.addEventListener("webglcontextlost", function () { if (ready) end(); else hurry = true; });
    resize();
    paper();
    // From here on the canvas paints the background, so that the wave can open it.
    paint();
    boot.style.background = "none";
    frame = requestAnimationFrame(draw);

    return {
      // The app is ready: play the last part, call onReveal when the wave starts and onEnd after it.
      finish: function () {
        if (ready) return;
        ready = true;
        if (burst === Infinity) burst = Math.max(clock + 0.05, BURST);
        if (document.hidden) return end();
        if (hurry) return leave();
        watchdog = setTimeout(end, 14000);
      },
      // Something went wrong: only the face with a small ring of thread, so a message can be read.
      rest: function () { if (calm === null) { calm = clock; if (burst > clock) burst = clock - FORM; } }
    };
  };
})();
