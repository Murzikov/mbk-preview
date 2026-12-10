const atlasButton = document.querySelector('#load-atlas');
const atlasStatus = document.querySelector('#map-load-state');
atlasButton.hidden = false;

atlasButton.addEventListener('click', async () => {
  atlasButton.disabled = true;
  atlasStatus.textContent = 'Загружаем карту…';
  try {
    const response = await fetch('assets/voda/wells.json');
    if (!response.ok) throw new Error('Не удалось загрузить данные карты');
    startWellAtlas(await response.json());
    atlasButton.hidden = true;
    atlasStatus.textContent = '';
    document.querySelector('#place').focus({preventScroll: true});
  } catch {
    atlasButton.disabled = false;
    atlasStatus.textContent = 'Карта не загрузилась. Попробуйте ещё раз или выберите район на схеме ниже.';
  }
});
