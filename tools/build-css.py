"""Собирает css/components.css из частей css-src/components/*.css.

Части лежат в порядке каскада: имя начинается с номера, сборка — простая
склейка по имени файла, без обработки. Поэтому результат побайтно равен
исходному файлу до разбиения, и поведение страниц от разбиения не меняется.
Поздние уточнения в конце (служебное, стекло, детали) перекрывают ранние
правила — их нельзя переносить к «своему» компоненту, не проверив каскад.

Править части, затем:  python3 tools/build-css.py
Проверка сборки:        python3 tools/build-css.py --check   (её зовёт check.py)
Потребители подключают по-прежнему css/components.css.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "css-src" / "components"
OUT = ROOT / "css" / "components.css"


def build() -> str:
    parts = sorted(SRC.glob("*.css"))
    if not parts:
        raise SystemExit(f"нет частей в {SRC.relative_to(ROOT)}")
    return "".join(p.read_text("utf-8") for p in parts)


def main() -> int:
    text = build()
    if "--check" in sys.argv:
        if OUT.read_text("utf-8") != text:
            print("css/components.css разошёлся с css-src/components/ — правь части и собери: python3 tools/build-css.py")
            return 1
        print("css/components.css совпадает со сборкой частей")
        return 0
    OUT.write_text(text, "utf-8")
    print("собрано:", OUT.relative_to(ROOT), "из", len(sorted(SRC.glob('*.css'))), "частей")
    return 0


if __name__ == "__main__":
    sys.exit(main())
