const atlasButton = document.querySelector('#load-atlas');
const atlasStatus = document.querySelector('#map-load-state');
const panel = document.querySelector('#survey-result');
const placeInput = document.querySelector('#place');
const townForm = document.querySelector('#field-town');
const depthForm = document.querySelector('#field-depth');
let atlasReady, lastSearch = '', searchNumber = 0;

async function prepareAtlas() {
  if (atlasReady) return atlasReady;
  atlasButton.disabled = true;
  atlasStatus.textContent = 'Загружаем карту…';
  atlasReady = fetch('assets/voda/wells.json')
    .then(response => {
      if (!response.ok) throw new Error('Не удалось загрузить карту');
      return response.json();
    }).then(records => {
      startWellAtlas(records);
      atlasStatus.textContent = '';
      atlasButton.disabled = false;
      return true;
    }).catch(() => {
      atlasReady = null;
      atlasButton.disabled = false;
      atlasButton.textContent = 'Попробовать снова';
      atlasStatus.textContent = 'Интерактивная карта не загрузилась. Ниже можно выбрать район на обзорной схеме.';
      return false;
    });
  return atlasReady;
}

async function showPlace(query) {
  lastSearch = query;
  const n = ++searchNumber;
  panel.hidden = false;
  if (!await prepareAtlas() || n !== searchNumber) return;
  placeInput.value = query;
  if (query) document.querySelector('#place-search').requestSubmit();
  const matches = document.querySelector('#matches');
  if (!query || !matches.hidden) {
    placeInput.scrollIntoView({block:'center'});
    if (!matches.querySelector('button:focus')) placeInput.focus({preventScroll:true});
    return;
  }
  const reading = panel.querySelector('.well-reading');
  const focus = reading.hidden ? document.querySelector('#well-result') : reading;
  focus.tabIndex = -1;
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:'start'});
}

atlasButton.addEventListener('click', () => showPlace(atlasReady ? '' : lastSearch));
townForm.addEventListener('submit', e => {
  e.preventDefault();
  const input = townForm.elements.place;
  const place = input.value.trim();
  if (!place) { input.value = ''; input.reportValidity(); return; }
  showPlace(place);
});
depthForm.addEventListener('submit', e => {
  e.preventDefault();
  const dest = new URL(depthForm.action, location.href);
  dest.searchParams.set('depth', depthForm.elements.depth.value);
  location.assign(dest);
});
document.addEventListener('mbk:well-reading', ({detail}) => {
  const reading = panel.querySelector('.well-reading');
  const depths = (detail.depths || []).filter(value => Number.isFinite(value) && value > 0);
  reading.hidden = depths.length === 0;
  if (!depths.length) return;
  const low = Math.min(...depths), high = Math.max(...depths);
  const end = Math.max(25, Math.ceil(high / 25) * 25);
  reading.querySelector('#reading-label').textContent = detail.place ? 'По ближайшей скважине · ' + detail.place : 'Глубина в этой точке';
  const next = reading.querySelector('[data-reading-next]');
  next.setAttribute('href',detail.href);
  next.textContent = detail.action;
  const format = n => n.toLocaleString('ru-RU',{maximumFractionDigits:1});
  reading.querySelector('output').textContent = (low === high ? format(high) : format(low)+'–'+format(high)) + ' м';
  reading.querySelector('.scale-end').textContent = end + ' м';
  reading.style.setProperty('--marker', Math.min(100,100*high/end)+'%');
});
