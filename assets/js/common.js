/* Общий скрипт: бургер, появление секций, валидация форм. Без внешних зависимостей. */
(function () {
  'use strict';

  // Бургер
  var header = document.querySelector('.header');
  var burger = document.querySelector('.burger');
  if (header && burger) {
    burger.addEventListener('click', function () {
      var open = header.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (header.classList.contains('is-open') && !header.contains(e.target)) {
        header.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.querySelectorAll('form[data-lead]').forEach(function (form) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = false;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const phone = form.elements.phone;
      if (phone) {
        phone.setCustomValidity(phone.value.replace(/\D/g, '').length >= 10 ? '' : 'Введите номер с кодом города или оператора');
      }
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const fields = [['name', 'Имя'], ['phone', 'Телефон'], ['message', 'Сообщение'], ['calculation', 'Расчёт']];
      const lines = fields.filter(([name]) => data.get(name)).map(([name, label]) => label + ': ' + data.get(name));
      const subject = document.querySelector('h1').textContent.trim();
      const params = new URLSearchParams({subject: subject, body: lines.join('\n')});
      const link = form.querySelector('[data-mail-draft]');
      link.href = 'mailto:info@mosbur.com?' + params.toString().replace(/\+/g, '%20');
      link.hidden = false;
      link.focus();
    });
    form.addEventListener('input', function () {
      if (form.elements.phone) form.elements.phone.setCustomValidity('');
      form.querySelector('[data-mail-draft]').hidden = true;
    });
  });
})();
