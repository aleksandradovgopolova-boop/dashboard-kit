/* Главная: снимки примеров в цвет темы и подготовка задания без сервера. */
(function () {
  'use strict';
  var root = document.querySelector('.sc-hero--overview');
  if (!root) return;
  function syncImages() {
    var theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    document.querySelectorAll('[data-example-image]').forEach(function (image) {
      image.src = 'assets/examples/' + image.dataset.exampleImage + '-' + theme + '.png';
    });
  }
  new MutationObserver(syncImages).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  syncImages();
  var form = document.getElementById('dashboard-task-form');
  var result = document.querySelector('[data-task-result]');
  var output = document.getElementById('dashboard-task-prompt');
  var status = document.querySelector('[data-copy-task-status]');
  var names = ['goal','audience','data','context'];
  var revision = 0;
  function invalidate() {
    output.dataset.taskRevision = String(++revision);
    output.textContent = '';
    result.hidden = true;
    status.textContent = '';
  }
  // Session-only recovery avoids persisting task details on a shared computer.
  var storageKey = 'dk-overview-task-v1';
  var enteredBeforeReady = names.some(function (name) { return !!form.elements[name].value; });
  var earlyFocus = enteredBeforeReady && form.contains(document.activeElement) ? document.activeElement : null;
  if (earlyFocus && location.hash === '#start--task' && document.readyState !== 'complete') {
    // The browser may focus its fragment only after deferred scripts finish.
    window.addEventListener('load',function () {
      requestAnimationFrame(function () {
        if (document.activeElement === document.getElementById('start--task')) earlyFocus.focus({preventScroll:true});
      });
    },{once:true});
  }
  try {
    var saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    names.forEach(function (name) { if (!enteredBeforeReady && saved && typeof saved[name] === 'string') form.elements[name].value = saved[name]; });
  } catch (_) { /* The form also works when browser storage is unavailable. */ }
  if (form.elements.audience.value || form.elements.context.value) form.querySelector('.sc-task-options').open = true;
  function save() {
    var draft = {};
    names.forEach(function (name) { draft[name] = form.elements[name].value; });
    try { sessionStorage.setItem(storageKey,JSON.stringify(draft)); } catch (_) {}
    invalidate();
  }
  form.addEventListener('input',save);
  dkForm(form,{
    check:function (field) { return field.required && !field.value.trim() ? 'Опишите ' + (field.name === 'goal' ? 'нужный результат.' : 'доступные данные или укажите, что данных пока нет.') : null; },
    onSubmit:function (data) {
      var lines = ['Собери дашборд с помощью dashboard-kit.','', 'Задача: ' + data.get('goal').trim()];
      if (data.get('audience').trim()) lines.push('Аудитория: ' + data.get('audience').trim());
      lines.push('Данные: ' + data.get('data').trim());
      if (data.get('context').trim()) lines.push('Период и ограничения: ' + data.get('context').trim());
      lines.push('', 'Изучи README.md, DECISIONS.md и DESIGN-UX-ACCESSIBILITY.md. Перед сборкой прочитай skill/dashboard-build/SKILL.md и нужные references. Найди компоненты через tools/kit.py; используй существующие токены, темы и компоненты кита.',
        'Если задача подходит под поддерживаемый plan-fact, используй tools/build-screen.py и examples/spec/plan-fact.json как исполнимую опору, адаптировав описание и исходные данные. Границы: docs/screen-spec.md. Не выдавай этот рецепт за сборщик любых экранов.',
        'Сам предложи структуру, показатели и визуализации под задачу. Уточни недостающий контекст и доступ к источнику. Не выдумывай значения, формулы и доступы. Если данных пока нет, предложи структуру данных и обозначь демонстрационные значения.',
        'Собери работающий дашборд. Проверь расчёты, согласованность фильтров, состояния, клавиатуру и отображение на телефоне и компьютере в обеих темах. Выполни применимые проверки кита. Покажи результат и назови непроверенные сценарии. Публикацию согласуй отдельно.');
      output.dataset.taskRevision = String(++revision);
      output.textContent = lines.join('\n'); result.hidden = false; status.textContent = '';
      result.querySelector('details').open = false;
      document.querySelector('[data-task-result-title]').focus({preventScroll:true});
      result.scrollIntoView({block:'center',behavior:'auto'});
    }
  });
  var submitButton = form.querySelector('button[type=submit]');
  // Keep blur validation from moving the target between pointer press and click.
  // The ordinary click/submit path still validates and focuses the first error.
  submitButton.addEventListener('pointerdown',function (event) {
    var active = document.activeElement;
    if (event.isPrimary && event.button === 0 && form.contains(active) && active.matches('input, select, textarea')) event.preventDefault();
  });
  submitButton.disabled = false;
  var loading = form.querySelector('[data-task-loading]');
  if (loading) loading.hidden = true;
  if (enteredBeforeReady) save();
  document.querySelector('[data-edit-task]').addEventListener('click',function () {
    // Returning to answers also cancels pending copy UI, without clearing the task.
    output.dataset.taskRevision = String(++revision);
    status.textContent = '';
    var goal = form.elements.goal;
    goal.focus({preventScroll:true});
    goal.scrollIntoView({block:'center',behavior:'auto'});
  });
  document.querySelector('[data-download-task]').addEventListener('click',function () {
    if (result.hidden || !output.textContent) return;
    var blob = new Blob([output.textContent],{type:'text/plain;charset=utf-8'});
    var url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = 'dashboard-task.txt'; link.click();
    setTimeout(function () { URL.revokeObjectURL(url); },1000);
    status.textContent = 'Задание скачано. Передайте его помощнику вместе с данными и файлами кита.';
  });
})();
