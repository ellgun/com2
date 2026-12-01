// 균쌤 강의 노트: 시간 링크(▶ 0:53)를 누르면 페이지 위 영상이 그 시간부터 재생된다.
(function () {
  const yt = document.getElementById('yt');
  if (!yt) return;
  const src = yt.src.split('?')[0];
  document.addEventListener('click', e => {
    const a = e.target.closest('a.ts[data-t]');
    if (!a) return;
    e.preventDefault();
    yt.src = `${src}?rel=0&autoplay=1&start=${a.dataset.t}`;
    document.getElementById('video').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
})();
