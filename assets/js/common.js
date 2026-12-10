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

  // Появление секций. Скрывать что-либо можно только когда мы уверены,
  // что сможем это показать: иначе текст пропадает при сбое скрипта.
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var items = document.querySelectorAll('.reveal');
  if (!reduced && 'IntersectionObserver' in window && items.length) {
    document.documentElement.classList.add('js-reveal');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px' });
    items.forEach(function (el) { io.observe(el); });
    // страховка: если наблюдатель почему-то не сработал, показываем всё
    setTimeout(function () {
      items.forEach(function (el) { el.classList.add('is-in'); });
    }, 3000);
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
