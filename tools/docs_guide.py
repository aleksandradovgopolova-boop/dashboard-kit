"""Единый вход в документацию; компоненты берутся из общего генератора."""
from html import escape as e
import manifest_parts as MP
import json
from pathlib import Path

from assembly_rules import render as render_assembly_rules

INITIAL_FRAGMENT = """<script>
// The browser can defer its first :target/scroll until deferred scripts load.
(function () {
  var tone = document.documentElement.getAttribute('data-style') || document.documentElement.getAttribute('data-theme');
  document.querySelectorAll('[data-theme-set]').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.themeSet === tone)); });
  var target = document.getElementById(location.hash.slice(1));
  var section = target && target.closest('section.sc-sec');
  if (section && section.parentElement.id === 'top') {
    section.setAttribute('data-docs-initial', '');
    target.scrollIntoView({block:'start'});
  }
})();
</script>"""

def render(pages, component_render):
 # Общая оболочка документации, единые стили и навигация.
 template = component_render(dict(pages[0], progressive_docs=True))
 start = template.split('  <header class="sc-hero sc-hero--component">')[0]
 start = start.replace('<title>Кнопка · dashboard-kit</title>', '<title>Обзор · dashboard-kit</title>')
 # Static hero illustration; the task form is the only page-specific component.
 start = start.replace('</head>', '''<link rel="stylesheet" href="css/page.overview.css?v=20261229-start">
<script src="js/dk-form.js?v=20261209-fix" defer></script>
<script src="js/docs-overview.js?v=20261230-first-submit" defer></script>
</head>''')
 start = start.replace('tools/component_pages/p1_controls.py', 'tools/docs_guide.py')
 # This task page needs the matching copy handler even with yesterday's docs cache.
 start = start.replace('js/docs.js?v=20261229-progressive', 'js/docs.js?v=20261230-task-paths')
 # Пульт продукта — внутренний инструмент команды: он в подвале (js/docs-sitemap.js), не в шапке.
 rules = render_assembly_rules()
 policy = json.loads((Path(__file__).resolve().parent.parent/'.ai/project/uiux-policy.json').read_text())
 heuristics = ''.join('<tr><td>'+e(h['name'])+'</td><td>'+e(h['requirement'])+'</td></tr>' for h in policy['heuristics'])
 patterns = ''.join('<details class="dk-data-summary" id="pattern-'+e(row['id'])+'"><summary>'+e(row['title'])+'</summary><ul class="sc-list">'+''.join('<li>'+e(x)+'</li>' for x in row['rules'])+'</ul><p>Избегать: '+e(row['example_bad'])+'</p><p>Выбирать: '+e(row['example_good'])+'</p><p>Проверка: '+e(row['review'])+'</p><details class="dk-data-summary"><summary>Критерии ревью реализации</summary><p>'+e(', '.join(row['constitution']))+'</p></details><p>'+ ' · '.join('<a href="component-'+e(slug)+'.html">'+e(next(p['title'] for p in pages if p['slug']==slug))+'</a>' for slug in row['components'])+'</p><p><a href="'+e(row['source'])+'">Материал UPROCK</a></p></details>' for row in policy['patterns'])
 guidance = ''.join('<details class="dk-data-summary"><summary>'+e(row['name'])+'</summary><p>'+e(row['apply'])+'</p><p>'+e(row['boundary'])+'</p><p><a href="'+e(row['source'])+'">Публичное описание TypeUI</a></p></details>' for row in policy.get('design_guidance', []))
 catalog = ''
 # Галерея карточек (02.12.2026) вместо таблицы: значок, название, назначение;
 # бейдж только у нестабильных и необязательных частей — стабильность по умолчанию.
 # Бейдж статуса у каждой карточки (09.12.2026, макеты одобрены владельцем):
 # фильтр каталога и боковая панель опираются на тот же статус.
 def status_key(status): return 'stable' if status == 'стабильный' else 'experimental'
 def status_badge(status):
  stable = status_key(status) == 'stable'
  return '<span class="dk-badge '+('dk-badge--calm' if stable else 'dk-badge--high')+' sc-gallery__status">'+('Стабильный' if stable else 'Эксперимент')+'</span>'
 for group in ['Композиция', 'Управление', 'Фильтры', 'Данные', 'Визуализация', 'Обратная связь', 'Утилиты']:
  cards = ''.join('<li data-status="'+status_key(p['status'])+'"><a class="sc-gallery__card" href="component-'+e(p['slug'])+'.html"><span class="sc-gallery__emoji" aria-hidden="true">'+p.get('emoji','')+'</span><span class="sc-gallery__title">'+e(p['title'])+status_badge(p['status'])+'</span><span class="sc-gallery__purpose">'+p['purpose']+'</span></a></li>' for p in pages if p['group']==group)
  catalog += '<h3>'+e(group)+'</h3><ul class="sc-gallery" role="list">'+cards+'</ul>'
 foundation = ''
 for p in MP.PARTS:
  use = ''.join('<li>'+e(x)+'</li>' for x in p.get('use_when',[]))
  refs = ''.join('<li><a href="'+e(x)+'">'+e(x)+'</a></li>' for x in p.get('docs',[]))
  foundation += '<details class="dk-data-summary" id="foundation-'+e(p['id'])+'"><summary>'+e(p['title'])+'</summary><p>'+e(p['purpose'])+'</p><p>Статус: '+e(p['status'])+'</p><h3>'+e(p['title'])+': когда использовать</h3><ul class="sc-list">'+use+'</ul><h3>'+e(p['title'])+': правила и поведение</h3><ul class="sc-list">'+''.join('<li>'+e(x)+'</li>' for x in p.get('rules',[]))+'</ul><p>Классы: '+', '.join('<code>'+e(x)+'</code>' for x in p.get('owns',[]))+'</p><p>Скрипты: '+e(', '.join(p.get('scripts',[])) or 'не требуются')+'</p><ul class="sc-list">'+refs+'</ul></details>'
 release = json.loads((Path(__file__).resolve().parent.parent/'kit-release.json').read_text())['version']
 stable = sum(1 for p in pages if p['status'] == 'стабильный')
 # Примеры: снимки есть у четырёх экранов (assets/examples), у остальных — карточка без снимка.
 examples = [('regions','Мониторинг регионов','Карта, КПЭ, рейтинг',True),('accidents','Аварии и инциденты','Графики, статусы, таблица',True),('calendar','Календарь работ','Планирование и события',True),('family-mortgage','Семейная ипотека','План и факт по регионам',True),('dashboard','Сводка показателей','КПЭ и динамика',False),('reference-dashboard','Эталон: данные и действия','Сервер, фильтры, действия',False),('mobile','Мобильный дашборд','Экран для телефона',False),('plan-fact','План и факт · готовый рецепт','Фильтры, расчёты и детали из screen-spec',True)]
 def example_card(slug, title, tags, shot, eager=False):
  image = ('<span class="sc-example-card__shot"><img src="assets/examples/'+slug+'-dark.png" data-example-image="'+slug+'" width="640" height="450" alt="" decoding="async"'+('' if eager else ' loading="lazy"')+'></span>') if shot else '<span class="sc-example-card__shot sc-example-card__shot--empty" aria-hidden="true"></span>'
  return '<a class="sc-example-card" href="'+slug+'.html">'+image+'<strong>'+e(title)+'</strong><span>'+e(tags)+'</span></a>'
 home_examples = ''.join(example_card(*x, eager=True) for x in examples[:4])
 all_examples = ''.join(example_card(*x) for x in examples)
 return start + f'''<header class="sc-hero sc-hero--overview">
<div class="sc-overview-intro">
<div class="sc-overview-copy"><p class="sc-hero__o">Кит для дашбордов на HTML, CSS и JavaScript</p><h1>Опишите задачу — получите рабочий дашборд</h1><p class="sc-hero__lead">Готовые компоненты, визуальный язык и правила сборки. ИИ-помощник подбирает части под вашу задачу и собирает экран, который проходит проверки кита.</p>
<div class="sc-overview-actions"><a class="dk-btn dk-btn--lg dk-btn--primary" href="#start">Начать за 3 шага <svg class="dk-i" aria-hidden="true"><use href="#ti-chevron-right"/></svg></a><a class="dk-btn dk-btn--lg" href="#examples">Смотреть примеры</a></div>
<p class="sc-overview-note">Работает с Codex, Claude и другими помощниками · без сборки и npm</p></div>
<div class="sc-overview-art"><img src="assets/examples/regions-dark.png" data-example-image="regions" width="640" height="450" alt="Пример дашборда: мониторинг регионов" fetchpriority="high" decoding="async"></div></div>
<section class="sc-overview-block" aria-labelledby="overview-steps-title"><h2 id="overview-steps-title">Три шага до экрана</h2>
<ol class="sc-overview-steps" aria-label="Как собрать дашборд">
<li><strong>Опишите задачу</strong><span>Кто смотрит экран, какое решение принимает и по каким показателям. Форма соберёт запрос для ИИ-помощника.</span><a href="#start">Составить запрос</a></li>
<li><strong>Передайте данные</strong><span>Таблица, CSV или JSON. Если данных пока нет, помощник предложит структуру и соберёт прототип на учебных значениях.</span><a href="#start--esli-dannyh-poka-net">Если данных нет</a></li>
<li><strong>Примите результат</strong><span>Помощник собирает экран из компонентов кита и называет, что проверено, а что нет.</span><a href="#workflow--kak-prinyat-rezultat">Как принимать</a></li>
</ol></section>
<section class="sc-overview-block" id="overview-examples" aria-labelledby="overview-examples-title"><div class="sc-overview-section-head"><h2 id="overview-examples-title">Примеры дашбордов</h2><a href="#examples">Все {len(examples)} примеров</a></div>
<div class="sc-example-cards">{home_examples}</div></section>
<section class="sc-overview-block" aria-labelledby="overview-inside-title"><h2 id="overview-inside-title">Что внутри кита</h2>
<div class="sc-overview-inside">
<a href="#catalog"><b>{len(pages)}</b><strong>Компонентов</strong><span>Семь групп: от заголовка виджета до карты регионов. У каждого — статус готовности.</span></a>
<a href="showcase.html#tri-principa"><b>2</b><strong>Темы оформления</strong><span>Тёмная и светлая на общих токенах: цвет, шрифт Golos Text, сетка, движение.</span></a>
<a href="#rules"><b>8</b><strong>Правил экрана</strong><span>Задача, сетка, адаптивность, данные, текст, доступность и проверка готовности.</span></a>
<a href="#workflow"><b>ИИ</b><strong>Работа с помощником</strong><span>Codex и Claude находят кит, читают правила и собирают экран по запросу.</span></a>
</div></section>
<div class="sc-overview-status"><div><span>Выпуск</span><strong>{e(release)}</strong></div><div><span>Компоненты</span><strong>{stable} стабильных · {len(pages) - stable} экспериментальных</strong></div><a href="docs/releases.md">Что в выпусках</a></div>
</header>
<section class="sc-sec" id="examples"><h2>Примеры дашбордов</h2><p>Рабочие экраны, собранные из компонентов кита на учебных данных. Откройте пример и посмотрите, как сочетаются показатели, графики, фильтры и состояния.</p><div class="sc-example-cards sc-example-cards--all">{all_examples}</div></section>
<section class="sc-sec" id="start"><h2>Собрать дашборд</h2><p>Посмотрите готовый экран или подготовьте задачу для ИИ-помощника. Выбирать компоненты заранее не нужно.</p>
<div class="sc-overview-actions sc-start-actions"><a class="dk-btn dk-btn--lg dk-btn--primary" href="plan-fact.html">Открыть готовый план и факт <svg class="dk-i" aria-hidden="true"><use href="#ti-chevron-right"/></svg></a><a href="#start--recipe">Повторить сборку по рецепту</a></div>
<p class="dk-hint">В примере — учебные данные, связанные фильтры, график и таблица. Он собран тем же инструментом, который получает помощник.</p>
<h3 id="start--task" tabindex="-1">Подготовить задание помощнику</h3>
<form class="dk-form dk-form--one sc-task-form" id="dashboard-task-form"><div class="dk-form__alarm" hidden></div>
<div class="dk-ff"><label class="dk-label" for="task-goal">Какой ответ нужен <span class="dk-label__req">обязательно</span></label><textarea class="dk-area" id="task-goal" name="goal" required maxlength="4000" placeholder="Хочу видеть выполнение плана продаж по регионам и понимать причины отклонений"></textarea></div>
<div class="dk-ff"><label class="dk-label" for="task-data">Какие данные есть <span class="dk-label__req">обязательно</span></label><textarea class="dk-area" id="task-data" name="data" required maxlength="4000" aria-describedby="task-data-hint" placeholder="CSV с продажами по месяцам и регионам; есть факт, план и категория продукта. Или: данных пока нет"></textarea><p class="dk-hint" id="task-data-hint">Укажите файл, доступный источник или напишите, что данных пока нет. Сам файл приложите в чате с помощником.</p></div>
<details class="dk-data-summary sc-task-options"><summary>Аудитория и ограничения · необязательно</summary><div class="dk-ff"><label class="dk-label" for="task-audience">Кто будет пользоваться</label><div class="dk-field"><input id="task-audience" name="audience" maxlength="500" placeholder="Руководители региональных команд"></div></div>
<div class="dk-ff"><label class="dk-label" for="task-context">Период и ограничения</label><textarea class="dk-area" id="task-context" name="context" maxlength="2000" placeholder="По месяцам за 2026 год. Нужны сравнение с планом, фильтр по региону и работа на телефоне"></textarea></div></details>
<div class="dk-form__foot"><button class="dk-btn dk-btn--primary" type="submit" disabled>Подготовить запрос <svg class="dk-i" aria-hidden="true"><use href="#ti-chevron-right"/></svg></button></div><p class="sc-overview-note" role="status" data-task-loading>Загружается подготовка запроса…</p></form>
<div class="sc-task-result" data-task-result hidden><h3 tabindex="-1" data-task-result-title>Задание готово</h3><div class="sc-overview-actions"><button class="dk-btn dk-btn--primary" type="button" data-copy-task>Скопировать запрос</button><button class="dk-btn dk-btn--ghost" type="button" data-edit-task>Изменить задание</button><button class="dk-btn" type="button" data-download-task>Скачать задание .txt <svg class="dk-i" aria-hidden="true"><use href="#ti-download"/></svg></button></div><p class="sc-copy-status" role="status" aria-live="polite" data-copy-task-status></p><p>Вставьте запрос в Codex, Claude Code или другого помощника с доступом к dashboard-kit и приложите свои данные. На этой странице создаётся задание; дашборд собирает помощник.</p><details class="dk-data-summary"><summary>Посмотреть полный запрос</summary><pre class="sc-code"><code id="dashboard-task-prompt"></code></pre></details></div>
<details class="dk-data-summary sc-start-recipe" id="start--recipe"><summary>Повторить готовый рецепт без ИИ</summary><p>В папке dashboard-kit выполните команды ниже. Получите отдельную страницу с теми же данными и возможностями, что в <a href="plan-fact.html">готовом примере</a>. Каталог результата должен быть новым.</p><pre class="sc-code"><code>python3 tools/build-screen.py examples/spec/plan-fact.json --out /tmp/my-dashboard
python3 -m http.server 8780 --directory /tmp/my-dashboard</code></pre><p>Откройте <code>http://localhost:8780</code>. Для другой задачи помощник адаптирует описание и данные. Этот рецепт поддерживает локальный план/факт, а не произвольный экран.</p><p><a href="https://github.com/aleksandradovgopolova-boop/dashboard-kit/blob/main/examples/spec/plan-fact.json">Шаблон JSON в репозитории</a> · <a href="docs/screen-spec.md">Контракт и ограничения сборщика</a></p></details>
<h3>Если данных пока нет</h3><p>Так и напишите в поле данных. Помощник предложит структуру и сможет собрать прототип на явно обозначенных примерах. Реальный источник подключается следующим шагом.</p>
<h3>Уточняйте результат обычными словами</h3><p>Например: «Покажи сравнение с прошлым месяцем», «Добавь детализацию по регионам» или «Главное здесь — причины отклонений».</p></section>
<section class="sc-sec" id="development"><h2>Стек и библиотеки</h2><p>Dashboard-kit — собственная библиотека интерфейса на HTML, CSS и JavaScript. HTML задаёт структуру, CSS — оформление и адаптацию, JavaScript — действия, состояние и обновление данных. React, Vue, Angular и Bootstrap в текущем ките не используются.</p>
<h3>Нужно ли менять стек</h3><p>Текущий кит остаётся на HTML, CSS и JavaScript: его можно использовать для самостоятельных дашбордов и подключать к приложению. React или Vue имеет смысл выбирать на уровне конкретного продукта, если этого требует его архитектура. Для встраивания нужно проверить адаптер, обновление данных и освобождение ресурсов — сама смена фреймворка эти задачи не решает.</p><h3>Что своё, а что готовое</h3><div class="dk-tablewrap"><table class="dk-table sc-api"><thead><tr><th scope="col">Часть</th><th scope="col">Реализация</th><th scope="col">За что отвечает</th></tr></thead><tbody>
<tr><td>Компоненты и токены</td><td>Собственный код dashboard-kit</td><td>Кнопки, таблицы, фильтры, виджеты, темы, отступы и состояния.</td></tr>
<tr><td>Графики и географическая карта</td><td>Apache ECharts · локальная сборка</td><td>Рисует графики; обёртки кита задают темы, форматирование и поведение.</td></tr>
<tr><td>Выбор даты и периода</td><td>Air Datepicker</td><td>Календарь внутри выбора периода. Календарь работ — отдельный компонент кита.</td></tr>
<tr><td>Иконки</td><td>Tabler Icons</td><td>SVG-значки, собранные в локальный спрайт.</td></tr>
<tr><td>Шрифт</td><td>Golos Text</td><td>Локальные файлы шрифта для русского и латинского текста.</td></tr>
</tbody></table></div><p>Зависимости лежат в <code>vendor/</code>, их лицензии — в <code>vendor/licenses/</code>. Браузеру не нужно скачивать их с внешнего CDN. VKUI и другие дизайн-системы, упомянутые в материалах, — ориентиры документации, а не подключённые UI-библиотеки.</p>
<h3>Граница ответственности</h3><p>Кит отвечает за интерфейс. Приложение подключает API, авторизацию, права доступа, расчёт метрик и сохранение данных. Экспорт и сохранённые виды используют доступные приложению данные; серверное хранение подключается отдельно.</p>
<h3 id="development--connect">Подключение и проверка</h3><ol class="sc-list"><li>Найти нужные части: <code>python3 tools/kit.py list</code>, затем <code>python3 tools/kit.py show table chart</code>.</li><li>Получить теги подключения: <code>python3 tools/kit.py head table chart</code>. Тема подключается первой; <code>dk-util</code> — до остальных компонентов. Стили: primitives → semantic → components.</li><li>Взять пример со страницы компонента и подключить свои данные. Строки экранировать через <code>dkEsc</code>, числа форматировать через <code>dkFmt</code>.</li><li>Открыть через локальный сервер: <code>python3 tools/preview.py --port 8771</code>. Для карты и загрузки данных нужен HTTP.</li><li>Запустить <code>python3 tools/check.py --fast</code>; базовую проверку с Chrome — <code>python3 tools/check.py</code>. Полная проверка — <code>python3 tools/test.py</code> с Node.js 22+ и Chrome.</li></ol>
<h3>Что означает «без сборки»</h3><p>Страница запускается из готовых HTML/CSS/JS-файлов. Python и Node.js нужны сопровождающим кит для генерации документации, проверки и обновления ресурсов; это не зависимости страницы в браузере.</p>
<h3 id="development--scale">Контракт и тиражирование</h3><p>Целевой масштаб — десятки тысяч строк и больше, отдельные сайты и встраивание в ИИ-среду, анализ и рабочие действия. Сервер фильтрует и считает весь срез, браузер получает готовые агрегаты и одну страницу таблицы. Переключение страницы не меняет смысл KPI и графика.</p><p><a href="reference-dashboard.html">Эталон «Работа служб» ↗</a> · <a href="docs/dashboard-data.md">Контракт данных и API</a> · <a href="docs/reference-server.md">Учебный сервер</a> · <a href="docs/releases.md">Версии и откат</a></p><p>Эталон использует вымышленные данные. Новый слой экспериментальный: до выпуска обязательны сквозная браузерная проверка, реальный источник и проверка прав и команд в приложении. Учебное поручение не создаёт рабочую задачу.</p><h3>Как оценивать готовность</h3><p>Проверяйте статус компонента, ограничения API и реальные сценарии: данные, клавиатуру, темы, размеры экрана, ошибку и восстановление. Статус «экспериментальный» требует отдельной проверки перед использованием. Текущие ограничения и технический долг описаны в <a href="REVIEW.md">REVIEW</a> и <a href="HANDOFF.md">HANDOFF</a>.</p></section>
<section class="sc-sec" id="rules"><h2>Правила экрана</h2>{rules}</section>
<section class="sc-sec" id="uiux"><h2>UI/UX и эвристики</h2><p>Основной ответ сразу; детали по задаче. Система берёт на себя проверку ввода, форматирование и сохранение контекста. Одинаковые действия сохраняют названия и поведение между экранами.</p><p>Политика: <a href="UIUX.md">правила, кнопки, состояния и способы проверки</a>. Ниже — критерии проверки интерфейса. Подробный технический реестр предназначен для ревью реализации.</p><div class="dk-tablewrap"><table class="dk-table sc-api"><thead><tr><th scope="col">Эвристика</th><th scope="col">Применение в ките</th></tr></thead><tbody>{heuristics}</tbody></table></div><p>Кнопки: приоритет по задаче, понятный результат, квадратные кнопки-значки, объяснимая недоступность и обратная связь. См. <a href="component-button.html">Кнопка</a> и <a href="component-field.html">Поле и форма</a>.</p></section>
<section class="sc-sec" id="patterns"><h2>Как выбирать и сочетать компоненты</h2><p>Начните с задачи: что человек выбирает, сравнивает или уточняет. В каждом разделе — подходящие компоненты, частые ошибки и способ проверить результат.</p>{patterns}</section>
<section class="sc-sec" id="design-guidance"><h2>Визуальные принципы</h2><p>Иерархия, ритм, контраст и состояния помогают читать данные и находить действия. Ниже — способы применить эти принципы в существующей системе токенов.</p>{guidance}</section>
<section class="sc-sec" id="catalog"><h2>Компоненты</h2><p>{len(pages)} компонентов, сгруппированных по задаче. Стабильные можно брать в рабочие экраны; у экспериментальных API ещё может измениться. На каждой странице есть пример, критерии выбора, состояния и код.</p><div class="dk-seg sc-catalog-filter" role="group" aria-label="Статус компонентов"><button type="button" data-status="all" aria-pressed="true">Все · {len(pages)}</button><button type="button" data-status="stable" aria-pressed="false">Стабильные · {stable}</button><button type="button" data-status="experimental" aria-pressed="false">Экспериментальные · {len(pages) - stable}</button></div>{catalog}</section>
<section class="sc-sec" id="foundations"><h2>Основа и каркас</h2><p>Сетка, типографика, иконки и каркас объединяют компоненты в один интерфейс. Здесь — назначение каждой части и ссылки на правила подключения.</p>{foundation}</section>
<section class="sc-sec" id="workflow"><h2>Как работать с ИИ</h2><p>Один сценарий для менеджера, аналитика, дизайнера и разработчика: вы задаёте цель и уточняете результат, помощник использует кит для реализации.</p>
<h3>Что передать</h3><p>Достаточно описать нужный результат и предоставить доступные данные. Если важны аудитория, период, определения показателей или ограничения, добавьте их. Помощник уточнит то, без чего нельзя корректно продолжить.</p>
<h3>Что делает помощник</h3><p>Изучает данные и правила кита, предлагает понятную структуру экрана, выбирает компоненты, подключает расчёты и взаимодействия. Проверяет результат и сообщает о недостающих данных, доступах и непроверенных сценариях.</p>
<h3>Как принять результат</h3><ul class="sc-list"><li>Дашборд отвечает на ваш исходный вопрос.</li><li>Показатели понятны и сходятся с источником; примеры не выданы за реальные данные.</li><li>Фильтры обновляют весь связанный срез, а детализация помогает объяснить результат.</li><li>Помощник показал рабочий экран и назвал ограничения проверки.</li></ul>
<h3>Когда нужен справочник</h3><p>Компоненты, API и правила доступны для помощника и для тех, кто хочет углубиться в детали. Читать их перед постановкой задачи не обязательно.</p><p><a href="#catalog">Компоненты ↗</a> · <a href="#development">Техническое подключение ↗</a> · <a href="#rules">Правила сборки ↗</a></p></section>
</div></div>{INITIAL_FRAGMENT}</body></html>'''
