/* ============================================================================
   dashboard-kit · dk-slider.js
   Числовой диапазон: синхронизирует подпись значения с нативным range.

   Клавиатура, min/max/step и роль slider остаются у браузера. Скрипт только
   обновляет видимое число и aria-valuenow, чтобы значение было видно без
   открытия подсказки.
   ============================================================================ */

(function () {
  'use strict';

  function format(el, n) {
    if (el.dataset.format === 'percent') return n + '%';
    var step = parseFloat(el.step);
    if (Number.isFinite(step) && step > 0 && step < 1) return n.toFixed(1);
    return String(n);
  }

  function sync(host) {
    var input = host.querySelector('.dk-slider__input');
    var out = host.querySelector('.dk-slider__value');
    if (!input || !out) return;
    var n = input.valueAsNumber;
    if (!Number.isFinite(n)) n = parseFloat(input.value);
    if (!Number.isFinite(n)) n = 0;
    var text = format(input, n);
    out.textContent = text;
    input.setAttribute('aria-valuenow', String(n));
    if (out.id) input.setAttribute('aria-describedby', out.id);
  }

  function wire(host) {
    var input = host.querySelector('.dk-slider__input');
    if (!input || input.dataset.dkSliderWired) return;
    input.dataset.dkSliderWired = '1';
    sync(host);
    input.addEventListener('input', function () { sync(host); });
    input.addEventListener('change', function () { sync(host); });
  }

  window.dkSlider = function (root) {
    if (typeof root === 'string') root = document.querySelector(root);
    if (!root) return null;
    var hosts = root.classList && root.classList.contains('dk-slider') ? [root]
      : Array.prototype.slice.call(root.querySelectorAll('.dk-slider'));
    hosts.forEach(wire);
    return { refresh: function () { hosts.forEach(sync); } };
  };

  document.addEventListener('DOMContentLoaded', function () {
    window.dkSlider(document);
  });
}());