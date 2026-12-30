(() => {
  const dialog = document.querySelector('.lightbox');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  const image = dialog.querySelector('.lightbox__image');

  document.querySelectorAll('.tile').forEach((tile) => {
    tile.addEventListener('click', (e) => {
      e.preventDefault();
      image.src = tile.href;
      image.alt = tile.dataset.title;
      dialog.showModal();
    });
  });

  dialog.querySelector('.lightbox__close').addEventListener('click', () => dialog.close());

  // 배경 클릭으로도 닫기 (ESC는 dialog 기본 동작)
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
})();
