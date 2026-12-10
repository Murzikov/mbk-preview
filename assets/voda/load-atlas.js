const atlasButton = document.querySelector('#load-atlas');
const atlasStatus = document.querySelector('#map-load-state');
const depthSection = document.querySelector('#depth');
const modeSwitch = document.querySelector('.field-switch');
const townForm = document.querySelector('#field-town');
const depthForm = document.querySelector('#field-depth');
const placeInput = document.querySelector('#place');
let atlasReady;
let lastSearch = '';
let searchSequence = 0;
atlasButton.hidden = false;

function loadAtlas() {
  if (atlasReady) return atlasReady;
  atlasButton.disabled = true;
  atlasStatus.textContent = 'Загружаем карту…';
  atlasReady = fetch('assets/voda/wells.json')
    .then(response => {
      if (!response.ok) throw new Error('Карта недоступна');
      return response.json();
    })
    .then(records => {
      startWellAtlas(records);
      atlasButton.hidden = true;
      atlasStatus.textContent = '';
      return true;
    })
    .catch(() => {
      atlasReady = null;
      atlasButton.disabled = false;
      atlasButton.textContent = 'Попробовать снова';
      atlasStatus.textContent = 'Карта не загрузилась. Можно повторить или посмотреть глубины по районам ниже.';
      return false;
    });
  return atlasReady;
}

async function showPlace(query) {
  lastSearch = query;
  const sequence = ++searchSequence;
  depthSection.scrollIntoView({block:'start'});
  if (!await loadAtlas() || sequence !== searchSequence) return;
  placeInput.value = query;
  if (query) document.querySelector('#place-search').requestSubmit();
  if (!query || !document.querySelector('#matches').hidden) {
    if (!document.querySelector('#matches button:focus')) placeInput.focus({preventScroll:true});
  } else {
    const result = document.querySelector('#well-result');
    result.tabIndex = -1;
    result.focus({preventScroll:true});
    result.scrollIntoView({block:'nearest'});
  }
}
atlasButton.addEventListener('click', () => showPlace(lastSearch));
if (modeSwitch && townForm && depthForm) {
  modeSwitch.hidden = false;
  townForm.hidden = false;
  depthForm.addEventListener('submit', event => {
    event.preventDefault();
    const target = new URL(depthForm.action, location.href);
    target.searchParams.set('depth', depthForm.elements.depth.value);
    location.assign(target);
  });
  modeSwitch.addEventListener('click', event => {
    const next = event.target.closest('[data-mode]');
    if (!next) return;
    modeSwitch.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button === next)));
    const known = next.dataset.mode === 'depth';
    depthForm.hidden = !known;
    townForm.hidden = known;
    (known ? depthForm : townForm).querySelector('input').focus({preventScroll:true});
  });
  townForm.addEventListener('submit', event => {
    event.preventDefault();
    const field = townForm.elements.place;
    const query = field.value.trim();
    if (!query) { field.value = ''; field.reportValidity(); return; }
    showPlace(query);
  });
}
