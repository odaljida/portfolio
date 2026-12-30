/* UI Gallery: 작품 위에 붙은 뿌연 반투명 필름. 마우스를 올리면 모서리가 들리고, 누르거나 당기면 벗겨짐 */
(() => {
  // 직접 조정하는 값
  const REST = 0.085;      // 가만히 있을 때 모서리가 들린 정도 (0~1)
  const CORNER = 0.19;     // 마우스를 올렸을 때 들리는 정도
  const BLUR = 1.7;        // 필름 너머가 흐린 정도(px)
  const MILKY = 0.16;      // 필름의 뿌연 정도 (0~1)
  const TEAR_TIME = 0.95;  // 다 벗겨지기까지 걸리는 시간(초)
  const CURL = 0.055;      // 말리는 굵기 (클수록 둥글게 말림)
  const ANGLE = [-0.82, 0.57]; // 벗겨지는 방향: 오른쪽 위에서 왼쪽 아래로
  const LET_GO = 0.42;     // 잡아당겨 이만큼 넘기면 놓아도 끝까지 벗겨짐

  const cards = document.querySelectorAll('.pick, .tile');
  if (!cards.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'peel';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true });
  if (!gl) return;
  document.body.append(canvas);
  document.documentElement.classList.add('has-peel');

  const FRAG = `#version 300 es
  precision highp float;
  uniform sampler2D uTex; uniform vec4 uRect; uniform vec2 uDir; uniform float uFold, uRoll, uCorner, uAlpha, uHeight, uDpr, uLod, uBlur, uMilky; out vec4 o;
  const float PI = 3.14159265;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float edge(vec2 p){ vec2 q = abs(p - uRect.zw * 0.5) - uRect.zw * 0.5 + uCorner; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCorner; }
  float cover(vec2 p){ return smoothstep(0.5, -0.5, edge(p) * 1.4); }
  vec3 image(vec2 p){ return textureLod(uTex, clamp(p / uRect.zw, 0.002, 0.998), uLod).rgb; }
  vec4 over(vec4 a, vec4 b){ return a + b * (1.0 - a.a); }
  // 붙어 있는 필름 너머: 살짝 흐리고 뿌옇게, 비스듬한 광택
  vec3 frost(vec2 p){
    vec3 c = image(p); float n = 1.0;
    for (int i = 0; i < 16; i++) {
      float k = float(i) + 0.5, r = sqrt(k / 16.0) * uBlur, t = k * 2.39996;
      c += textureLod(uTex, clamp((p + r * vec2(cos(t), sin(t))) / uRect.zw, 0.002, 0.998), uLod + 0.8).rgb; n += 1.0;
    }
    c = mix(c / n, vec3(0.965, 0.970, 0.968), uMilky);
    float x = (p.x + p.y * 0.55) / uRect.z;
    float gloss = smoothstep(0.52, 0.60, x) * smoothstep(0.86, 0.78, x) + 0.6 * smoothstep(0.93, 0.96, x) * smoothstep(1.04, 1.01, x);
    return c + 0.045 * gloss + (hash(floor(p * 2.0)) - 0.5) * 0.022;
  }
  // 들려서 말린 필름: 밑이 비치고, 휘는 곳에 빛이 맺히고, 가장자리가 밝은 선으로 보임
  vec4 flapped(vec2 p, vec2 q, float turn){
    float b = cover(q); if (b <= 0.0) return vec4(0.0);
    float bright = 0.34 + 0.42 * exp(-pow((turn - 2.25) * 3.2, 2.0)) + 0.16 * exp(-pow((turn - 1.62) * 5.0, 2.0));
    vec3 veil = vec3(0.985, 0.992, 0.995) * mix(0.86, 1.0, smoothstep(PI * 0.5, PI * 0.8, turn));
    vec4 f = vec4(veil, 1.0) * clamp(bright, 0.0, 0.9);
    f = over(vec4(1.0) * 0.75 * smoothstep(1.6, 0.4, abs(edge(q) + 0.9)), f);
    float inside = cover(p);
    return over(f, vec4(frost(p) * inside, inside)) * b;
  }
  void main(){
    vec2 p = vec2(gl_FragCoord.x / uDpr, uHeight - gl_FragCoord.y / uDpr) - uRect.xy;
    float s = dot(p - vec2(uRect.z, 0.0), uDir), lift = smoothstep(0.0, uRoll * 2.0, uFold);
    o = vec4(0.0);
    if (s >= uFold) {
      vec2 flap = p + (uFold - (PI * uRoll + s - uFold) - s) * uDir;
      float c = cover(p), far = max(edge(flap), 0.0);
      vec3 col = frost(p) * (1.0 - 0.20 * lift * exp(-far / (uRoll * 0.8)));
      o = over(flapped(p, flap, PI), vec4(col * c, c));
    } else {
      float d = max(uFold - uRoll - s, 0.0);
      o = vec4(0.0, 0.0, 0.0, 0.22 * lift * exp(-d / (uRoll * 1.1)) * cover(p));
      if (s > uFold - uRoll) {
        float x = (uFold - s) / uRoll, t = asin(clamp(x, 0.0, 1.0));
        vec2 low = p + (uFold - t * uRoll - s) * uDir, high = p + (uFold - (PI - t) * uRoll - s) * uDir;
        float c = cover(low);
        o = over(vec4(frost(p) * (1.0 - 0.10 * x) * c, c), o);
        o = over(flapped(p, high, PI - t), o);
      }
    }
    o *= uAlpha;
  }`;
  const program = gl.createProgram();
  [[gl.VERTEX_SHADER, `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`], [gl.FRAGMENT_SHADER, FRAG]].forEach(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  });
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.SCISSOR_TEST);
  gl.uniform2f(gl.getUniformLocation(program, 'uDir'), ...ANGLE);
  const at = Object.fromEntries(['uRect', 'uFold', 'uRoll', 'uCorner', 'uAlpha', 'uHeight', 'uDpr', 'uLod', 'uBlur', 'uMilky'].map((n) => [n, gl.getUniformLocation(program, n)]));

  const sheets = [...cards].map((el) => {
    const img = el.querySelector('img');
    const film = document.createElement('canvas');
    film.className = 'film';
    film.setAttribute('aria-hidden', 'true');
    img.after(film);
    // dirty: 붙어 있는 모습을 다시 그려야 함
    return { el, img, film, texture: null, now: REST, goal: REST, tear: null, gone: false, pull: null, dirty: true };
  });

  let request = 0;
  let before = 0;
  const wake = () => { if (!request) { before = performance.now(); request = requestAnimationFrame(frame); } };
  const reach = (r) => -(r.width * ANGLE[0] - r.height * ANGLE[1]); // 모서리에서 반대쪽 끝까지

  function load(sheet) {
    if (sheet.texture || !sheet.img.complete || !sheet.img.naturalWidth) return !!sheet.texture;
    sheet.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet.img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return true;
  }

  // 필름 한 장을 (x, y) 자리에 그림
  function paint(sheet, x, y, w, h, H, dpr) {
    const long = reach({ width: w, height: h });
    const fold = sheet.now * long * 1.02;
    gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
    gl.uniform4f(at.uRect, x, y, w, h);
    gl.uniform1f(at.uFold, fold);
    gl.uniform1f(at.uRoll, Math.min(long * CURL * (0.45 + sheet.now * 1.4), Math.max(fold * 0.5, 1)));
    gl.uniform1f(at.uCorner, parseFloat(getComputedStyle(sheet.el).borderRadius) || 0);
    gl.uniform1f(at.uAlpha, 1 - Math.min(Math.max((sheet.now - 0.74) / 0.26, 0), 1) ** 1.5);
    gl.uniform1f(at.uHeight, H);
    gl.uniform1f(at.uDpr, dpr);
    gl.uniform1f(at.uBlur, BLUR);
    gl.uniform1f(at.uMilky, MILKY);
    gl.uniform1f(at.uLod, Math.max(0, Math.log2(sheet.img.naturalWidth / (w * dpr))));
    gl.scissor(Math.floor((x - w) * dpr), Math.floor((H - y - h * 2) * dpr), Math.ceil((w * 2 + 40) * dpr), Math.ceil((h * 2 + 40) * dpr));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function wipe() {
    gl.scissor(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function frame(ms) {
    const dt = Math.min((ms - before) / 1000, 0.05);
    before = ms;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    // 가만히 있는 필름은 한 번만 그려 카드 안에 붙여 둠 (스크롤해도 어긋나지 않음)
    for (const sheet of sheets) {
      const [cw, ch] = [sheet.el.clientWidth, sheet.el.clientHeight];
      if (!sheet.dirty || sheet.gone || sheet.tear || sheet.now !== REST || !cw || !load(sheet)) continue;
      wipe();
      paint(sheet, 0, 0, cw, ch, H, dpr);
      sheet.film.width = Math.round(cw * dpr);
      sheet.film.height = Math.round(ch * dpr);
      sheet.film.getContext('2d').drawImage(canvas, 0, 0);
      sheet.dirty = false;
    }
    wipe();
    let busy = false;
    for (const sheet of sheets) {
      if (sheet.tear) {
        const t = Math.min((ms - sheet.tear.start) / (TEAR_TIME * 1000), 1);
        // 처음엔 붙어 있다가 떨어지기 시작하면 빨라짐
        sheet.now = sheet.tear.from + (1 - sheet.tear.from) * (t * t * (3 - 2 * t)) ** 1.15;
        if (t >= 1) {
          const done = sheet.tear.done;
          Object.assign(sheet, { tear: null, gone: true, now: 1, goal: 1 });
          done();
        }
      } else if (!sheet.gone) {
        sheet.now += (sheet.goal - sheet.now) * (1 - Math.exp(-dt * (sheet.pull ? 22 : 8)));
        if (Math.abs(sheet.goal - sheet.now) < 0.001) sheet.now = sheet.goal;
      }
      const live = !sheet.gone && (sheet.now !== REST || sheet.tear) && load(sheet);
      sheet.film.style.visibility = live || sheet.gone ? 'hidden' : '';
      if (!live) continue;
      busy = true;
      const box = sheet.el.getBoundingClientRect();
      if (box.bottom < -box.height || box.top > H + box.height) continue;
      paint(sheet, box.left, box.top, box.width, box.height, H, dpr);
    }
    request = busy ? requestAnimationFrame(frame) : 0;
  }

  function tear(sheet, done) {
    if (sheet.tear || sheet.gone) return;
    if (!load(sheet)) { done(); return; }
    sheet.tear = { start: performance.now(), from: sheet.now, done };
    wake();
  }
  sheets.forEach((sheet) => {
    const { el } = sheet;
    const tile = el.classList.contains('tile');
    let passing = false; // 다 벗긴 뒤 크게 보기를 부르는 중
    let pulled = false;
    // 갤러리에서는 벗긴 뒤 바로 크게 열리고, 메인에서는 선명해진 작품이 그대로 남음 (한 번 더 누르면 갤러리로)
    const open = () => {
      el.classList.add('is-peeled');
      if (!tile) return;
      passing = true;
      el.click();
      passing = false;
    };
    const rest = (over) => { if (!sheet.tear && !sheet.pull && !sheet.gone) { sheet.goal = over ? CORNER : REST; wake(); } };

    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') rest(true); });
    el.addEventListener('pointerleave', () => rest(false));
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) rest(true); });
    el.addEventListener('blur', () => rest(false));
    el.addEventListener('dragstart', (e) => e.preventDefault());

    el.addEventListener('click', (e) => {
      if (passing) return;
      if (pulled) { pulled = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (sheet.gone || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      tear(sheet, open);
    }, true);

    if (!tile) return;
    // 갤러리에서는 필름을 직접 잡아당길 수도 있음
    el.addEventListener('pointerdown', (e) => {
      pulled = false;
      if (e.pointerType !== 'mouse' || e.button || sheet.tear || sheet.gone) return;
      sheet.pull = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!sheet.pull) return;
      const dx = e.clientX - sheet.pull.x, dy = e.clientY - sheet.pull.y;
      if (!pulled && Math.hypot(dx, dy) < 8) return;
      pulled = true;
      const along = (dx * ANGLE[0] + dy * ANGLE[1]) / reach(el.getBoundingClientRect());
      sheet.goal = Math.min(Math.max(CORNER + along * 0.75, REST), 0.8);
      wake();
    });
    const release = () => {
      if (!sheet.pull) return;
      sheet.pull = null;
      if (pulled && sheet.goal > LET_GO) tear(sheet, open); else rest(el.matches(':hover'));
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  });
  sheets.forEach((sheet) => { if (!sheet.img.complete) sheet.img.addEventListener('load', wake, { once: true }); });
  addEventListener('resize', () => { sheets.forEach((sheet) => { sheet.dirty = true; }); wake(); });
  wake();
})();
