"""Аудит экспериментальных частей кита по критериям docs/stability.md.

Печатает таблицу: для каждой экспериментальной части — какие автоматические
критерии выполнены по коду. Пятый критерий (реальное использование) знает
только владелец: он записывается в docs/stability.md вручную.

    python3 tools/stability-audit.py            # таблица в Markdown
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Главная функция части: по ней ищем применение и проверки.
MAIN_FN = {
    "tooltip": "dkTooltip", "heatmap": "dkHeatmap", "bullet-chart": "dkBullet",
    "period-comparison": "dkPeriodComparison", "timeline-annotations": "dkTimelineAnnotations",
    "fullscreen": "dkFullscreen", "export": "dkExport", "density-controls": "dkDensity",
    "tree-select": "dkTreeSelect", "saved-views": "dkSavedViews", "layout-editor": "dkLayoutEditor",
    "popover": "dkPopover", "screen": "dkScreen", "named-metrics": "dkMetrics",
    "dashboard-data": "dkDashboard",
}
# Рабочие примеры: всё, что не документация и не служебные страницы.
NOT_EXAMPLES = {"index.html", "showcase.html", "embed.html", "grid.html", "kit2-preview.html",
                "product-console.html"}
A11Y_DASHBOARDS = None  # читается из tools/check-a11y.mjs


def example_sources() -> dict:
    """Пример → его разметка и собственные скрипты (js/<имя примера>*.js)."""
    out = {}
    for html in sorted(ROOT.glob("*.html")):
        if html.name.startswith("component-") or html.name in NOT_EXAMPLES:
            continue
        text = html.read_text("utf-8")
        for src in re.findall(r'<script src="(js/[^"?]+)', text):
            name = Path(src).name
            if not name.startswith("dk-") and (ROOT / src).exists():
                text += (ROOT / src).read_text("utf-8")
        out[html.name] = text
    return out


def tests_text() -> str:
    return "".join(p.read_text("utf-8") for p in sorted((ROOT / "tools").glob("check-*.mjs")))


def a11y_pages() -> list:
    text = (ROOT / "tools" / "check-a11y.mjs").read_text("utf-8")
    m = re.search(r"const DASHBOARDS = \[([^\]]*)\]", text)
    return re.findall(r"'([^']+)'", m.group(1)) if m else []


def audit() -> list:
    manifest = json.loads((ROOT / "kit-manifest.json").read_text("utf-8"))
    examples, tests, a11y = example_sources(), tests_text(), a11y_pages()
    rows = []
    for p in manifest["parts"]:
        if p["status"] != "экспериментальный":
            continue
        fn = MAIN_FN.get(p["id"])
        docs = [d for d in p.get("docs", []) if (ROOT / d.split("#")[0]).exists()]
        used = sorted(n for n, t in examples.items() if fn and re.search(r"\b" + fn + r"\b", t))
        tested = bool(fn and re.search(r"\b" + fn + r"\b", tests))
        rows.append({
            "id": p["id"], "title": p["title"], "fn": fn or "—",
            "k1": bool(docs), "k2": used, "k3": tested,
            "k4": sorted(set(used) & set(a11y)),
        })
    return rows


def main() -> int:
    rows = audit()
    yes = lambda b: "да" if b else "нет"
    print("| Часть | Функция | К1 контракт | К2 в примерах | К3 браузерная проверка | К4 доступность |")
    print("|---|---|---|---|---|---|")
    for r in rows:
        print(f"| {r['title']} | `{r['fn']}` | {yes(r['k1'])} | {', '.join(r['k2']) or 'нет'} | "
              f"{yes(r['k3'])} | {', '.join(r['k4']) or 'нет'} |")
    ready = [r["title"] for r in rows if r["k1"] and r["k2"] and r["k3"] and r["k4"]]
    print(f"\nК1–К4 выполнены: {len(ready)} из {len(rows)}" + (": " + ", ".join(ready) if ready else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
