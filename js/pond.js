/* 잔잔한 물 배경: 저절로, 그리고 마우스가 지나간 자리에 파문이 번짐 */
(() => {
  // 직접 조정하는 값
  const MOUSE_GAP = 130;   // 마우스가 이만큼 움직일 때마다 파문 하나(px)
  const DROP_EVERY = 1.8;  // 저절로 물방울이 떨어지는 간격(초), 여기에 최대 1.4초가 더해짐

  const canvas = document.createElement('canvas');
  canvas.className = 'pond';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) { canvas.remove(); return; }

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uSize; uniform float uTime; uniform vec4 uDrops[10]; out vec4 o;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }

  // 파문: 떨어진 자리에서 둥글게 번지며 잦아듦
  float ripple(vec2 p){
    float h = 0.0;
    for (int i = 0; i < 10; i++) {
      float age = uTime - uDrops[i].z; if (age < 0.0 || age > 7.0) continue;
      vec2 away = p - uDrops[i].xy; away.y *= uDrops[i].w; // 돌 둘레는 비스듬히 본 납작한 물결
      float d = length(away) - age * 0.105;
      h += sin(d * 150.0) * exp(-d * d * 420.0) * exp(-age * 0.62) * smoothstep(0.0, 0.25, age);
    }
    return h;
  }
  vec3 pond(vec2 p){
    float e = 0.002, h = ripple(p);
    vec2 g = vec2(ripple(p + vec2(e, 0)) - h, ripple(p + vec2(0, e)) - h) / e;
    vec2 w = p + g * 0.0004;                                               // 물결만큼 물빛이 일그러짐
    float calm = fbm(vec2(w.x * 1.6 + uTime * 0.05, w.y * 5.0 - uTime * 0.07)) - 0.47;
    vec3 c = vec3(0.977, 0.973, 0.961) + calm * vec3(0.050, 0.050, 0.050);
    float lit = dot(g, normalize(vec2(-0.5, 0.85)));
    c += clamp(lit * 0.00075, -0.13, 0.05);
    return c;
  }
  void main(){
    vec3 c = pond((gl_FragCoord.xy - 0.5 * uSize) / uSize.y);
    c += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // 색 띠가 생기지 않게
    o = vec4(c, 1.0);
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
  const [size, time, dropsAt] = ['uSize', 'uTime', 'uDrops'].map((name) => gl.getUniformLocation(program, name));

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  let request = 0;

  // 파문 자리: [가로, 세로, 시작 시각, 납작한 정도] 열 개를 돌려 씀
  const drops = new Float32Array(40).fill(-99);
  let dropIndex = 0, nextDrop = 0, last = null;
  function drop(x, y, t, flat = 1) {
    drops.set([(x - innerWidth / 2) / innerHeight, (innerHeight / 2 - y) / innerHeight, t, flat], dropIndex * 4);
    dropIndex = (dropIndex + 1) % 10;
  }
  addEventListener('pointermove', (e) => {
    if (still.matches || root.classList.contains('skip-on')) return;
    if (last && Math.hypot(e.clientX - last[0], e.clientY - last[1]) < MOUSE_GAP) return;
    last = [e.clientX, e.clientY];
    drop(e.clientX + 15, e.clientY + 14, performance.now() / 1000); // 돌의 한가운데
  }, { passive: true });
  // 물수제비가 끝나면 화면 가운데에서 파문이 이어서 번짐
  addEventListener('ripple', (e) => {
    if (still.matches) return;
    if (e.detail) { // About의 돌에서 번지는 물결
      e.detail.waits.forEach((wait) => drop(e.detail.x, e.detail.y, performance.now() / 1000 + wait, 2.09));
      return;
    }
    [0, 0.55, 1.2].forEach((wait) => drop(innerWidth / 2, innerHeight / 2, performance.now() / 1000 + wait));
  });

  // 스크롤하면 물결도 같이 움직여 돌 곁에 남음
  let scrolled = scrollY;
  addEventListener('scroll', () => {
    for (let i = 1; i < drops.length; i += 4) drops[i] += (scrollY - scrolled) / innerHeight;
    scrolled = scrollY;
  }, { passive: true });

  function draw(now) {
    request = still.matches ? 0 : requestAnimationFrame(draw);
    if (root.classList.contains('skip-on')) return; // 게임 중에는 쉬기
    if (!still.matches && now > nextDrop) {
      drop(innerWidth * (0.08 + 0.84 * Math.random()), innerHeight * (0.1 + 0.8 * Math.random()), now / 1000);
      nextDrop = now + (DROP_EVERY + Math.random() * 1.4) * 1000;
    }
    const [w, h] = [Math.round(innerWidth * 0.75), Math.round(innerHeight * 0.75)]; // 흐린 배경이라 낮은 해상도로 충분함
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(size, w, h);
    gl.uniform1f(time, still.matches ? 8 : now / 1000);
    gl.uniform4fv(dropsAt, drops);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const redraw = () => { cancelAnimationFrame(request); request = requestAnimationFrame(draw); };
  addEventListener('resize', redraw);
  still.addEventListener('change', redraw);
  redraw();
})();
