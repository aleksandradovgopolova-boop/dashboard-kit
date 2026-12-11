/* Зона загрузки файла: drag-and-drop, клавиатура, формат и размер. */
(function () {
  'use strict';

  function parseAccept(raw) {
    if (!raw) return [];
    return raw.split(',').map(function (part) { return part.trim().toLowerCase(); }).filter(Boolean);
  }

  function ext(name) {
    var i = name.lastIndexOf('.');
    return i >= 0 ? name.slice(i).toLowerCase() : '';
  }

  function matchesAccept(file, acceptList) {
    if (!acceptList.length) return true;
    var fileType = (file.type || '').toLowerCase();
    var fileExt = ext(file.name);
    return acceptList.some(function (rule) {
      if (rule.startsWith('.')) return fileExt === rule;
      if (rule.endsWith('/*')) return fileType.startsWith(rule.slice(0, -1));
      return fileType === rule;
    });
  }

  function humanSize(bytes) {
    if (!window.dkFmt || !window.dkFmt.num) return String(bytes) + ' байт';
    if (bytes < 1024) return window.dkFmt.num(bytes) + ' байт';
    if (bytes < 1024 * 1024) return window.dkFmt.num(Math.round(bytes / 102.4) / 10) + ' КБ';
    return window.dkFmt.num(Math.round(bytes / 104857.6) / 10) + ' МБ';
  }

  function setError(zone, text) {
    var ff = zone.closest('.dk-ff');
    zone.toggleAttribute('data-invalid', Boolean(text));
    var err = ff && ff.querySelector('.dk-err');
    if (!err) return;
    err.textContent = text || '';
    err.hidden = !text;
    var input = zone.querySelector('.dk-dropzone__input');
    if (input) input.setAttribute('aria-invalid', text ? 'true' : 'false');
  }

  function clearFile(zone) {
    var input = zone.querySelector('.dk-dropzone__input');
    if (!input) return;
    input.value = '';
    zone.removeAttribute('data-has-file');
    setError(zone, '');
  }

  function showFile(zone, file) {
    var nameEl = zone.querySelector('.dk-dropzone__name');
    var sizeEl = zone.querySelector('.dk-dropzone__size');
    if (nameEl) nameEl.textContent = file.name;
    if (sizeEl) sizeEl.textContent = humanSize(file.size);
    zone.setAttribute('data-has-file', 'true');
  }

  function validate(zone, file) {
    var acceptList = parseAccept(zone.dataset.accept || zone.querySelector('.dk-dropzone__input').getAttribute('accept'));
    var maxBytes = Number(zone.dataset.maxBytes || zone.dataset.maxbytes || 0);
    if (!matchesAccept(file, acceptList)) {
      return 'Поддерживаются только ' + (acceptList.join(', ') || 'указанные форматы');
    }
    if (maxBytes > 0 && file.size > maxBytes) {
      return 'Файл больше ' + humanSize(maxBytes) + ' — выберите меньший или сожмите выгрузку';
    }
    return '';
  }

  function handleFiles(zone, files) {
    var file = files && files[0];
    if (!file) return;
    var err = validate(zone, file);
    if (err) {
      clearFile(zone);
      setError(zone, err);
      zone.dispatchEvent(new CustomEvent('dk-file-reject', { bubbles: true, detail: { file: file, reason: err } }));
      return;
    }
    setError(zone, '');
    showFile(zone, file);
    zone.dispatchEvent(new CustomEvent('dk-file-accept', { bubbles: true, detail: { file: file } }));
  }

  function bind(zone) {
    if (zone.dataset.dkFileBound) return;
    zone.dataset.dkFileBound = '1';
    var input = zone.querySelector('.dk-dropzone__input');
    var pick = zone.querySelector('.dk-dropzone__pick');
    var clearBtn = zone.querySelector('.dk-dropzone__clear');
    if (!input) return;

    if (pick) {
      pick.addEventListener('click', function () { input.click(); });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        clearFile(zone);
        zone.dispatchEvent(new CustomEvent('dk-file-clear', { bubbles: true }));
      });
    }

    input.addEventListener('change', function () { handleFiles(zone, input.files); });

    zone.addEventListener('dragenter', function (e) {
      e.preventDefault();
      zone.setAttribute('data-drag', 'true');
    });
    zone.addEventListener('dragover', function (e) { e.preventDefault(); });
    zone.addEventListener('dragleave', function (e) {
      if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget)) {
        zone.removeAttribute('data-drag');
      }
    });
    zone.addEventListener('drop', function (e) {
      e.preventDefault();
      zone.removeAttribute('data-drag');
      handleFiles(zone, e.dataTransfer.files);
    });

    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        var tag = (e.target && e.target.tagName) || '';
        if (tag === 'BUTTON') return;
        e.preventDefault();
        input.click();
      }
    });
  }

  function init(scope) {
    (scope || document).querySelectorAll('[data-dk-file], .dk-dropzone').forEach(bind);
  }

  window.dkFile = { init: init, bind: bind, clear: clearFile };
  document.addEventListener('DOMContentLoaded', function () { init(document); });
})();