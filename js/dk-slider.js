/* Синхронизация подписи значения для input type=range в .dk-slider */
(function () {
  'use strict';

  function formatValue(input, output) {
    var val = input.value;
    var unit = output.dataset.unit || input.dataset.unit || '';
    var prefix = output.dataset.prefix || input.dataset.prefix || '';
    var text = prefix + (window.dkFmt && window.dkFmt.num ? window.dkFmt.num(val) : val) + unit;
    output.textContent = text;
    output.value = text;
  }

  function bind(root) {
    var input = root.querySelector('input[type="range"]');
    var output = root.querySelector('.dk-slider__value');
    if (!input || !output) return;
    var render = function () { formatValue(input, output); };
    input.addEventListener('input', render);
    input.addEventListener('change', render);
    render();
  }

  function init(scope) {
    (scope || document).querySelectorAll('.dk-slider').forEach(bind);
  }

  window.dkSlider = { init: init, bind: bind };
  document.addEventListener('DOMContentLoaded', function () { init(document); });
})();