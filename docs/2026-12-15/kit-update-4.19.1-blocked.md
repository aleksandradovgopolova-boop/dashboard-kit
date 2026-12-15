# Обновление AI Ops Kit до 4.19.1 — заблокировано до выпуска

**Статус:** blocked-on-release  
**Дата:** 15.12.2026 (Europe/Moscow)  
**Цель:** доставить в dashboard-kit исправление [ai-ops-kit#1734](https://github.com/aleksandradovgopolova-boop/ai-ops-kit/issues/1734) (безопасная причина отказа `./ai-ops validate`).

## Что уже есть

- Исправление влито в main ai-ops-kit (коммит `5845160`, PR #1736).
- Подготовлен bump **4.19.1** на ветке `cursor/release-1734-child-diag-635c` (коммит bump `36b8298`).
- Тег `v4.19.1` и GitHub Release **ещё нет** — теги ставит только release workflow после merge bump-PR. Локально теги не создавались.

## Почему `./ai-ops update` сейчас не ставит 4.19.1

Проверено из этой ветки без локального исходника кита:

```text
кита рядом нет — беру по адресу из .ai-ops.yaml
ближайший тег канала 'stable' — v4.10.1 (4.10.1), а установлено 4.19.0: это понижение
под канал 'stable' брать нечего — обновление не выполняется
```

Итог: штатный update не находит выпущенный `v4.19.1`. Канал в `.ai-ops.yaml` — `stable`, установленная версия — `4.19.0` (qualification). Понижение до ближайшего stable-тега запрещено.

Локальный прогон update с незатегированным worktree bump (`AI_OPS_HOME=…/release-1734`) предупреждает: «тега v4.19.1 нет» — такую копию в PR дочери не вливаем.

## Что сделать после выпуска

1. Дождаться merge PR `cursor/release-1734-child-diag-635c` и автоматического тега/Release `v4.19.1`.
2. В чистом дереве dashboard-kit: `./ai-ops update` (policy `pr`) → ветка `ai-ops/update-v4.19.1` → PR.
3. После установки: один раз `./ai-ops validate`; при намеренном расхождении managed-файла должны быть код выхода, безопасная причина и число — без сырого вывода.

## Локальное evidence диагностики (#1734)

На одноразовом child с китом 4.19.1 (init `--preset ai-product`, затем правка одного managed-файла):

```text
FAIL  validate_ai_ops_child.py
  код выхода: 1
  Среди причин: установленная managed-копия отличается от источника проверки — 1 файлов.
  Сверьте источники установки и проверки, затем повторите ./ai-ops validate.
```

Юнит-тесты: `tests/unit/test_child_validator_diagnostics.py` — 18 passed (включая реальный subprocess с `managed_release_mismatch`).
