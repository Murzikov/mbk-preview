(() => {
  const section = document.querySelector('#nashi-raboty');
  if (!section || typeof HTMLDialogElement === 'undefined') return;
  const links = [...section.querySelectorAll('a[href]')].filter(a => a.querySelector('img') && /\.(?:jpe?g|webp|png)$/i.test(a.pathname));
  if (!links.length) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'work-view';
  dialog.setAttribute('aria-label','Фотографии с объектов');
  dialog.innerHTML = '<div class="work-view-inner"><header><span role="status"></span><button type="button" data-close>Закрыть</button></header><img alt=""><p></p><footer><button type="button" data-prev>Предыдущая</button><button type="button" data-next>Следующая</button></footer></div>';
  document.body.append(dialog);
  let index = 0, opener;
  const image = dialog.querySelector('img');
  function show(i) {
    index = (i + links.length) % links.length;
    const link = links[index];
    image.src = link.href;
    image.alt = link.querySelector('img').alt;
    dialog.querySelector('p').textContent = image.alt;
    dialog.querySelector('[role=status]').textContent = (index + 1) + ' из ' + links.length;
  }
  links.forEach((a,i) => a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();opener = a;show(i);dialog.showModal();dialog.querySelector('[data-close]').focus();
  }));
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.querySelector('[data-prev]').onclick = () => show(index - 1);
  dialog.querySelector('[data-next]').onclick = () => show(index + 1);
  dialog.addEventListener('keydown',e => {
    if (!['ArrowRight','ArrowLeft'].includes(e.key)) return;
    e.preventDefault();show(index + (e.key === 'ArrowRight' ? 1 : -1));
  });
  dialog.addEventListener('click',e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close',() => opener?.focus({preventScroll:true}));
})();
