/* ============================================================================
   dashboard-kit · dk-file.js
   Загрузка файла: клавиатура, перетаскивание, формат и размер, повтор.

   Файл выбирают через настоящий input type=file (кнопка его открывает).
   Drag-and-drop — дополнение. Ошибки говорят, что сделать, а не «ошибка».
   ============================================================================ */

(function () {
  'use strict';

  var ICON_ERR = '<svg class="dk-i dk-i--sm" aria-hidden="true"><use href="#ti-alert-circle"/></svg>';

  function esc(s) {
    if (!window.dkEsc) throw new Error('dashboard-kit: подключите js/dk-util.js первым');
    return window.dkEsc(s);
  }

  function humanBytes(n) {
    if (!Number.isFinite(n) || n < 0) return '';
    if (n < 1024) return n + ' Б';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0).replace('.0', '') + ' КБ';
    return (n / (1024 * 1024)).toFixed(1).replace('.0', '') + ' МБ';
  }

  function parseAccept(raw) {
    if (!raw) return null;
    return raw.split(',').map(function (p) { return p.trim().toLowerCase(); }).filter(Boolean);
  }

  function extOf(name) {
    var i = name.lastIndexOf('.');
    return i >= 0 ? name.slice(i).toLowerCase() : '';
  }

  function typeOk(file, acceptList) {
    if (!acceptList || !acceptList.length) return true;
    var ext = extOf(file.name);
    var mime = (file.type || '').toLowerCase();
    return acceptList.some(function (a) {
      if (a.startsWith('.')) return ext === a;
      if (a.endsWith('/*')) return mime.startsWith(a.slice(0, -1));
      return mime === a;
    });
  }

  function pickParts(host) {
    return {
      input: host.querySelector('.dk-dropzone__input'),
      idle: host.querySelector('.dk-dropzone__idle'),
      picked: host.querySelector('.dk-dropzone__picked'),
      name: host.querySelector('.dk-dropzone__name'),
      meta: host.querySelector('.dk-dropzone__meta'),
      err: host.querySelector('.dk-dropzone__error'),
      retry: host.querySelector('.dk-dropzone__retry'),
      browse: host.querySelector('.dk-dropzone__browse'),
      clear: host.querySelector('.dk-dropzone__clear'),
    };
  }

  function setError(host, parts, text) {
    host.setAttribute('data-invalid', text ? 'true' : 'false');
    if (parts.err) {
      if (text) {
        parts.err.hidden = false;
        parts.err.innerHTML = ICON_ERR + '<span>' + esc(text) + '</span>';
      } else {
        parts.err.hidden = true;
        parts.err.textContent = '';
      }
    }
    if (parts.retry) parts.retry.hidden = !text;
  }

  function showIdle(parts) {
    if (parts.idle) parts.idle.hidden = false;
    if (parts.picked) parts.picked.hidden = true;
  }

  function showPicked(parts, file) {
    if (parts.idle) parts.idle.hidden = true;
    if (parts.picked) parts.picked.hidden = false;
    if (parts.name) parts.name.textContent = file.name;
    if (parts.meta) parts.meta.textContent = humanBytes(file.size) + (file.type ? ' · ' + file.type : '');
  }

  function validate(host, file) {
    var acceptList = parseAccept(host.getAttribute('accept') || host.dataset.accept);
    var max = parseInt(host.dataset.maxBytes || host.getAttribute('data-max-bytes') || '', 10);
    if (!typeOk(file, acceptList)) {
      return 'Нужен файл ' + (host.dataset.acceptHint || 'подходящего формата') + ' — выбран ' + extOf(file.name);
    }
    if (Number.isFinite(max) && max > 0 && file.size > max) {
      return 'Файл больше ' + humanBytes(max) + ' — сожмите или разделите выгрузку';
    }
    return null;
  }

  window.dkFile = function (host, opts) {
    window.dkDestroy(host);
    opts = opts || {};
    if (typeof host === 'string') host = document.querySelector(host);
    if (!host || !host.classList.contains('dk-dropzone')) {
      throw new Error('dkFile: нужен элемент .dk-dropzone');
    }

    var stopped = false;
    var parts = pickParts(host);
    var onPick = opts.onPick || function () {};
    var onClear = opts.onClear || function () {};
    var onError = opts.onError || function () {};

    function apply(file) {
      if (!file) return;
      var err = validate(host, file);
      if (err) {
        setError(host, parts, err);
        showIdle(parts);
        if (parts.input) parts.input.value = '';
        onError(err, null);
        return;
      }
      setError(host, parts, null);
      showPicked(parts, file);
      onPick(file);
    }

    function clear() {
      if (parts.input) parts.input.value = '';
      setError(host, parts, null);
      showIdle(parts);
      onClear();
    }

    function onBrowse() {
      if (parts.input && !parts.input.disabled) parts.input.click();
    }

    if (parts.browse) {
      parts.browse.addEventListener('click', onBrowse);
    }
    if (parts.clear) {
      parts.clear.addEventListener('click', clear);
    }
    if (parts.retry) {
      parts.retry.addEventListener('click', onBrowse);
    }
    if (parts.input) {
      parts.input.addEventListener('change', function () {
        var file = parts.input.files && parts.input.files[0];
        if (file) apply(file);
      });
    }

    function dragOver(e) {
      e.preventDefault();
      if (stopped || host.hasAttribute('data-disabled')) return;
      host.classList.add('dk-dropzone--drag');
    }
    function dragLeave() {
      host.classList.remove('dk-dropzone--drag');
    }
    function drop(e) {
      e.preventDefault();
      dragLeave();
      if (stopped || host.hasAttribute('data-disabled')) return;
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) apply(file);
    }

    host.addEventListener('dragover', dragOver);
    host.addEventListener('dragleave', dragLeave);
    host.addEventListener('drop', drop);

    window.dkOwn(host, function () {
      stopped = true;
      host.classList.remove('dk-dropzone--drag');
    });

    return { clear: clear, pick: onBrowse };
  };
}());