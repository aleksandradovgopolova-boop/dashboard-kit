/* ============================================================================
   dashboard-kit · docs-sitemap.js
   Карта сайта документации — единственный источник структуры. Из неё
   docs.js строит шапку (пять разделов), боковую панель раздела, лист разделов
   на телефоне, поиск и подвал. Новая страница документации появляется здесь,
   иначе её не найти ни в меню, ни в поиске.

   Адреса прежние: статьи живут в index.html и showcase.html под своими
   якорями, раздел только группирует их. Компоненты раздела «Компоненты»
   приходят из js/docs-index.js (его собирает tools/build-component-pages.py)
   в порядке групп ниже.
   ============================================================================ */
window.dkSiteMap = {
  searchAliases: {
    'plan-fact.html': ['план факт', 'plan fact', 'готовый рецепт', 'быстрая сборка'],
    'component-tile.html': ['КПЭ', 'КПИ', 'KPI', 'ключевой показатель'],
    'component-hero.html': ['главный показатель'],
    'component-chart.html': ['диаграмма', 'динамика', 'графики'],
    'component-bullet-chart.html': ['план факт', 'значение цель'],
    'component-table.html': ['таблицы', 'точные данные']
  },
  sections: [
    { id: 'start', title: 'Начать', groups: [
      { pages: [
        ['Собрать дашборд', 'index.html#start'],
        ['План и факт · готовый рецепт', 'plan-fact.html'],
        ['Как работать с ИИ', 'index.html#workflow'],
        ['Сборка по задаче', 'showcase.html#sborka-po-zadache'],
        ['Рабочие сценарии', 'showcase.html#sdk-extensions']
      ] }
    ] },
    { id: 'examples', title: 'Примеры', groups: [
      { pages: [['Все примеры', 'index.html#examples']] },
      { title: 'Рабочие экраны', pages: [
        ['Мониторинг регионов', 'regions.html'],
        ['Аварии и инциденты', 'accidents.html'],
        ['Календарь работ', 'calendar.html'],
        ['Семейная ипотека', 'family-mortgage.html'],
        ['Сводка показателей', 'dashboard.html'],
        ['Эталон: данные и действия', 'reference-dashboard.html'],
        ['Мобильный дашборд', 'mobile.html'],
        ['Польза ИИ · учебные данные', 'ai-value.html']
      ] }
    ] },
    { id: 'components', title: 'Компоненты', groups: [
      { pages: [
        ['Каталог', 'index.html#catalog'],
        ['Как выбирать и сочетать', 'index.html#patterns']
      ] }
    ], componentGroups: ['Композиция', 'Управление', 'Фильтры', 'Данные', 'Визуализация', 'Обратная связь', 'Утилиты'] },
    { id: 'foundations', title: 'Основы', groups: [
      { title: 'Визуальный язык', pages: [
        ['Основы визуального языка', 'showcase.html#tri-principa'],
        ['Палитра', 'showcase.html#smyslovye'],
        ['Типографика', 'showcase.html#tipografika'],
        ['Иконографика', 'showcase.html#ikonki'],
        ['Структура и сетка', 'showcase.html#setka-i-ustroystva'],
        ['Эффекты', 'showcase.html#effekty'],
        ['Анимации', 'showcase.html#animacii'],
        ['Основа и каркас', 'index.html#foundations']
      ] },
      { title: 'Текст', pages: [
        ['Принципы текста', 'showcase.html#principy-teksta'],
        ['Интерфейсные тексты', 'showcase.html#yazyk-interfeysa'],
        ['Глоссарий', 'showcase.html#glossariy']
      ] },
      { title: 'Качество интерфейса', pages: [
        ['Удобство использования', 'showcase.html#usability'],
        ['Доступность', 'showcase.html#dostupnost'],
        ['UI/UX и эвристики', 'index.html#uiux'],
        ['Визуальные принципы', 'index.html#design-guidance']
      ] }
    ] },
    { id: 'rules', title: 'Правила сборки', groups: [
      { pages: [
        ['Правила экрана', 'index.html#rules'],
        ['Стек и библиотеки', 'index.html#development'],
        ['Контракт и тиражирование', 'index.html#development--scale'],
        ['Подключение и проверка', 'index.html#development--connect']
      ] }
    ] }
  ],
  footer: [
    { title: 'Кит', pages: [['Начать', 'index.html#start'], ['Примеры', 'index.html#examples'], ['Компоненты', 'index.html#catalog']] },
    { title: 'Справочник', pages: [['Основы', 'showcase.html#tri-principa'], ['Правила сборки', 'index.html#rules'], ['Стек и библиотеки', 'index.html#development']] },
    { title: 'Для ИИ', pages: [['Как работать с ИИ', 'index.html#workflow'], ['Подключение MCP', 'docs/mcp.md'], ['Манифест кита', 'kit-manifest.json']] },
    { title: 'Для команды', pages: [['Пульт продукта', 'product-console.html'], ['Решения', 'DECISIONS.md'], ['Выпуски', 'docs/releases.md']] }
  ]
};
