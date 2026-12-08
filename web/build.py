"""Build the single-file web app: web/src/* -> Co-Planer.html (repository root).

    python web/build.py           # write Co-Planer.html
    python web/build.py --check   # fail if Co-Planer.html is out of date (used in CI)
"""

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "web" / "src"
OUT = ROOT / "Co-Planer.html"
SCRIPTS = ["calc.js", "planning.js", "building.js", "site.js", "systems.js", "i18n.js", "view3d.js", "app.js"]  # order matters


def build() -> str:
    parts = [(SRC / "head.html").read_text(encoding="utf-8"), "<script>\n"]
    for name in SCRIPTS:
        parts.append((SRC / name).read_text(encoding="utf-8"))
    parts.append("</script>\n</body>\n</html>\n")
    return "".join(parts)


def main() -> int:
    html = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != html:
            print("Co-Planer.html is out of date: run `python web/build.py` and commit the result.")
            return 1
        print("Co-Planer.html is up to date.")
        return 0
    OUT.write_text(html, encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT)} ({len(html.encode('utf-8')):,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
