(() => {
  'use strict';
  const form = document.querySelector('#smeta-form');
  const district = document.querySelector('#district');
  const meters = document.querySelector('#meters');
  const status = document.querySelector('#drill-status');
  const mapPanel = document.querySelector('.estimate-map');
  mapPanel.open = location.hash === '#raschet' || matchMedia('(min-width: 761px)').matches;
  const zones = window.MBK_ZONES || [];
  const minimum = 112000;
  const formatter = new Intl.NumberFormat('ru-RU');
  const money = amount => formatter.format(amount) + ' ₽';
  const filters = {
    soft: {label: 'Снятие жёсткости', prices: {'1': 40951, '15': 46638, '2': 53971}},
    iron: {label: 'Снятие железа', prices: {'1': 64139, '15': 71694, '2': 79546}},
    combo: {label: 'Жёсткость и железо', prices: {'1': 48791, '15': 57037, '2': 68425}}
  };
  const capacities = {'1': '1', '15': '1,5', '2': '2'};
  for (const zone of [...zones].sort((a,b) => a.name.localeCompare(b.name, 'ru'))) {
    district.add(new Option(zone.name, zone.name));
  }
  const params = new URLSearchParams(location.search);
  for (const radio of document.querySelectorAll('[name="setup"]')) {
    if (radio.value === params.get('setup')) radio.checked = true;
  }
  if (zones.some(zone => zone.name === params.get('district'))) district.value = params.get('district');
  if (/^[1-9]\d{0,4}$/.test(params.get('depth') || '')) meters.value = params.get('depth');
  const selected = name => document.querySelector('input[name="' + name + '"]:checked');
  const summary = name => document.querySelector('[data-sum="' + name + '"]');
  function recalculate(outside = false) {
    const zone = zones.find(item => item.name === district.value);
    const depth = meters.valueAsNumber;
    const valid = Number.isSafeInteger(depth) && depth > 0 && meters.validity.valid;
    const drilling = zone && valid ? Math.max(minimum, depth * zone.price) : null;
    const pack = selected('setup');
    const attachment = Number(pack.dataset.price);
    const upper = pack.dataset.upper;
    const packName = pack.closest('.pack').querySelector('h3').textContent;
    const filter = filters[selected('wf').value];
    const capacity = selected('wf-perf').value;
    const filterPrice = filter ? filter.prices[capacity] : 0;
    document.querySelectorAll('[data-wf-price]').forEach(el => {
      el.textContent = 'от ' + money(filters[el.dataset.wfPrice].prices[capacity]);
    });
    document.querySelectorAll('[data-pick]').forEach(el => {
      const checked = el.querySelector('input').checked;
      el.classList.toggle('selected-pack', checked);
      el.querySelector('.pick-caption').textContent = checked ? 'Выбрано' : 'Выбрать';
    });
    const drillText = drilling === null ? (outside ? 'Тариф для этой точки уточнит инженер' : 'Укажите глубину и район') :
      formatter.format(depth) + ' м × ' + money(zone.price) + '/м' + (depth * zone.price < minimum ? ', минимальная стоимость заказа' : '');
    status.hidden = drilling === null && !outside;
    status.textContent = drilling === null ? drillText : 'Бурение: ' + drillText + '.';
    summary('drill-what').textContent = drillText;
    summary('drill').textContent = drilling === null ? 'Требует уточнения' : money(drilling);
    summary('setup-what').textContent = packName;
    summary('setup').textContent = pack.closest('.pack').querySelector('.pack-price').textContent.trim();
    summary('wf-what').textContent = filter ? filter.label + ', ' + capacities[capacity] + ' м³/час' : 'Без водоочистки';
    summary('wf').textContent = (filter ? 'от ' : '') + money(filterPrice);
    let total = 'Укажите участок для расчёта';
    if (drilling !== null) {
      const lower = drilling + attachment + filterPrice;
      total = money(lower);
      if (filter || upper === 'open') total = 'от ' + total;
      else if (upper) total = formatter.format(lower) + '–' + money(drilling + Number(upper));
    }
    summary('total').textContent = total;
    for (const note of document.querySelectorAll('.pack-subtotal')) {
      note.hidden = drilling === null || !note.closest('.pack').querySelector('input').checked;
      if (!note.hidden) note.querySelector('span').textContent = 'Вся смета: ' + total;
    }
    document.querySelector('[data-live-total]').textContent = drilling !== null ? total :
      (zone && !valid ? 'Введите глубину' : valid && !zone ? 'Выберите район' : 'Укажите район и глубину');
    form.elements.calculation.value = [
      'Бурение: ' + drillText + (zone ? ' (' + zone.name + ')' : ''),
      'Стоимость бурения: ' + summary('drill').textContent,
      'Обустройство: ' + packName + ', ' + summary('setup').textContent,
      'Водоочистка: ' + summary('wf-what').textContent + ', ' + summary('wf').textContent,
      'Предварительная сумма: ' + total
    ].join('\n');
    const draft = form.querySelector('[data-mail-draft]');
    if (draft) draft.hidden = true;
  }
  district.addEventListener('change', () => recalculate());
  meters.addEventListener('input', () => recalculate());
  document.querySelectorAll('input[type="radio"]').forEach(input => input.addEventListener('change', () => recalculate()));
  document.querySelectorAll('[data-pick]').forEach(pack => pack.addEventListener('click', event => {
    if (!event.target.closest('label, input, a, button')) pack.querySelector('input').click();
  }));
  window.addEventListener('mbk:picked', ({detail}) => {
    meters.value = detail.depth || '';
    district.value = detail.zone || '';
    recalculate(!detail.zone);
  });
  document.querySelector('[data-open-form]').addEventListener('click', () => {
    form.hidden = false;
    form.querySelector('[name="name"]').focus();
  });
  recalculate();
})();
