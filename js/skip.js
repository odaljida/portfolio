/* 물수제비 인트로: 돌을 당겼다 놓으면 물 위로 튕기고, 마지막 파문이 첫 화면으로 이어짐 */
(() => {
  // 직접 조정하는 값
  const MIN_SKIPS = 2;     // 살살 던져도 튕기는 횟수
  const MAX_SKIPS = 12;    // 가장 잘 던졌을 때
  const LUCK = 1.6;        // 던질 때마다 달라지는 정도 (횟수)
  const RESULT_STAY = 5;   // 결과를 보여주고 첫 화면으로 넘어가기까지(초)
  const AUTO_THROW = 6;    // 아무것도 안 하면 저절로 던져지기까지(초)
  const STONE_SIZE = 0.78; // 돌 크기
  const START_Z = 3.9;     // 던지기 전 돌까지의 거리
  const FOCAL = 1.2;       // 화각 (클수록 확대)

  const root = document.documentElement;
  clearTimeout(window.skipGuard);
  if (!root.classList.contains('skip-on')) return;

  const el = document.createElement('div');
  el.className = 'skip';
  el.dataset.step = 'ready';
  el.innerHTML = `
    <canvas class="skip__water" aria-hidden="true"></canvas>
    <canvas class="skip__stone" aria-hidden="true"></canvas>
    <div class="skip__text">
      <p class="skip__title" lang="en">Let it ripple.</p>
      <p class="skip__lead">돌을 뒤로 당겼다 놓아 물수제비를 떠보세요.</p>
    </div>
    <p class="skip__count" aria-hidden="true"></p>
    <div class="skip__result" role="status">
      <p class="skip__number"></p>
      <p class="skip__message"></p>
      <div class="skip__buttons">
        <button type="button" class="skip__button" data-again>다시 던지기</button>
        <button type="button" class="skip__button skip__button--main" data-enter>포트폴리오 보기</button>
      </div>
    </div>
    <button type="button" class="skip__throw" aria-label="돌 던지기"></button>
    <button type="button" class="skip__button skip__close">건너뛰기</button>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const water = $('.skip__water');
  const layer = $('.skip__stone');
  const count = $('.skip__count');
  const behind = [...document.querySelectorAll('body > header, body > main, body > footer')];
  behind.forEach((n) => { n.inert = true; });

  const gl = water.getContext('webgl2', { antialias: false, alpha: false });
  const ctx = layer.getContext('2d');
  const sprite = new Image();
  sprite.src = 'assets/stone-spin.webp?v=2';

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uSize; uniform float uTime, uPitch, uFocal; uniform vec3 uCam, uStone; uniform vec4 uDrops[20]; out vec4 o;
  const vec3 CREAM = vec3(0.992, 0.988, 0.976);
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
    float s = sin(uPitch), c = cos(uPitch);
    vec3 ray = vec3(p.x, p.y * c - uFocal * s, p.y * s + uFocal * c);
    // 하늘과 멀리 옅은 산
    float rise = ray.y / max(ray.z, 0.001), side = p.x / uFocal;
    float ridge = 0.028 + 0.075 * (fbm(vec2(side * 3.2 + 4.0, 1.0)) - 0.35) + 0.05 * smoothstep(0.1, 0.8, abs(side));
    float ridge2 = 0.012 + 0.055 * (fbm(vec2(side * 5.5 + 11.0, 5.0)) - 0.35) + 0.02 * smoothstep(0.1, 0.8, abs(side));
    float mist = 0.4 + 0.9 * fbm(vec2(side * 3.0 - uTime * 0.05, rise * 14.0));
    vec3 col = CREAM;
    col = mix(col, vec3(0.62, 0.66, 0.65), 0.22 * mist * smoothstep(-0.002, 0.010, ridge - rise) * smoothstep(-0.02, 0.08, rise + 0.01));
    col = mix(col, vec3(0.55, 0.60, 0.59), 0.24 * mist * smoothstep(-0.002, 0.006, ridge2 - rise) * smoothstep(-0.02, 0.05, rise + 0.01));
    if (ray.y < -0.0005) {
      float t = -uCam.y / ray.y; vec2 w = uCam.xz + ray.xz * t; float far = ray.z * t;
      float dist = length(ray) * t;
      vec2 g = vec2(0.0);
      for (int i = 0; i < 20; i++) {
        float age = uTime - uDrops[i].z; if (age < 0.0 || age > 7.0) continue;
        vec2 v = w - uDrops[i].xy; float r = length(v) + 0.0001, d = r - age * 0.62;
        float k = 19.0, env = uDrops[i].w * exp(-d * d * 9.0) * exp(-age * 0.55) * smoothstep(0.0, 0.18, age);
        g += v / r * env * (k * cos(d * k) - 18.0 * d * sin(d * k));
      }
      // 멀어서 결이 촘촘해지는 곳은 흐리게
      float wave = uFocal * uSize.y * 0.33 * mix(uCam.y / max(dist * dist, 0.01), 1.0 / dist, s * s);
      g *= smoothstep(1.2, 5.0, wave);
      float calm = fbm(vec2(w.x * 0.45 + uTime * 0.05, w.y * 1.25 - uTime * 0.07) + g * 0.004) - 0.47;
      vec3 sea = vec3(0.977, 0.973, 0.961) + calm * vec3(0.050, 0.050, 0.050) * exp(-dist * 0.03);
      sea += clamp(dot(g, normalize(vec2(-0.5, 0.85))) * 0.0085, -0.14, 0.05);
      // 돌 그림자: 물에 가까울수록 작고 진함
      vec2 q = (w - uStone.xy) * vec2(1.0, 1.25); float spread = 0.26 + uStone.z * 0.35;
      sea *= 1.0 - max(0.30 - uStone.z * 0.22, 0.05) * step(-0.5, uStone.z) * exp(-dot(q, q) / (spread * spread));
      col = mix(col, sea, exp(-max(dist - 6.0, 0.0) * 0.045) * smoothstep(0.0, 0.03, -rise));
    }
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    o = vec4(col, 1.0);
  }`;
  let uniform = null;
  if (gl) {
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
    uniform = Object.fromEntries(['uSize', 'uTime', 'uPitch', 'uFocal', 'uCam', 'uStone', 'uDrops'].map((n) => [n, gl.getUniformLocation(program, n)]));
  }

  // ---- 상태 ----
  let step = 'ready'; // ready → fly → result → 끝
  let now = performance.now() / 1000;
  let before = now;
  let W = 0, H = 0, ratio = 1;
  let request = 0;
  let enterTimer = 0;
  let idle = 0;
  const HOME = { x: 0, y: 1.5, z: 0, pitch: 0.17 };
  const cam = { ...HOME };
  let from = null; // 결과 화면으로 카메라를 올리기 시작한 자리
  const stone = { x: 0, y: 0.16, z: START_Z, spin: 4.9, alpha: 1 };
  let hops = [], hop = 0, hopAt = 0, turn = 0, skips = 0;
  let pull = null;
  let splashes = [];
  const drops = new Float32Array(80).fill(-99);
  let dropAt = 0, nextDrop = now + 1.2;

  function drop(x, z, power, delay = 0) {
    drops.set([x, z, now + delay, power], dropAt * 4);
    dropAt = (dropAt + 1) % 20;
  }
  function setStep(name) { step = name; el.dataset.step = name; }

  // 물 위의 자리 → 화면 자리
  function project(x, y, z) {
    const s = Math.sin(cam.pitch), c = Math.cos(cam.pitch);
    const dy = y - cam.y, dz = z - cam.z;
    const depth = Math.max(-dy * s + dz * c, 0.05);
    const k = (FOCAL / depth) * H;
    return { x: W / 2 + (x - cam.x) * k, y: H / 2 - (dy * c + dz * s) * k, k };
  }

  // ---- 던지기 ----
  // power 0~1, side -1~1 (옆으로 기울수록 덜 튕김)
  function toss(power, side) {
    const best = MIN_SKIPS + (MAX_SKIPS - MIN_SKIPS) * power ** 1.25;
    skips = Math.round(best * (1 - 0.35 * Math.abs(side)) + (Math.random() - 0.5) * 2 * LUCK * (0.4 + power * 0.6));
    skips = Math.max(MIN_SKIPS, Math.min(MAX_SKIPS + 1, skips));
    hops = [];
    let time = 0.42 + power * 0.16, speed = 6.5 + power * 7;
    let x = stone.x, z = stone.z;
    for (let i = 0; i <= skips; i++) {
      const long = speed * time;
      const next = { x: x + long * side * 0.42, z: z + long };
      hops.push({ x, z, tx: next.x, tz: next.z, time, high: i ? 1.35 * time * time : 0.10, base: i ? 0 : stone.y });
      ({ x, z } = next);
      time = Math.max(time * (i ? 0.88 : 1.05), 0.13);
      speed *= 0.90;
    }
    hop = 0;
    hopAt = now;
    turn = 14 + power * 12;
    count.textContent = '';
    setStep('fly');
  }

  function land(h) {
    const last = hop === hops.length - 1;
    const strong = Math.max(0.35, 1 - hop * 0.06);
    drop(h.tx, h.tz, last ? 1.3 : strong);
    for (let i = 0; i < (last ? 16 : 9); i++) {
      splashes.push({ x: h.tx, y: 0.02, z: h.tz, vx: (Math.random() - 0.5) * 1.5, vy: 0.9 + Math.random() * 1.5 * strong, vz: Math.random() * 1.8, size: 0.012 + Math.random() * 0.02 });
    }
    if (last) { finish(h); return; }
    count.textContent = hop + 1;
    count.classList.remove('is-hit');
    void count.offsetWidth;
    count.classList.add('is-hit');
    hop += 1;
    hopAt = now;
  }

  function finish(h) {
    from = { ...cam, at: now, tx: h.tx, tz: h.tz };
    drop(h.tx, h.tz, 1.5, 0.5);
    drop(h.tx, h.tz, 1.5, 1.1);
    drop(h.tx, h.tz, 1.3, 1.8);
    $('.skip__number').textContent = skips;
    $('.skip__message').textContent = `번 튕겨 ${skips >= 9 ? '멀리멀리 번져나갔어요.' : skips >= 5 ? '넓게 번져나갔어요.' : '잔잔하게 번져나갔어요.'}`;
    setStep('result');
    clearTimeout(enterTimer);
    enterTimer = setTimeout(leave, RESULT_STAY * 1000);
  }

  function again() {
    clearTimeout(enterTimer);
    Object.assign(cam, HOME);
    Object.assign(stone, { x: 0, y: 0.16, z: START_Z, spin: 4.9, alpha: 0 });
    drops.fill(-99);
    splashes = [];
    from = null;
    idle = 0;
    setStep('ready');
  }

  function leave() {
    if (step === 'end') return;
    step = 'end';
    history.scrollRestoration = 'auto';
    try { sessionStorage.setItem('intro-seen', '1'); } catch { /* 저장이 막힌 브라우저 */ }
    clearTimeout(enterTimer);
    behind.forEach((n) => { n.inert = false; });
    root.classList.remove('skip-on');
    void document.body.offsetWidth;
    root.classList.remove('skip-wait');
    dispatchEvent(new CustomEvent('ripple')); // 첫 화면 배경에서도 파문이 이어서 번짐
    el.classList.add('is-leaving');
    setTimeout(() => {
      cancelAnimationFrame(request);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      el.remove();
    }, 1200);
  }

  // ---- 손 ----
  // 뒤로 당기면 새총처럼 반대쪽으로, 앞으로 밀면 민 속도만큼 날아감
  function aim() {
    if (!pull) return null;
    const dx = pull.x - pull.sx, dy = pull.y - pull.sy, reach = Math.min(H * 0.24, 220);
    const long = Math.hypot(dx, dy);
    if (long < 10) return { power: 0, side: 0, long };
    if (dy >= -4) return { power: Math.min(long / reach, 1), side: Math.max(-1, Math.min(1, -dx / Math.max(dy, 24))), long };
    const old = pull.path[0], dt = Math.max(pull.at - old.at, 0.016);
    const speed = Math.hypot(pull.x - old.x, pull.y - old.y) / dt;
    return { power: Math.min(speed / (H * 2.2), 1), side: Math.max(-1, Math.min(1, dx / Math.max(-dy, 24))), long, push: true };
  }
  el.addEventListener('pointerdown', (e) => {
    if (step !== 'ready' || e.button || e.target.closest('.skip__close')) return;
    pull = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, at: now, path: [{ x: e.clientX, y: e.clientY, at: performance.now() / 1000 }] };
    pull.at = pull.path[0].at;
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-aiming');
  });
  el.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const at = performance.now() / 1000;
    Object.assign(pull, { x: e.clientX, y: e.clientY, at });
    pull.path.push({ x: e.clientX, y: e.clientY, at });
    while (pull.path.length > 2 && at - pull.path[0].at > 0.1) pull.path.shift();
  });
  el.addEventListener('pointerup', (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const shot = aim();
    pull = null;
    el.classList.remove('is-aiming');
    // 끌지 않고 누르기만 해도 가볍게 던져짐
    toss(shot.long < 10 ? 0.3 : Math.max(shot.power, 0.08), shot.side);
  });
  el.addEventListener('pointercancel', () => { pull = null; el.classList.remove('is-aiming'); });
  // 키보드(Enter·Space)와 화면 읽기 프로그램. 마우스 클릭은 위에서 처리하므로 detail이 0인 것만 받음
  $('.skip__throw').addEventListener('click', (e) => { if (!e.detail && step === 'ready') toss(0.35 + Math.random() * 0.6, 0); });
  $('.skip__close').addEventListener('click', leave);
  $('[data-enter]').addEventListener('click', leave);
  $('[data-again]').addEventListener('click', again);
  // 단추를 고르는 중에는 저절로 넘어가지 않음
  $('.skip__buttons').addEventListener('pointerenter', () => clearTimeout(enterTimer));
  $('.skip__buttons').addEventListener('pointerleave', () => { if (step === 'result') { clearTimeout(enterTimer); enterTimer = setTimeout(leave, 2500); } });
  $('.skip__buttons').addEventListener('focusin', () => clearTimeout(enterTimer));
  addEventListener('keydown', (e) => { idle = 0; if (e.key === 'Escape' && step !== 'end') leave(); });

  // ---- 그리기 ----
  function resize() {
    [W, H] = [el.clientWidth, el.clientHeight];
    ratio = Math.min(devicePixelRatio || 1, 2);
    const k = Math.min(ratio, 1.25);
    water.width = Math.round(W * k);
    water.height = Math.round(H * k);
    layer.width = Math.round(W * ratio);
    layer.height = Math.round(H * ratio);
  }
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

  function move(dt) {
    const shot = aim();
    if (step === 'ready') {
      stone.alpha = Math.min(1, stone.alpha + dt * 2);
      const back = shot && !shot.push ? shot.power : 0;
      const k = 1 - Math.exp(-dt * 14);
      stone.x += ((shot ? -shot.side * back * 0.32 : 0) - stone.x) * k;
      stone.z += (START_Z - back * 0.75 - stone.z) * k;
      stone.y = 0.16 + Math.sin(now * 1.6) * 0.018 + back * 0.05;
      stone.spin += dt * 0.15;
      idle = pull ? 0 : idle + dt;
      if (idle > AUTO_THROW) toss(0.6 + Math.random() * 0.25, 0);
    } else if (step === 'fly') {
      const h = hops[hop], t = Math.min((now - hopAt) / h.time, 1);
      stone.x = h.x + (h.tx - h.x) * t;
      stone.z = h.z + (h.tz - h.z) * t;
      stone.y = h.base * (1 - t) + 4 * h.high * t * (1 - t);
      stone.spin += dt * turn;
      turn *= Math.exp(-dt * 0.12);
      const k = 1 - Math.exp(-dt * 3.4);
      cam.z += (Math.max(0, stone.z - 5.6) - cam.z) * k;
      cam.x += (stone.x - cam.x) * k;
      if (t >= 1) land(h);
    } else if (from) {
      // 돌은 가라앉고, 카메라는 파문을 위에서 내려다보는 자리로
      const t = ease(Math.min((now - from.at) / 2.4, 1));
      cam.x = from.x + (from.tx - from.x) * t;
      cam.y = from.y + (5.2 - from.y) * t;
      cam.z = from.z + (from.tz - from.z) * t;
      cam.pitch = from.pitch + (Math.PI / 2 - from.pitch) * t;
      stone.y -= dt * 0.35;
      stone.alpha = Math.max(0, stone.alpha - dt * 2.6);
      stone.spin += dt * 3;
    }
    if (now > nextDrop && step !== 'fly') { // 가끔 저절로 떨어지는 물방울
      drop(cam.x + (Math.random() - 0.5) * 6, (step === 'ready' ? cam.z + 4.5 + Math.random() * 5 : cam.z + (Math.random() - 0.5) * 3), 0.45);
      nextDrop = now + 1.6 + Math.random() * 1.6;
    }
    splashes = splashes.filter((d) => {
      d.vy -= 6.5 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      return d.y > 0;
    });
  }

  function drawStone() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const shot = aim();
    if (step === 'ready' && shot && shot.power > 0.04 && !shot.push) { // 날아갈 길을 점으로 미리 보여줌
      ctx.fillStyle = '#1b2524';
      const n = Math.round(4 + shot.power * 14);
      for (let i = 1; i <= n; i++) {
        const z = START_Z + 0.5 + i * 0.42;
        const at = project(shot.side * (z - START_Z) * 0.42, 0.10 + Math.abs(Math.sin(i * 0.62)) * 0.12, z);
        ctx.globalAlpha = 0.5 * (1 - i / (n + 1));
        ctx.beginPath();
        ctx.arc(at.x, at.y, Math.max(1, 0.016 * at.k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (sprite.complete && sprite.naturalWidth && stone.alpha > 0) {
      const at = project(stone.x, stone.y + 0.08, stone.z), size = STONE_SIZE * at.k;
      const frame = ((Math.floor((stone.spin / (Math.PI * 2)) * 24) % 24) + 24) % 24;
      const cell = sprite.naturalWidth / 6;
      const box = [(frame % 6) * cell, Math.floor(frame / 6) * cell, cell, cell];
      ctx.save();
      ctx.translate(at.x, at.y);
      if (stone.y < 0.5 && step !== 'result') { // 물에 비친 모습
        const low = project(stone.x, -stone.y - 0.12, stone.z);
        ctx.save();
        ctx.translate(low.x - at.x, low.y - at.y);
        ctx.scale(1, -0.8);
        ctx.globalAlpha = 0.13 * stone.alpha;
        ctx.drawImage(sprite, ...box, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.rotate(step === 'fly' ? -0.10 : -0.04);
      ctx.globalAlpha = stone.alpha;
      ctx.drawImage(sprite, ...box, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    for (const d of splashes) {
      const at = project(d.x, d.y, d.z);
      const r = Math.max(0.8, d.size * at.k);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#9fadac';
      ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(at.x - r * 0.25, at.y - r * 0.25, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawWater() {
    if (!gl) return;
    gl.viewport(0, 0, water.width, water.height);
    gl.uniform2f(uniform.uSize, water.width, water.height);
    gl.uniform1f(uniform.uTime, now - start);
    gl.uniform1f(uniform.uPitch, cam.pitch);
    gl.uniform1f(uniform.uFocal, FOCAL);
    gl.uniform3f(uniform.uCam, cam.x, cam.y, cam.z);
    gl.uniform3f(uniform.uStone, stone.x, stone.z, stone.alpha > 0.5 ? Math.max(stone.y, 0) : -1);
    const sent = drops.slice();
    for (let i = 2; i < 80; i += 4) sent[i] = drops[i] === -99 ? -99 : drops[i] - start;
    gl.uniform4fv(uniform.uDrops, sent);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const start = now;
  function tick(ms) {
    now = ms / 1000;
    const dt = Math.min(now - before, 0.05);
    before = now;
    move(dt);
    drawWater();
    drawStone();
    request = requestAnimationFrame(tick);
  }
  addEventListener('resize', resize);
  resize();
  request = requestAnimationFrame(tick);
})();
