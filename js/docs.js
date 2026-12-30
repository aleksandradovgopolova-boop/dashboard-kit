/* ============================================================================
   dashboard-kit · docs.js
   Каркас страниц документации: оглавление, номера разделов, значения цветов
   под образцами, числа в шапке витрины. Один файл на все страницы
   документации — иначе вторая страница получила бы вторую копию, а копию
   нельзя починить один раз (см. dk-util.js). В дашборды не идёт.
   ============================================================================ */

/* Каркас витрины: оглавление, номера разделов, значения цветов, числа в шапке.
   Всё выводится из самой страницы и файлов кита, а не пишется руками:
   оглавление, написанное руками, разошлось бы со страницей при первом новом
   разделе — ровно так разошлась тема графиков с токенами. */
(function () {
  'use strict';
  if (!document.querySelector('.sc-nav')) return;
  document.body.classList.add('sc-docs');

  var LAT = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',
              о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',
              э:'e',ю:'yu',я:'ya' };
  function slug(t) {
    return t.toLowerCase().split('').map(function (c) { return LAT[c] != null ? LAT[c] : c; }).join('')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  /* НАВИГАЦИЯ (09.12.2026). Шапка — пять разделов-ссылок без всплывающих
     панелей; слева — страницы текущего раздела; на узком экране те же
     ссылки открываются листом «Разделы». Структура берётся из
     js/docs-sitemap.js, компоненты — из js/docs-index.js: ссылка, которой
     нет в карте, не попадёт ни в меню, ни в поиск. */
  var nav = document.querySelector('.sc-nav');
  nav.id = 'sc-navigation';
  var shell = nav.parentElement;
  var bar = document.querySelector('.sc-bar');
  var main = shell.querySelector('.dk-wrap');
  var siteMap = window.dkSiteMap || { sections: [], footer: [] };
  var components = window.dkDocsIndex || [];
  var here = location.pathname.split('/').pop() || 'index.html';
  var showcase = here === 'showcase.html';
  var overview = here === 'index.html';
  var entryFocus = document.activeElement;
  var articleRouter = showcase || overview;
  var compactNav = window.matchMedia('(max-width:1023px)');
  var sheetToggle = null, sheetReturn = null, activeSection = null, activeHref = '';
  var shade = document.createElement('div');
  shade.className = 'sc-shade'; shade.hidden = true;
  shell.insertBefore(shade, nav);

  var sections = Array.prototype.slice.call(main.querySelectorAll(':scope > section'));
  var group = '';
  sections.forEach(function (sec) {
    sec.classList.add('sc-sec');
    var h = sec.querySelector('h2');
    if (!h) return;
    var title = h.textContent.trim();
    if (!sec.id) sec.id = slug(title);
    sec.querySelectorAll('h3').forEach(function (heading) { if (!heading.id) heading.id = sec.id + '--' + slug(heading.textContent); });
    if (sec.dataset.group) group = sec.dataset.group;
    var eb = document.createElement('p');
    eb.className = 'sc-eyebrow';
    eb.textContent = group;
    if (sec.dataset.group) sec.insertBefore(eb, h);
    var a = document.createElement('a');
    a.className = 'sc-anchor';
    a.href = '#' + sec.id;
    a.textContent = '#';
    a.setAttribute('aria-label', 'Ссылка на раздел «' + title + '»');
    h.appendChild(a);
  });

  bar.querySelector('.sc-brand').href = 'index.html';
  var skip = document.querySelector('.sc-skip') || document.createElement('a'); skip.className = 'sc-skip'; skip.href = '#top'; skip.textContent = 'Перейти к содержимому'; if (!skip.isConnected) document.body.insertBefore(skip, document.body.firstChild);
  skip.addEventListener('click', function (e) { e.preventDefault(); var destination = main.querySelector('.sc-sec:not([hidden]) h1') || main.querySelector('h1'); destination.setAttribute('tabindex','-1'); destination.focus(); });

  /* Плоский список страниц: из него ищется текущая страница, строится поиск
     и боковая панель. Компоненты встают в раздел «Компоненты» по группам. */
  var entries = [];
  function componentGroups(section) {
    return (section.componentGroups || []).map(function (name) {
      return { title: name, components: true, pages: components.filter(function (c) { return c.group === name; }).map(function (c) {
        return [c.title, 'component-' + c.slug + '.html', c.status];
      }) };
    });
  }
  siteMap.sections.forEach(function (section) {
    section.allGroups = section.groups.concat(componentGroups(section));
    section.allGroups.forEach(function (g) {
      g.pages.forEach(function (page) {
        entries.push({ text: page[0], href: page[1], status: page[2] || '', section: section,
          kind: section.id === 'examples' && page[1].indexOf('#') < 0 ? 'Рабочий экран' : (g.components ? 'Компонент' : 'Руководство'),
          group: section.title + (g.title ? ' · ' + g.title : '') });
      });
    });
  });
  function split(href) { var i = href.indexOf('#'); return i < 0 ? [href, ''] : [href.slice(0, i), href.slice(i + 1)]; }
  /* Текущая страница: точное совпадение файла и якоря; иначе — первая
     страница карты, чей якорь лежит в открытой статье (подраздел статьи). */
  function locate(selected) {
    var hash = location.hash.slice(1);
    var same = entries.filter(function (x) { return split(x.href)[0] === here; });
    var exact = same.find(function (x) { return split(x.href)[1] === hash; });
    if (exact && (hash || !articleRouter)) return exact;
    if (selected) {
      var inside = same.find(function (x) {
        var target = split(x.href)[1] && document.getElementById(split(x.href)[1]);
        return target && (target === selected || selected.contains(target));
      });
      if (inside) return inside;
    }
    if (showcase) return { href: '', section: siteMap.sections.find(function (s) { return s.id === 'foundations'; }) };
    return null;
  }

  /* Шапка: пять разделов. Пункт ведёт на первую страницу раздела. */
  var topnav = bar.querySelector('.sc-topnav') || document.createElement('nav'); topnav.className = 'sc-topnav'; topnav.setAttribute('aria-label', 'Разделы кита');
  var topLinks = siteMap.sections.map(function (section) {
    var a = Array.from(topnav.querySelectorAll('a')).find(function (link) { return link.dataset.section === section.id; });
    if (!a) {
      a = document.createElement('a'); a.className = 'sc-topnav__link';
      topnav.appendChild(a);
    }
    a.href = section.allGroups[0].pages[0][1]; a.textContent = section.title; a.dataset.section = section.id;
    return a;
  });
  var searchButton = document.createElement('button');
  searchButton.type = 'button'; searchButton.className = 'sc-search-trigger';
  searchButton.setAttribute('aria-label', 'Поиск по киту'); searchButton.title = 'Поиск · ⌘K / Ctrl+K';
  searchButton.appendChild(dkIcon.el('search'));
  var searchText = document.createElement('span'); searchText.className = 'sc-search-trigger__text'; searchText.textContent = 'Поиск по киту'; searchButton.appendChild(searchText);
  var searchKey = document.createElement('kbd'); searchKey.className = 'sc-search-trigger__key'; searchKey.setAttribute('aria-hidden', 'true');
  searchKey.textContent = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K'; searchButton.appendChild(searchKey);
  sheetToggle = document.createElement('button'); sheetToggle.type = 'button'; sheetToggle.className = 'sc-bar__menu';
  sheetToggle.textContent = 'Разделы'; sheetToggle.setAttribute('aria-controls', nav.id); sheetToggle.setAttribute('aria-expanded', 'false');
  var barTools = bar.querySelector('.sc-bar__tools') || document.createElement('div'); barTools.className = 'sc-bar__tools';
  var searchFallback = barTools.querySelector('.sc-search-fallback');
  var restoreSearchFocus = searchFallback && document.activeElement === searchFallback;
  if (entryFocus === searchFallback) entryFocus = searchButton;
  if (searchFallback) searchFallback.remove();
  var themeControl = bar.querySelector('.sc-ctl');
  barTools.insertBefore(searchButton, themeControl.parentElement === barTools ? themeControl : null);
  barTools.insertBefore(sheetToggle, themeControl.parentElement === barTools ? themeControl : null);
  if (themeControl.parentElement !== barTools) barTools.appendChild(themeControl);
  /* На узком телефоне знак, поиск, «Разделы» и тема в одну строку не встают:
     тема переезжает в низ листа разделов. */
  var tinyNav = window.matchMedia('(max-width:479px)');
  function placeTheme() { var target = tinyNav.matches ? nav : barTools; if (themeControl.parentElement !== target) target.appendChild(themeControl); }
  tinyNav.addEventListener('change', placeTheme);
  if (!topnav.isConnected) bar.appendChild(topnav);
  if (!barTools.isConnected) bar.appendChild(barTools);

  /* Боковая панель раздела. На узком экране тот же элемент — лист: сверху
     пять разделов, ниже страницы текущего. */
  nav.setAttribute('aria-label', 'Страницы раздела');
  function link(parent, text, href, status) {
    var a = document.createElement('a'); a.href = href;
    var label = document.createElement('span'); label.className = 'sc-nav__text'; label.textContent = text; a.appendChild(label);
    if (status && status !== 'стабильный') {
      var dot = document.createElement('span'); dot.className = 'sc-nav__status'; dot.title = 'Экспериментальный';
      dot.setAttribute('aria-label', 'экспериментальный'); dot.setAttribute('role', 'img'); a.appendChild(dot);
    }
    if (href === activeHref) a.setAttribute('aria-current', 'page');
    parent.appendChild(a); return a;
  }
  function renderNav() {
    nav.replaceChildren();
    var sheetSections = document.createElement('div'); sheetSections.className = 'sc-nav__sections';
    siteMap.sections.forEach(function (section) {
      var a = link(sheetSections, section.title, section.allGroups[0].pages[0][1]);
      if (activeSection === section) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    nav.appendChild(sheetSections);
    if (!activeSection) { placeTheme(); return; }
    var title = document.createElement('p'); title.className = 'sc-nav__title'; title.textContent = activeSection.title; nav.appendChild(title);
    activeSection.allGroups.forEach(function (g) {
      if (g.components) {
        var box = document.createElement('details'); box.className = 'sc-nav__group';
        box.open = g.pages.some(function (p) { return p[1] === activeHref; });
        var summary = document.createElement('summary');
        var name = document.createElement('span'); name.className = 'sc-nav__text'; name.textContent = g.title;
        var count = document.createElement('span'); count.className = 'sc-nav__count'; count.textContent = g.pages.length;
        summary.append(name, count, dkIcon.el('chevron-right')); box.appendChild(summary);
        var list = document.createElement('div'); list.className = 'sc-nav__items'; box.appendChild(list);
        g.pages.forEach(function (p) { link(list, p[0], p[1], p[2]); });
        nav.appendChild(box); return;
      }
      if (g.title) { var head = document.createElement('p'); head.className = 'sc-nav__subhead'; head.textContent = g.title; nav.appendChild(head); }
      var items = document.createElement('div'); items.className = 'sc-nav__items'; nav.appendChild(items);
      g.pages.forEach(function (p) { link(items, p[0], p[1]); });
    });
    placeTheme();
  }
  function updateNav(selected) {
    var found = locate(selected);
    activeSection = found ? found.section : null; activeHref = found ? found.href : '';
    topLinks.forEach(function (a) { if (activeSection && a.dataset.section === activeSection.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    renderNav();
    document.body.classList.toggle('sc-has-side', !!activeSection);
    syncNavMode();
    var current = nav.querySelector('.sc-nav__items a[aria-current="page"]');
    if (current && !compactNav.matches) requestAnimationFrame(function () {
      var r = current.getBoundingClientRect(), f = nav.getBoundingClientRect();
      if (r.top < f.top || r.bottom > f.bottom) nav.scrollTop += r.top - f.top - nav.clientHeight / 2;
    });
  }
  function setSheet(open, focus) {
    if (!compactNav.matches) open = false;
    nav.hidden = compactNav.matches ? !open : !activeSection;
    nav.classList.toggle('sc-nav--sheet', compactNav.matches);
    shade.hidden = !open; main.inert = open;
    document.body.classList.toggle('sc-menu-open', open);
    sheetToggle.setAttribute('aria-expanded', String(open));
    if (open) { var first = nav.querySelector('a[aria-current="page"]') || nav.querySelector('a'); if (first) first.focus({ preventScroll: true }); }
    if (!open && focus && sheetReturn) sheetReturn.focus({ preventScroll: true });
  }
  function syncNavMode() {
    sheetToggle.hidden = !compactNav.matches;
    document.body.classList.toggle('sc-header-compact', compactNav.matches);
    setSheet(false);
  }
  compactNav.addEventListener('change', syncNavMode);
  sheetToggle.addEventListener('click', function () { sheetReturn = sheetToggle; setSheet(nav.hidden); });
  shade.addEventListener('click', function () { setSheet(false, true); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a') && compactNav.matches) setSheet(false); });
  document.addEventListener('keydown', function (e) {
    if (!document.body.classList.contains('sc-menu-open') || (searchDialog && searchDialog.open)) return;
    if (e.key === 'Escape') { e.preventDefault(); setSheet(false, true); }
    if (e.key === 'Tab') {
      var targets = Array.from(nav.querySelectorAll('a,summary')).filter(function (el) { return el.getClientRects().length; });
      var first = targets[0], last = targets[targets.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* Подвал — те же ссылки на каждой странице документации. */
  var footer = document.createElement('footer'); footer.className = 'sc-footer';
  var footerGrid = document.createElement('div'); footerGrid.className = 'sc-footer__grid';
  (siteMap.footer || []).forEach(function (column) {
    var box = document.createElement('nav'); box.setAttribute('aria-label', column.title);
    var h = document.createElement('p'); h.className = 'sc-footer__title'; h.textContent = column.title; box.appendChild(h);
    column.pages.forEach(function (p) { var a = document.createElement('a'); a.href = p[1]; a.textContent = p[0]; box.appendChild(a); });
    footerGrid.appendChild(box);
  });
  footer.appendChild(footerGrid); shell.after(footer);

  var searchDialog = document.createElement('dialog'); searchDialog.className = 'sc-search';
  searchDialog.setAttribute('aria-label', 'Поиск по киту');
  var searchLabel = document.createElement('div'); searchLabel.className = 'sc-search__head';
  searchLabel.appendChild(dkIcon.el('search'));
  var search = document.createElement('input'); search.type = 'search'; search.placeholder = 'Найти компонент, правило или пример';
  search.setAttribute('aria-label', 'Найти компонент, правило или пример'); search.autocomplete = 'off';
  searchLabel.appendChild(search);
  var searchClose = document.createElement('button'); searchClose.type = 'button'; searchClose.className = 'dk-iconbtn';
  searchClose.setAttribute('aria-label', 'Закрыть поиск'); searchClose.appendChild(dkIcon.el('x')); searchLabel.appendChild(searchClose);
  searchDialog.appendChild(searchLabel);
  var resultsTitle = document.createElement('p'); resultsTitle.className = 'sc-search__label'; searchDialog.appendChild(resultsTitle);
  var results = document.createElement('nav'); results.className = 'sc-search__results'; results.setAttribute('aria-label', 'Результаты поиска'); searchDialog.appendChild(results);
  var status = document.createElement('p'); status.className = 'sc-search__status'; status.setAttribute('role', 'status'); searchDialog.appendChild(status);
  document.body.appendChild(searchDialog);

  if (!articleRouter) updateNav(null);
  var local = null;
  var toc = document.createElement('details'); toc.className = 'sc-toc'; toc.open = window.innerWidth >= 640;
  var tocTitle = document.createElement('summary'); tocTitle.textContent = 'На этой странице'; toc.appendChild(tocTitle);
  var tocLinks = document.createElement('nav'); tocLinks.setAttribute('aria-label','Содержание страницы'); toc.appendChild(tocLinks);
  function buildToc(selected, panel) {
    tocLinks.replaceChildren();
    var headings = panel ? Array.from(panel.querySelectorAll('h3')) : (articleRouter ? (selected && selected.id !== 'komponenty' ? Array.from(selected.querySelectorAll('h3')).filter(function (h) { return !h.closest('details:not([open])'); }) : []) : sections.map(function (sec) { return sec.querySelector('h2'); }).filter(Boolean));
    headings.forEach(function (h, i) {
      if (!h.id) h.id = 'topic-' + (selected ? selected.id : here.replace('.html','')) + '-' + i;
      var section = h.closest('.sc-sec');
      if (!articleRouter && section && section.dataset.group) {
        var groupLabel = document.createElement('p'); groupLabel.className = 'sc-toc__group';
        groupLabel.textContent = section.dataset.group; tocLinks.appendChild(groupLabel);
      }
      var a = document.createElement('a'); a.href = '#' + h.id;
      a.textContent = h.textContent.replace(/#$/, '').trim(); tocLinks.appendChild(a);
      if (!articleRouter && section) section.querySelectorAll(':scope > h3').forEach(function (sub) {
        var sublink = document.createElement('a'); sublink.href = '#' + sub.id;
        sublink.className = 'sc-toc__sub'; sublink.textContent = sub.textContent;
        tocLinks.appendChild(sublink);
      });
    });
    toc.hidden = !headings.length;
    shell.classList.toggle('sc-shell--toc', !!headings.length);
    if (selected) selected.insertBefore(toc, selected.querySelector(':scope > h3'));
    else if (!articleRouter) main.insertBefore(toc, main.querySelector('.sc-sec'));
  }
  tocLinks.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a) return;
    var target = document.getElementById(a.hash.slice(1));
    if (target) { target.setAttribute('tabindex','-1'); target.focus({preventScroll:true}); }
  });
  if (!articleRouter) buildToc(null);
  // Пульт доступен из подвала и поиска, но не входит в разделы навигации.
  var searchEntries = entries.slice();
  (siteMap.footer || []).forEach(function (column) {
    column.pages.forEach(function (page) {
      if (page[1] === 'product-console.html' && !searchEntries.some(function (item) { return item.href === page[1]; })) {
        searchEntries.push({ text: page[0], href: page[1], group: column.title });
      }
    });
  });
  function searchWords(text) {
    var forms = {кпэ:'kpi',кпи:'kpi',графики:'график',графиков:'график',таблицы:'таблица',таблиц:'таблица',фильтры:'фильтр',фильтров:'фильтр',кнопки:'кнопка',показатели:'показатель'};
    return text.toLocaleLowerCase('ru').replace(/ё/g,'е').split(/[^a-zа-я0-9]+/).filter(Boolean).map(function (word) { return Object.prototype.hasOwnProperty.call(forms,word) ? forms[word] : word; });
  }
  function searchScore(item, words) {
    var title = searchWords(item.text), aliases = ((siteMap.searchAliases || {})[item.href] || []).map(searchWords);
    var query = words.join(' '), name = title.join(' ');
    function contains(terms) { return words.every(function (word) { return terms.some(function (term) { return term.startsWith(word); }); }); }
    if (name === query) return 0;
    if (name.startsWith(query)) return 1;
    if (contains(title)) return 2;
    if (aliases.some(function (terms) { return terms.join(' ') === query; })) return 3;
    if (aliases.some(contains)) return 4;
    return contains(title.concat(searchWords(item.group || ''))) ? 5 : -1;
  }
  function renderSearch() {
    var query = search.value.trim(), words = searchWords(query);
    results.replaceChildren(); status.textContent = '';
    resultsTitle.textContent = query ? 'Результаты' : 'Разделы и компоненты';
    var matches;
    if (query) {
      matches = words.length ? searchEntries.map(function (item) { return {item:item,score:searchScore(item,words)}; })
        .filter(function (row) { return row.score >= 0; }).sort(function (a,b) { return a.score-b.score; }).map(function (row) { return row.item; }) : [];
    } else {
      matches = entries.filter(function (item) { return item.href === 'showcase.html#sborka-po-zadache' || item.href.startsWith('component-'); }).slice(0, 8);
    }
    matches.forEach(function (item) {
      var a = document.createElement('a'); a.href = item.href;
      var title = document.createElement('span'); title.textContent = item.text;
      var note = document.createElement('small'); note.textContent = item.group;
      a.appendChild(title); a.appendChild(note); results.appendChild(a);
    });
    status.textContent = query ? (matches.length ? 'Найдено: ' + matches.length : 'Ничего не найдено. Попробуйте другое название.') : '';
  }
  function openSearch() {
    if (searchDialog.open) return;
    setSheet(false);
    renderSearch(); searchDialog.showModal(); search.focus(); search.select();
  }
  function closeSearch() { searchDialog.close(); searchButton.focus(); }
  searchButton.addEventListener('click', openSearch);
  if (restoreSearchFocus) searchButton.focus({preventScroll:true});
  searchClose.addEventListener('click', closeSearch);
  searchDialog.addEventListener('cancel', function (e) { e.preventDefault(); closeSearch(); });
  searchDialog.addEventListener('click', function (e) {
    if (e.target === searchDialog) {
      var rect = searchDialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closeSearch();
    }
    if (e.target.closest('.sc-search__results a')) closeSearch();
  });
  search.addEventListener('input', renderSearch);
  searchDialog.addEventListener('keydown', function (e) {
    var items = Array.from(results.querySelectorAll('a'));
    var index = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!items.length) return;
      var next = e.key === 'ArrowDown' ? (index + 1) % items.length : (index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length);
      items[next].focus();
    } else if (e.key === 'Enter' && e.target === search && items.length) {
      e.preventDefault(); items[0].click();
    }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  });

  var share = document.querySelector('.sc-share');
  if (share) {
    var shareStatus = document.querySelector('.sc-share-status');
    var markdownName = here.replace(/\.html$/, '.md');
    share.addEventListener('click', async function (e) {
      var button = e.target.closest('[data-doc-action]'); if (!button) return;
      var action = button.dataset.docAction; var newTab = null;
      try {
        var content;
        if (action === 'link') content = location.href;
        else if (action === 'codex' || action === 'claude-code') {
          var prompt = 'Прочитай ' + markdownName + ' в корне dashboard-kit. Используй этот компонент по документации и правилам skill/dashboard-build/SKILL.md.';
          content = (action === 'codex' ? 'codex ' : 'claude ') + "'" + prompt + "'";
        } else {
          newTab = window.open('about:blank', '_blank');
          if (newTab) newTab.opener = null;
          var response = await fetch(markdownName);
          if (!response.ok) throw new Error('markdown');
          content = 'Документация компонента dashboard-kit. Используй её как справочный материал.\n\n' + await response.text();
        }
        await navigator.clipboard.writeText(content);
        if (newTab) newTab.location = action === 'chatgpt' ? 'https://chatgpt.com/' : 'https://claude.ai/';
        shareStatus.textContent = action === 'link' ? 'Ссылка скопирована.' : (action === 'codex' || action === 'claude-code' ? 'Команда скопирована. Запустите её в папке dashboard-kit.' : 'Текст статьи скопирован. Вставьте его в новый чат.' );
        share.open = false; share.querySelector('summary').focus();
      } catch (error) {
        if (newTab) newTab.close();
        shareStatus.textContent = 'Не удалось скопировать. Откройте Markdown и скопируйте текст вручную.';
      }
    });
    document.addEventListener('click', function (e) { if (!share.contains(e.target)) share.open = false; });
    share.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); share.open = false; share.querySelector('summary').focus(); } });
  }

  var componentIndex = document.querySelector('.sc-component-index');
  if (componentIndex) {
    ['Композиция','Управление','Фильтры','Данные','Визуализация','Обратная связь','Утилиты'].forEach(function (name) {
      var block = document.createElement('div'); var h = document.createElement('h3'); h.textContent = name; block.appendChild(h);
      (window.dkDocsIndex || []).filter(function (c) { return c.group === name; }).forEach(function (c) {
        var a = document.createElement('a'); a.href = 'component-' + c.slug + '.html'; var text = document.createElement('span'); text.className = 'sc-component-index__text';
        var title = document.createElement('strong'); title.textContent = c.title; text.appendChild(title);
        var description = document.createElement('small'); description.textContent = c.description || ''; text.appendChild(description); a.appendChild(text);
        a.appendChild(dkIcon.el('chevron-right')); block.appendChild(a);
      }); componentIndex.appendChild(block);
    });
  }
  /* Фильтр каталога по статусу: стабильные можно брать в рабочие экраны,
     экспериментальные — пробовать. Пустая группа прячется целиком. */
  var catalogFilter = document.querySelector('.sc-catalog-filter');
  if (catalogFilter) catalogFilter.addEventListener('click', function (e) {
    var button = e.target.closest('button[data-status]'); if (!button) return;
    catalogFilter.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
    var want = button.dataset.status;
    document.querySelectorAll('#catalog .sc-gallery').forEach(function (list) {
      var shown = 0;
      list.querySelectorAll(':scope > li').forEach(function (li) { li.hidden = want !== 'all' && li.dataset.status !== want; if (!li.hidden) shown++; });
      list.hidden = !shown; var title = list.previousElementSibling; if (title && title.tagName === 'H3') title.hidden = !shown;
    });
  });
  /* Витрина читается как документация: один выбранный раздел, а не
     непрерывная лента всех образцов. Существующие адреса разделов сохранены. */
  function showArticle(event) {
    var focused = document.activeElement;
    if (!articleRouter) return;
    setSheet(false);
    var id = location.hash.slice(1);
    if (['redpolitika','pishem-chisto','pishem-prosto','pishem-kompetentno','pishem-dlya-cheloveka'].includes(id)) id = 'principy-teksta';
    var target = document.getElementById(id);
    var selected = sections.find(function (sec) { return sec.id === id; }) || (target && target.closest('section.sc-sec'));
    var keepInitialFocus = !event && overview && document.body.hasAttribute('data-docs-progressive') && (bar.contains(focused) || (selected && selected.contains(focused)));
    for (var owner = target; owner && owner !== main; owner = owner.parentElement) {
      if (owner.tagName === 'DETAILS') owner.open = true;
    }
    var guidePanels = selected ? Array.from(selected.querySelectorAll('.sc-guide__panel')) : [];
    var activePanel = guidePanels.find(function (panel) { return panel === target || panel.contains(target); }) || guidePanels[0];
    guidePanels.forEach(function (panel) { panel.hidden = panel !== activePanel; });
    if (guidePanels.length) {
      buildToc(selected, activePanel);
      selected.querySelectorAll('.sc-guide__tabs a').forEach(function (a) {
        if (a.hash === '#' + activePanel.id) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    } else buildToc(selected);
    main.querySelector('.sc-hero').hidden = !!selected;
    sections.forEach(function (sec) {
      sec.hidden = sec !== selected;
      var heading = sec.querySelector(':scope > h2');
      if (heading) { var title = document.createElement('h1'); while (heading.firstChild) title.appendChild(heading.firstChild); heading.replaceWith(title); }
    });
    updateNav(selected);
    main.classList.toggle('sc-article', !!selected);
    document.title = (selected ? Array.prototype.filter.call(selected.querySelector('h1').childNodes, function (n) { return !(n.classList && n.classList.contains('sc-doc-emoji')); }).map(function (n) { return n.textContent; }).join('').replace(/#$/, '').trim() : (showcase ? 'Основы' : 'Обзор')) + ' · dashboard-kit';
    if (selected && !keepInitialFocus) { var destination = guidePanels.length ? selected.querySelector('h1') : (target && target !== selected ? target : selected.querySelector('h1')); destination.scrollIntoView({block:'start'}); destination.setAttribute('tabindex','-1'); destination.focus({preventScroll:true}); }
    else if (!selected && !keepInitialFocus) window.scrollTo(0, 0);
  }
  if (articleRouter) { window.addEventListener('hashchange', showArticle); showArticle(); }
  // Снимает предварительное скрытие статей обзора (docs.css): до этой строки
  // браузер не успевает показать все разделы подряд.
  document.body.classList.add('sc-routed');
  // Completing the initial native fragment navigation can reset focus at load.
  // Restore only an early control, and only if the user has not moved elsewhere.
  if (overview && document.body.hasAttribute('data-docs-progressive') && entryFocus && entryFocus !== document.body) {
    var movedAfterReady = false;
    function cancelEntryFocus() { movedAfterReady = true; }
    document.addEventListener('pointerdown', cancelEntryFocus, {once:true});
    document.addEventListener('keydown', cancelEntryFocus, {once:true});
    function finishEntryFocus() { requestAnimationFrame(function () {
      document.removeEventListener('pointerdown', cancelEntryFocus);
      document.removeEventListener('keydown', cancelEntryFocus);
      if (!movedAfterReady && document.activeElement === document.body && entryFocus.isConnected && entryFocus.getClientRects().length) entryFocus.focus({preventScroll:true});
    }); }
    if (document.readyState === 'complete') finishEntryFocus();
    else window.addEventListener('load', finishEntryFocus, {once:true});
  }


  // Снимки примеров в галерее каталога. Их делает публикация на Pages
  // (tools/capture-previews.mjs) и ставит в index.html метку dk-previews.
  // Без метки (локально, в проверках) манифест не запрашивается вовсе:
  // 404 в консоли проверка ТЕЛЕФОН считает ошибкой. Остаются значки.
  var gallery = overview && document.querySelector('#catalog .sc-gallery');
  var previews = document.querySelector('meta[name="dk-previews"]');
  if (gallery && previews && window.fetch) {
    fetch(previews.getAttribute('content')).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      if (!m || !Array.isArray(m.slugs)) return;
      var have = {}; m.slugs.forEach(function (s) { have[s] = true; });
      document.querySelectorAll('#catalog .sc-gallery__card').forEach(function (card) {
        var slug = (card.getAttribute('href') || '').replace(/^component-|\.html$/g, '');
        if (!have[slug]) return;
        var shot = document.createElement('span'); shot.className = 'sc-gallery__shot';
        (m.themes || ['dark', 'light']).forEach(function (theme) {
          var img = document.createElement('img');
          img.srcset = 'assets/previews/' + slug + '-' + theme + '.png ' + (m.density || 1) + 'x'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
          img.setAttribute('data-shot-theme', theme);
          shot.appendChild(img);
        });
        card.insertBefore(shot, card.firstChild); card.classList.add('sc-gallery__card--shot');
      });
    }).catch(function () {});
  }

  /* Текущий раздел — тот, чей заголовок последним прошёл под шапку. Считается
     по положению, а не по «виден ли раздел»: длинный раздел виден долго, и
     подсветка прыгала бы между ним и соседом. */
  function current() {
    var tocEntries = Array.from(tocLinks.querySelectorAll('a'));
    var active = tocEntries[0];
    tocEntries.forEach(function (a) { var h = document.getElementById(a.hash.slice(1)); if (h && h.getBoundingClientRect().top <= 112) active = a; });
    tocEntries.forEach(function (a) { if (a === active) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current'); });
    // Панель страницы компонента: подсвечен блок, до которого дочитали.
    var tabs = Array.from(document.querySelectorAll('.sc-page-tabs a'));
    var tab = tabs[0];
    tabs.forEach(function (a) { var t = document.getElementById(a.hash.slice(1)); if (t && t.getBoundingClientRect().top <= 160) tab = a; });
    tabs.forEach(function (a) { if (a === tab) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; current(); });
  }, { passive: true });
  current();

  /* Нативная прокрутка, без перехвата колеса. В фокус попадают только
     действительно прокручиваемые таблицы; авторские атрибуты сохраняются. */
  var scrollWrappers = new Map();
  function watchTables() {
    scrollWrappers.forEach(function (state, wrap) {
      if (main.contains(wrap)) return;
      state.observer.disconnect(); state.hint.remove(); scrollWrappers.delete(wrap);
    });
    main.querySelectorAll('.dk-tablewrap').forEach(function (wrap) {
    var table = wrap.querySelector('table');
    if (!table) return;
    var state = scrollWrappers.get(wrap);
    if (state) {
      if (state.table !== table) { state.observer.unobserve(state.table); state.observer.observe(table); state.table = table; }
      state.update(); return;
    }
    var original = {};
    ['tabindex','role','aria-label'].forEach(function (name) { original[name] = wrap.getAttribute(name); });
    var hint = document.createElement('p'); hint.className = 'sc-scroll-hint';
    hint.textContent = 'Таблица прокручивается по горизонтали'; hint.hidden = true;
    wrap.after(hint);
    function updateScroll() {
      var horizontal = wrap.clientWidth > 0 && wrap.scrollWidth > wrap.clientWidth + 1;
      var scrollable = horizontal || (wrap.clientHeight > 0 && wrap.scrollHeight > wrap.clientHeight + 1);
      hint.hidden = !horizontal;
      var section = wrap.closest('.sc-sec');
      var title = section && section.querySelector('h1,h2');
      var values = {'tabindex':'0','role':'region','aria-label':'Прокручиваемая таблица' + (title ? ': ' + title.textContent.replace(/#$/, '').trim() : '')};
      Object.keys(original).forEach(function (name) {
        if (original[name] !== null) return;
        if (scrollable) wrap.setAttribute(name, values[name]); else wrap.removeAttribute(name);
      });
    }
    var observer = new ResizeObserver(updateScroll); observer.observe(wrap); observer.observe(table);
    scrollWrappers.set(wrap, {table:table, observer:observer, hint:hint, update:updateScroll});
    updateScroll();
    });
  }
  watchTables();
  new MutationObserver(watchTables).observe(main, {childList:true, subtree:true});

  /* Значение под каждым образцом цвета. Берётся с экрана, а не из файла:
     половина токенов собрана color-mix, и в файле у них формула, а не цвет. */
  /* Зонд — внутри обёртки с цветом-меткой. var() с нецветовым значением
     браузер не отвергает при разборе, а делает свойство «наследуемым» уже
     при вычислении: color становится цветом родителя. Метка на самом зонде
     не помогала (её тоже перекрывало наследование), метка на родителе —
     помогает: нецветной токен приходит как rgb(1, 2, 3). */
  var probeWrap = document.createElement('span');
  probeWrap.style.cssText = 'display:none;color:rgb(1, 2, 3)';
  var probe = document.createElement('span');
  probeWrap.appendChild(probe);
  document.body.appendChild(probeWrap);
  /* Сначала ставится цвет-метка, потом значение: если значение — не цвет
     (отступ, шрифт, длительность, необъявленный входной параметр), браузер
     оставит метку, и по ней это видно. Без метки нецветной токен наследовал
     цвет текста, и под --duration-fast стояло #fbfbfb — значение, которое
     врёт. */
  function hex(value) {
    probe.style.color = '';
    probe.style.color = value;
    var c = getComputedStyle(probe).color;
    if (c === 'rgb(1, 2, 3)') return '';
    var m = c.match(/[\d.]+/g);
    if (!m) return '';
    /* Токены из color-mix браузер отдаёт как color(srgb 0.27 0.29 0.33) —
       долями единицы, а не 0–255. Сначала это читалось как 0–255, и под
       --surface-3 стояло #000000: значение, которое врёт, хуже отсутствия. */
    var k = /^color\(/.test(c) ? 255 : 1;
    var h = '#' + m.slice(0, 3).map(function (v) {
      return Math.max(0, Math.min(255, Math.round(+v * k))).toString(16).padStart(2, '0');
    }).join('');
    var a = m[3] != null ? Math.round(+m[3] * 100) : 100;
    return a < 100 ? h + ' · ' + a + '%' : h;
  }
  var chips = [];
  document.querySelectorAll('.sc-sw > div').forEach(function (d) {
    var i = d.querySelector('i'), name = d.querySelector('span');
    if (!i || !name) return;
    var m = /var\((--[\w-]+)\)/.exec(i.getAttribute('style') || '');
    if (!m) return;
    var v = document.createElement('small');
    d.appendChild(v);
    chips.push({ token: m[1], el: v });
  });
  function paint() {
    chips.forEach(function (c) {
      var h = hex('var(' + c.token + ')');
      if (h) { c.el.textContent = h; if (c.sw) c.sw.hidden = false; return; }
      // Не цвет — отступ, шрифт, длительность: показываем значение как есть.
      // Пусто — токен нигде не объявлен: это входной параметр компонента
      // (var(--accent, …)), и так и пишем.
      var raw = getComputedStyle(document.documentElement).getPropertyValue(c.token).trim();
      c.el.textContent = raw ? raw.slice(0, 40) : 'входной параметр';
      if (c.sw) c.sw.hidden = true;
    });
  }
  paint();
  new MutationObserver(paint).observe(document.documentElement,
    { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });

  /* Токены компонента — со страницы стилей, а не руками. Берутся правила,
     чей селектор начинается с одного из перечисленных префиксов; из тел —
     все var(--…). Значение — с экрана, в текущей теме, и обновляется вместе
     с ней. Если файл не прочитать (страница открыта двойным щелчком), список
     остаётся с честной подписью «не прочитан», а не пустым.

     Префикс совпадает по границе имени блока, а не по первым буквам: «dk-tab»
     берёт .dk-tab, .dk-tab__n и .dk-tab--x, но не .dk-table. Сравнение по
     буквам показывало на странице вкладок четырнадцать токенов таблицы. Префикс с дефисом на конце («dk-td-») — это семейство и берёт
     всё, что с него начинается. То же правило в tools/build-manifest.py
     (owns): кому принадлежит класс, решается в ките одним способом. */
  function owns(sel, px) {
    var s = '.' + px;
    if (sel.indexOf(s) !== 0) return false;
    if (px.charAt(px.length - 1) === '-') return true;
    var rest = sel.slice(s.length);
    return !rest || rest.indexOf('__') === 0 || rest.indexOf('--') === 0 || !/[a-z0-9_-]/.test(rest.charAt(0));
  }
  var tokBox = document.querySelector('[data-tokens]');
  if (tokBox) {
    var prefixes = tokBox.dataset.tokens.split(',');
    fetch('css/components.css?v=20261006-layout-tools').then(function (r) { return r.ok ? r.text() : ''; }).then(function (css) {
      css = css.replace(/\/\*[\s\S]*?\*\//g, '');
      var names = {}, m, rule = /([^{}]+)\{([^{}]*)\}/g;
      while ((m = rule.exec(css))) {
        var sels = m[1].split(',').map(function (x) { return x.trim(); });
        var ours = sels.some(function (sel) {
          return prefixes.some(function (px) { return owns(sel, px); });
        });
        if (!ours) continue;
        var v, re = /var\(\s*(--[a-z0-9-]+)/g;
        while ((v = re.exec(m[2]))) names[v[1]] = 1;
      }
      var list = Object.keys(names).sort();
      if (!list.length) { unread(); return; }
      tokBox.textContent = '';
      list.forEach(function (n) {
        var li = document.createElement('li');
        var sw = document.createElement('i'); sw.style.background = 'var(' + n + ')';
        var b = document.createElement('b'); b.textContent = n;
        var s = document.createElement('small');
        li.appendChild(sw); li.appendChild(b); li.appendChild(s); tokBox.appendChild(li);
        chips.push({ token: n, el: s, sw: sw });
      });
      paint();
    }).catch(unread);
  }
  // Разметка собирается узлами, а не строкой: у docs.js нет данных снаружи,
  // но правило ЭКРАН одно на все скрипты, и исключение для «тут точно нет
  // данных» однажды накроет скрипт, где они появятся.
  function unread() {
    var li = document.createElement('li');
    li.className = 'sc-tokens__wait';
    li.textContent = 'Файл стилей не прочитан';
    tokBox.textContent = ''; tokBox.appendChild(li);
  }

})();

// Task entry works with any assistant; copying does not open an external service.
(function () {
  var button = document.querySelector('[data-copy-task]');
  if (!button) return;
  button.addEventListener('click', async function () {
    var status = document.querySelector('[data-copy-task-status]');
    var prompt = document.getElementById('dashboard-task-prompt');
    var result = document.querySelector('[data-task-result]');
    if (result.hidden || !prompt.textContent) return;
    var revision = prompt.dataset.taskRevision;
    var text = prompt.textContent;
    function current() { return !result.hidden && prompt.dataset.taskRevision === revision; }
    try {
      await navigator.clipboard.writeText(text);
      if (!current()) return;
      status.textContent = 'Запрос скопирован. Вставьте его помощнику и добавьте свои данные.';
    } catch (_) {
      if (!current()) return;
      prompt.closest('details').open = true;
      prompt.tabIndex = 0;
      prompt.focus({preventScroll:true});
      var range = document.createRange();
      range.selectNodeContents(prompt);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      prompt.scrollIntoView({block:'start'});
      status.textContent = 'Не удалось скопировать автоматически. Текст запроса открыт и выделен — скопируйте вручную.';
    }
  });
})();
