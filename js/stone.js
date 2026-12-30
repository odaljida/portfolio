/* About의 돌에서 물결이 번짐: 이따금 저절로, 강점에 마우스를 올리면 바로 */
(() => {
  const EVERY = 4200; // 저절로 번지는 간격(ms)
  const WATER = 0.82; // 그림에서 돌이 물에 닿는 높이 (0~1)

  const stone = document.querySelector('.about__stone');
  if (!stone || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const spread = (waits) => {
    const box = stone.getBoundingClientRect();
    const y = box.top + box.height * WATER;
    if (y < 0 || y > innerHeight) return;
    dispatchEvent(new CustomEvent('ripple', { detail: { x: box.left + box.width / 2, y, waits } }));
  };
  document.querySelectorAll('.strength').forEach((el) => el.addEventListener('pointerenter', () => spread([0, 0.5])));
  setInterval(() => { if (!document.hidden) spread([0]); }, EVERY);
})();
