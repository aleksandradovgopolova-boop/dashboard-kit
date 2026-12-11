# Загрузка файла

Принимает файл выгрузки: перетаскивание или выбор с диска, проверка формата и размера, повтор после ошибки.

## Когда использовать

- Нужно загрузить выгрузку или файл настроек в форме настройки дашборда.
- Важны формат, лимит размера и понятная ошибка с возможностью повторить.

## Когда выбрать другое

- Выбор значения из справочника — Фильтр.
- Текстовая вставка без файла — Поле или textarea.

## Контент: так

- Ошибка говорит, что сделать: формат или размер.
- После ошибки зона снова принимает файл.
- Имя и размер выбранного файла видны до отправки формы.

## Контент: не так

- «Ошибка загрузки» без причины.
- Только drag-and-drop без кнопки и клавиатуры.

## Доступность

- Клавиатура. Enter/Space на зоне открывает выбор файла; кнопки «Выбрать» и «Другой файл» — обычные кнопки.
- Ошибка. aria-invalid на input и видимый dk-err.
- Группа. role="group" и подпись через aria-labelledby.

## Пример

Перетащите CSV или JSON до 1 МБ или нажмите «Выбрать файл». Неверный формат или размер покажут ошибку; после этого можно выбрать другой файл.

## Структура

- **Зона** — dk-dropzone — пунктирная область; tabindex="0" для клавиатуры.
- **Скрытый input** — dk-dropzone__input type="file" — нативный выбор; accept задаёт форматы.
- **Ошибка** — dk-err под зоной; зона получает data-invalid.

## Состояния

Пусто Перетащите файл Выбрать С файлом regions-2026-11.csv 124 КБ Другой файл Ошибка Перетащите файл Поддерживаются только .csv, .json

## Варианты

- `data-accept` — На .dk-dropzone Список расширений и MIME через запятую.
- `data-max-bytes` — На .dk-dropzone Лимит размера в байтах.
- `dk-file-accept / dk-file-reject` — события После проверки формата и размера.

## Размеры

Кнопка «Выбрать файл» — dk-btn--sm (не меньше 44 px по высоте на телефоне вместе с отступами зоны).

## Код

```html
<div class="dk-ff">
  <label class="dk-label" id="upload-label">Выгрузка KPI</label>
  <div class="dk-dropzone" data-dk-file data-accept=".csv,.json" data-max-bytes="1048576" tabindex="0" role="group" aria-labelledby="upload-label">
    <input class="dk-dropzone__input" id="upload" name="upload" type="file" accept=".csv,.json">
    <div class="dk-dropzone__body">
      <p class="dk-dropzone__title">Перетащите файл сюда</p>
      <button type="button" class="dk-btn dk-btn--sm dk-dropzone__pick">Выбрать файл</button>
    </div>
    <div class="dk-dropzone__file">
      <span class="dk-dropzone__name"></span>
      <span class="dk-dropzone__size"></span>
      <button type="button" class="dk-btn dk-btn--sm dk-dropzone__clear">Другой файл</button>
    </div>
  </div>
  <div class="dk-err" hidden></div>
</div>
<script>
  dkFile.init(document);
  document.querySelector('.dk-dropzone').addEventListener('dk-file-accept', function (e) {
    // e.detail.file — проверенный File
  });
</script>
```

## Параметры

- `dkFile.init(scope)` (функция): Подключить зоны загрузки.
- `dk-file-accept` (событие): Файл прошёл проверку.
- `dk-file-reject` (событие): detail.reason — текст для пользователя.
- `data-accept, data-max-bytes` (атрибуты): Правила проверки на .dk-dropzone.

## С чем сочетать

- [Поле и форма](component-field.html) — форма вокруг загрузки
- [Пустой результат](component-empty.html) — если файл пустой после разбора
