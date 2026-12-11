# Состав dashboard-kit: сверка с VKUI

Дата: 6 октября 2026. Источник каталога: https://vkui.io/components/counter/ (навигация содержит список компонентов); отдельно изучены Avatar и Chip.

Сравнение по пользовательским задачам, а не по числу React-компонентов. dashboard-kit остаётся статическим HTML/CSS/JS.

| Задача / VKUI | В dashboard-kit | Пробел / действие |
|---|---|---|
| Avatar, UsersStack | dk-avatar, dk-avatars | Были спрятаны в странице бейджа. Добавлена отдельная страница «Аватар», фото/инициалы/группа |
| Chip | dk-fchip, dk-chipbar | Добавлена отдельная страница «Чип» с удалением и клавиатурным фокусом |
| Counter | dk-counter | Добавлен отдельный числовой индикатор, S/M, обычный/приглушённый/ошибка |
| ChipsInput, ChipsSelect | dkChipsInput, dkChipsSelect | Уже есть самостоятельные страницы; это ввод/выбор набора, а не один Chip |
| Badge, ContentBadge, InfoRow | dk-badge, dk-row | Есть, требуется ясное разделение счётчика, метки и статуса |
| Button, IconButton, ToolButton | dk-btn, dk-iconbtn | Есть |
| Checkbox, Radio, Switch | Страница check | Есть |
| Input, Textarea, FormItem, FormStatus | Страница field | Есть |
| Select, CustomSelect, NativeSelect | dkSelect | Есть управляемый фильтр; отдельное нативное поле выбора не выделено |
| Slider | dk-slider, component-slider | Числовой диапазон: min/max/step, output, dk-slider.js |
| File, DropZone | dk-dropzone, component-file | Загрузка: accept, лимит размера, drag-and-drop, dk-file.js |
| Calendar, CalendarRange, DateInput | Период с Air Datepicker | Покрывает фильтр по дате; самостоятельный ввод даты в форме не выделен |
| Tabs, SegmentedControl, Pagination | tabs, segment, pager | Есть |
| Accordion | dk-fold | Добавлена самостоятельная страница «Аккордеон»: независимые разделы, open/name, клавиатура |
| Progress | dk-progress | Отдельная страница «Прогресс» в каталоге |
| Skeleton, Spinner | Состояния empty | Страница «Загрузка»; пусто и ошибка — отдельно |
| Snackbar, Alert | banner / modal | Есть уведомление и подтверждение; не все варианты VKUI нужны |
| Tooltip | Popover только стили | Нет завершённого доступного поведения подсказки; приоритет |
| Popover, ActionSheet | Popover только стили | Нет завершённого общего контроллера размещения, закрытия и фокуса; приоритет |
| ModalPage, ModalCard | dkModal | Есть; не нужны отдельные компоненты для каждого вида контейнера |
| Cell, SimpleCell, RichCell | list, list-cell, table | Рецепт интерактивной строки — страница «Интерактивная строка» |
| Image, Gallery | Нет | Изображение в аватаре есть; общий контейнер изображения и галерея — отдельный пробел, ниже приоритет |
| Card, ContentCard | dk-widget, dk-tile | Есть контейнеры и KPI; карточка произвольного контента — рецепт |
| PullToRefresh, Touch | dkTouch | Pointer Events реализованы; PullToRefresh остаётся отдельным сценарием |
| Layout, Spacing, Typography | Сетка, токены и типографика | Есть; React-провайдеры VKUI не переносим в статический кит |

## Следующий порядок реализации

1. Общий popover/tooltip: размещение, Escape, внешний клик, фокус, обе темы.
3. Документированные строки с аватаром и счётчиком, отдельные страницы прогресса и загрузки.
4. Изображения и галерея — по конкретной задаче продукта.

Это исследование каталога и трёх атомов, а не аудит всех состояний каждого компонента VKUI. Не считать остальные пробелы реализованными.

Изучены также https://vkui.io/components/accordion/ и https://vkui.io/components/banner/. Баннеры в ките уже есть: ошибка, предупреждение, штатное состояние, сообщение с закрытием; примеры приведены к нейтральному контексту данных и отчётов.

## Перенесённые практики VKUI

- Avatar: до двух инициалов, размер текста по размеру аватара, сохранение пропорций фото, группа с отдельным «ещё N». Градиенты не переносим в рабочий дашборд.
- Counter: числовое содержимое, два размера, контраст внутри основной кнопки, точное доступное число для 99+.
- Chip: различаем обычный, второстепенный, только чтение и недоступное удаление; текст доступного имени удаления включает значение чипа.
- Accordion: цель раскрытия — весь заголовок, стрелка справа, независимые разделы или группа с одним открытым; нативная клавиатура.
- Banner: короткий заголовок и подзаголовок, необязательное действие/закрытие; важный сбой нельзя скрыть как необязательное сообщение.

Визуальная адаптация использует существующие нейтральные поверхности, единые размеры контролов, контурные иконки и отсутствие теней. Источники: страницы Avatar, Counter, Chip, Accordion и Banner VKUI, приведённые выше.

## Реализованные утилиты и продолжение

Добавлены AdaptiveIconRenderer, CustomScrollView, OnboardingTooltip, PopoutWrapper, ScrollArrow, Touch, FocusTrap, Flex, CardScroll и CardGrid в статической архитектуре кита. Пошаговые подсказки не заменяют общий Tooltip/Popover.

[#23](https://github.com/aleksandradovgopolova-boop/dashboard-kit/issues/23) закрывается страницами component-slider и component-file. Оставшиеся задачи: [исследование MCP #25](https://github.com/aleksandradovgopolova-boop/dashboard-kit/issues/25).
