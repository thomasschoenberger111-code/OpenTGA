"""Build the single-file web app: web/src/* -> OpenTGA.html (repository root).

    python web/build.py           # write OpenTGA.html
    python web/build.py --check   # fail if OpenTGA.html is out of date (used in CI)
"""

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "web" / "src"
OUT = ROOT / "OpenTGA.html"
SCRIPTS = ["calc.js", "planning.js", "building.js", "site.js", "vent.js", "heat.js", "partsdata.js", "parts.js", "tgacore.js", "systems.js", "scheme.js", "station.js", "i18n.js", "view3d.js", "app.js"]  # order matters


def build() -> str:
    ifc = "".join(f'<script type="text/plain" id="{i}">{(ROOT / "web" / "ifc" / f).read_text(encoding="ascii").strip()}</script>\n' for i, f in (("ifcjs", "reader.b64"), ("ifcwasm", "wasm.b64")))
    parts = [(SRC / "head.html").read_text(encoding="utf-8"), ifc, "<script>\n"]
    for name in SCRIPTS:
        src = (SRC / name).read_text(encoding="utf-8")
        if name == "app.js":  # the schematics editor lives inside the app's block scope
            assert "//@@SCHEMEUI@@" in src
            src = src.replace("//@@SCHEMEUI@@", (SRC / "schemeui.js").read_text(encoding="utf-8"))
            src = src.replace("//@@VENTUI@@", (SRC / "ventui.js").read_text(encoding="utf-8"))
            src = src.replace("//@@ARCHUI@@", (SRC / "archui.js").read_text(encoding="utf-8"))
            src = src.replace("//@@EXISTUI@@", (SRC / "existui.js").read_text(encoding="utf-8"))
            src = src.replace("//@@HEATUI@@", (SRC / "heatui.js").read_text(encoding="utf-8"))
            src = src.replace("//@@CHECKUI@@", (SRC / "checkui.js").read_text(encoding="utf-8"))
            src = src.replace("//@@STATIONUI@@", (SRC / "stationui.js").read_text(encoding="utf-8"))
        parts.append(src)
    parts.append("</script>\n</body>\n</html>\n")
    return "".join(parts)


def main() -> int:
    html = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != html:
            print("OpenTGA.html is out of date: run `python web/build.py` and commit the result.")
            return 1
        print("OpenTGA.html is up to date.")
        return 0
    OUT.write_text(html, encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT)} ({len(html.encode('utf-8')):,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
