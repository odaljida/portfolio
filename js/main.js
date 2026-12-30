(() => {
  const root = document.querySelector('[data-ring]');
  if (!root) return;

  // 직접 조정하는 값
  const REPEAT = 3;        // 작업물 15개를 몇 번 반복할지
  const SPEED = 5;         // 초당 회전 각도
  const TILT_X = -9;       // 위에서 살짝 내려다보는 각도 (0이면 뒤쪽 카드가 가려짐)
  const TILT_Z = 0;        // 좌우 기울기
  const SPIN_POWER = 450;  // 빈 곳 클릭 시 처음 도는 속도 (초당 각도)
  const SPIN_FRICTION = 0.95; // 마찰 (작을수록 오래 돌며 천천히 느려짐)
  const SPIN_BLUR = 3;     // 가장 빠를 때 옆으로 번지는 잔상(px), 0이면 없음
  const RADIUS = 1.75;     // 링 반지름 (카드 폭의 배수)
  const PERSPECTIVE = 5.6; // 원근 거리 (카드 폭의 배수, 작을수록 강함)
  const POP = 1.75;        // 호버한 카드의 화면상 확대 배율 (1.7보다 작으면 앞줄 카드에 가려짐)

  const list = root.querySelector('.ring__list');
  const originals = [...list.children];
  for (let n = 1; n < REPEAT; n += 1) {
    originals.forEach((item) => {
      const copy = item.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.querySelector('img').alt = '';
      list.append(copy);
    });
  }

  const cards = [...list.children].map((el) => ({ el, pop: 0 }));
  const step = 360 / cards.length;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rad = (deg) => (deg * Math.PI) / 180;
  const mix = (a, b, t) => a + (b - a) * t;
  const [sx, cx, sz, cz] = [
    Math.sin(rad(TILT_X)), Math.cos(rad(TILT_X)),
    Math.sin(rad(TILT_Z)), Math.cos(rad(TILT_Z)),
  ];

  let angle = 0;
  let speed = SPEED;
  let boost = 0; // 클릭으로 더해진 회전 속도
  let active = null;
  let pointer = null;
  let lastTime = null;
  let w = 0;
  let h = 0;
  let rect = null;

  function measure() {
    w = cards[0].el.offsetWidth;
    h = cards[0].el.offsetHeight;
    root.style.perspective = `${w * PERSPECTIVE}px`;
  }

  // 카드가 링 위에 있을 때의 3D 위치
  function ringPosition(a) {
    const r = w * RADIUS;
    const x = r * Math.sin(rad(a));
    const z = r * Math.cos(rad(a));
    const y = -z * sx;
    return { x: x * cz - y * sz, y: x * sz + y * cz, z: z * cx };
  }

  // 튀어나온 카드는 원래 보이던 자리에서 정면을 본다 (화면 밖으로는 나가지 않게)
  function popPosition(pos) {
    const p = w * PERSPECTIVE;
    const k = p / (p - pos.z);
    const limit = Math.max(0, root.clientWidth / 2 - (w * POP) / 2 - 12);
    const screenX = Math.max(-limit, Math.min(limit, pos.x * k));
    return { screenX, screenY: pos.y * k, x: screenX / POP, y: (pos.y * k) / POP, z: p - p / POP };
  }

  // 가로 방향으로만 번지는 잔상 필터
  root.insertAdjacentHTML('beforeend',
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="ring-blur" x="-5%" y="-20%" width="110%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0"/></filter></svg>');
  const blurNode = root.querySelector('feGaussianBlur');

  function renderBlur() {
    const amount = Math.min(1.2, Math.max(0, speed - 60) / SPIN_POWER) * SPIN_BLUR;
    const on = amount > 0.3;
    if (on) blurNode.setAttribute('stdDeviation', `${amount.toFixed(1)} 0`);
    root.style.filter = on ? 'url(#ring-blur)' : '';
  }

  function render() {
    cards.forEach((card, i) => {
      const a = angle + i * step;
      const from = ringPosition(a);
      const to = popPosition(from);
      const t = card.pop;
      const yaw = a + 90;
      const facing = Math.round(yaw / 360) * 360;
      const x = mix(from.x, to.x, t);
      const y = mix(from.y, to.y, t);
      const z = mix(from.z, to.z, 1 - (1 - t) ** 3); // 먼저 앞으로 나온 뒤 돌아서, 옆 카드와 덜 겹침
      card.target = to;
      card.el.style.transform =
        `translate3d(${x}px, ${y}px, ${z}px) rotateZ(${TILT_Z * (1 - t)}deg) ` +
        `rotateX(${TILT_X * (1 - t)}deg) rotateY(${mix(yaw, facing, t)}deg)`;
    });
  }

  // 회전 중인 카드가 커서를 벗어나도 깜빡이지 않도록, 도착할 자리를 기준으로 판정
  function isInsidePopped(card) {
    const dx = pointer.x - (rect.left + rect.width / 2) - card.target.screenX;
    const dy = pointer.y - (rect.top + rect.height / 2) - card.target.screenY;
    return Math.abs(dx) < (w * POP) / 2 && Math.abs(dy) < (h * POP) / 2;
  }

  function updateActive() {
    rect = root.getBoundingClientRect();
    if (active && pointer && isInsidePopped(active)) return;
    const hit = pointer && boost < 30 && document.elementFromPoint(pointer.x, pointer.y)?.closest('.ring__card');
    active = cards.find((card) => card.el === hit) ?? null;
    root.classList.toggle('has-active', Boolean(active));
    cards.forEach((card) => card.el.classList.toggle('is-active', card === active));
  }

  function tick(time) {
    const dt = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    updateActive();
    const still = reduceMotion.matches;
    boost = active || still || boost < 0.5 ? 0 : boost * Math.exp(-dt * SPIN_FRICTION);
    speed = still ? 0 : mix(speed, active ? 0 : SPEED + boost, 1 - Math.exp(-dt * (boost > speed ? 16 : 7)));
    angle = (angle + speed * dt) % 360;
    cards.forEach((card) => {
      const goal = card === active ? 1 : 0;
      card.pop = still ? goal : mix(card.pop, goal, 1 - Math.exp(-dt * 8));
      if (Math.abs(card.pop - goal) < 0.001) card.pop = goal;
    });
    render();
    renderBlur();
    requestAnimationFrame(tick);
  }

  const track = (e) => { pointer = { x: e.clientX, y: e.clientY }; };
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') track(e); });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; });
  // About 제목보다 위쪽이면 어디를 눌러도 돈다 (메뉴 링크 제외)
  const areaEnd = document.querySelector('#about-title');
  document.addEventListener('click', (e) => {
    if (areaEnd && e.clientY >= areaEnd.getBoundingClientRect().top) return;
    if (active || reduceMotion.matches || e.target.closest('a, button')) return;
    const spinning = boost >= 30;
    // 도는 중에는 카드 위를 눌러도 팽이를 한 번 더 치듯 힘이 더해진다
    if (spinning || !e.target.closest('.ring__card')) boost = Math.min(boost + SPIN_POWER, SPIN_POWER * 1.5);
  });
  window.addEventListener('click', track); // 터치: 탭하면 나오고, 바깥을 탭하면 들어감
  window.addEventListener('resize', measure);

  measure();
  render();
  requestAnimationFrame(tick);
})();

/* UI Gallery: 버튼이나 마우스 드래그로 옆으로 넘기기 (터치는 브라우저 기본 스크롤) */
(() => {
  const list = document.querySelector('[data-slider]');
  if (!list) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const move = (left) => list.scrollTo({ left, behavior: still.matches ? 'auto' : 'smooth' });
  const step = () => list.children[1].offsetLeft - list.children[0].offsetLeft;

  document.querySelectorAll('[data-slide]').forEach((button) => {
    button.addEventListener('click', () => {
      const direction = Number(button.dataset.slide);
      const end = list.scrollWidth - list.clientWidth;
      // 끝에서 한 번 더 누르면 반대쪽 끝으로 이어짐
      if (direction > 0 && list.scrollLeft >= end - 2) return move(0);
      if (direction < 0 && list.scrollLeft <= 2) return move(end);
      move((Math.round(list.scrollLeft / step()) + direction) * step());
    });
  });

  let startX = 0;
  let startLeft = 0;
  let pressed = false;
  let dragged = false;

  list.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    pressed = true;
    startX = e.clientX;
    startLeft = list.scrollLeft;
  });
  addEventListener('pointermove', (e) => {
    if (!pressed) return;
    const distance = e.clientX - startX;
    if (!dragged && Math.abs(distance) < 6) return;
    dragged = true;
    list.classList.add('is-dragging');
    list.scrollLeft = startLeft - distance;
  });
  const release = () => {
    if (!pressed) return;
    pressed = false;
    if (!dragged) return;
    // 가까운 카드로 부드럽게 이동한 뒤 자석 맞춤을 다시 켬
    const moved = list.scrollLeft - startLeft;
    const cards = moved > 0 ? Math.ceil(list.scrollLeft / step() - 0.15) : Math.floor(list.scrollLeft / step() + 0.15);
    move(cards * step());
    setTimeout(() => { if (!pressed) list.classList.remove('is-dragging'); }, 500);
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // 드래그로 넘긴 직후에는 링크가 열리지 않게 함
  list.addEventListener('click', (e) => { if (dragged) e.preventDefault(); }, true);
})();
