#!/usr/bin/env python3
"""Build the native OpenTGA (one executable, no browser).

    python native/build.py linux      # test build
    python native/build.py windows    # OpenTGA.exe
Needs: pip install ziglang. Libraries are fetched once from GitHub into native/lib (fixed versions).
"""
import pathlib, re, subprocess, sys
H = pathlib.Path(__file__).resolve().parent
ROOT, LIB, GEN = H.parent, H / "lib", H / "gen"
SRC = ROOT / "web" / "src"
LIBS = {"glfw": ("glfw/glfw", "3.4"), "imgui": ("ocornut/imgui", "docking"), "quickjs": ("quickjs-ng/quickjs", "v0.10.1"), "nanovg": ("memononen/nanovg", "master")}


def libs():
    LIB.mkdir(exist_ok=True)
    for d, (repo, ref) in LIBS.items():
        if not (LIB / d).exists():
            subprocess.run(["git", "clone", "-q", "--depth", "1", "-b", ref, f"https://github.com/{repo}", str(LIB / d)], check=True)


def patch(s, a, b):
    assert s.count(a) == 1, (s.count(a), a)
    return s.replace(a, b)


def scripts():
    GEN.mkdir(exist_ok=True)
    rd = lambda n: (SRC / n).read_text(encoding="utf-8")
    engine = "\n".join(rd(n) for n in ["calc.js", "planning.js", "building.js", "site.js", "systems.js", "scheme.js", "station.js"])
    engine += "\nglobalThis.__route = s => { const P = JSON.parse(s), B = P.building, G = buildingGeometry(B), WL = wallLayout(B, G), R = solveNetwork(P), S = buildSystems(P, B, G, WL, R); return JSON.stringify(S); };\n"
    app = rd("app.js").replace("//@@SCHEMEUI@@", rd("schemeui.js")).replace("//@@STATIONUI@@", rd("stationui.js"))
    app = patch(app, "async function saveFile(name, text) {", "async function saveFile(name, text) {\n  { const r = __save(name, text); if (r) toast(t('saved', r)); else if (r === false) toast(t('save_unavail'), 5000); return; }")
    app = patch(app, "const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');", "const IN_CLAUDE = false;")
    app = patch(app, "window.__otga = {", "globalThis.__chart = drawSimChart; globalThis.__flush = () => { clearTimeout(saveT); saveLocal(); }; window.__otga = {")
    # mouse moves without a change need no new drawing
    app = patch(app, "  hover = h;\n  cursorSnap = tool !== 'select' ? snapAt(sx, sy, tool === 'pipe') : null;\n  render();", "  const hk = h ? h.t + (h.id || h.k) : '', same = tool === 'select' && hk === globalThis.__hk && !cursorSnap;\n  globalThis.__hk = hk; hover = h;\n  cursorSnap = tool !== 'select' ? snapAt(sx, sy, tool === 'pipe') : null;\n  if (!same) render();")
    body = re.search(r"<body>(.*)$", rd("head.html"), re.S).group(1)
    import json
    pre = (H / "src" / "route.js").read_text(encoding="utf-8")
    (GEN / "host.js").write_bytes((H / "src" / "host.js").read_bytes())
    (GEN / "engine.js").write_text(engine, encoding="utf-8", newline="\n")
    (GEN / "app.js").write_text("__parse(" + json.dumps(body, ensure_ascii=False) + ", document);\n" + pre + rd("i18n.js") + "\n" + rd("view3d.js") + "\n" + app, encoding="utf-8", newline="\n")
    A = {"js_host": GEN / "host.js", "js_engine": GEN / "engine.js", "js_app": GEN / "app.js", "font_reg": H / "assets/Inter-Regular.otf", "font_semi": H / "assets/Inter-SemiBold.otf", "font_bold": H / "assets/Inter-Bold.otf", "font_sym": H / "assets/DejaVuSans.ttf", "png_icon": H / "assets/icon.png"}
    (GEN / "assets.c").write_text("#include <stddef.h>\n" + "".join(f'const unsigned char {k}[] = {{\n#embed "{v}"\n, 0 }};\nconst size_t {k}_len = sizeof({k}) - 1;\n' for k, v in A.items()))
    (GEN / "assets.h").write_text("extern \"C\" {\n" + "".join(f"extern const unsigned char {k}[]; extern const size_t {k}_len;\n" for k in A) + "}\n")


def build(win):
    out = H / "out" / ("windows" if win else "linux"); obj = out / "obj"; obj.mkdir(parents=True, exist_ok=True)
    zig = [sys.executable, "-m", "ziglang"]
    tgt = ["-target", "x86_64-windows-gnu"] if win else []
    G, I, Q, N = LIB / "glfw", LIB / "imgui", LIB / "quickjs", LIB / "nanovg" / "src"
    inc = [f"-I{p}" for p in (G / "include", G / "deps", I, Q, N, GEN)]
    com = ["-O3", "-DNDEBUG", "-march=x86_64_v2", "-fno-sanitize=undefined", "-fno-strict-aliasing", "-w"] + inc
    plat = ["context", "init", "input", "monitor", "platform", "vulkan", "window", "egl_context", "osmesa_context", "null_init", "null_monitor", "null_window", "null_joystick"]
    plat += ["win32_module", "win32_time", "win32_thread", "win32_init", "win32_joystick", "win32_monitor", "win32_window", "wgl_context"] if win else ["posix_module", "posix_time", "posix_thread", "posix_poll", "linux_joystick", "x11_init", "x11_monitor", "x11_window", "xkb_unicode", "glx_context"]
    cs = [(G / "src" / f"{p}.c", ["-D_GLFW_WIN32", "-DUNICODE", "-D_UNICODE"] if win else ["-D_GLFW_X11", "-D_GNU_SOURCE", "-I/usr/include"]) for p in plat]
    cs += [(Q / f, ["-D_GNU_SOURCE"]) for f in ("quickjs.c", "libregexp.c", "libunicode.c", "cutils.c", "xsum.c")]
    cs += [(N / "nanovg.c", []), (GEN / "assets.c", ["-std=c23"])]
    cpp = [I / f for f in ("imgui.cpp", "imgui_draw.cpp", "imgui_tables.cpp", "imgui_widgets.cpp", "backends/imgui_impl_glfw.cpp", "backends/imgui_impl_opengl3.cpp")] + [H / "src" / "main.cpp"]
    objs, dep = [], max(p.stat().st_mtime for p in GEN.iterdir())
    for f, ex in [(c, e) for c, e in cs] + [(c, ["-std=c++20", "-DGLFW_INCLUDE_NONE"] + ([] if win else ["-I/usr/include"])) for c in cpp]:
        f = pathlib.Path(f); o = obj / (f.stem + ("_cpp" if f.suffix == ".cpp" else "") + ".o"); objs.append(str(o))
        own = f.name in ("main.cpp", "assets.c")
        if o.exists() and o.stat().st_mtime > max(f.stat().st_mtime, dep if own else 0):
            continue
        subprocess.run(zig + ["c++" if f.suffix == ".cpp" else "cc"] + tgt + com + ex + ["-c", str(f), "-o", str(o)], check=True)
    exe = out / ("OpenTGA.exe" if win else "OpenTGA")
    if win:
        rc = obj / "app.rc"; rc.write_text(f'1 ICON "{H / "assets/icon.ico"}"\n#include <windows.h>\n1 VERSIONINFO\nFILEVERSION 2,0,0,0\nPRODUCTVERSION 2,0,0,0\nBEGIN BLOCK "StringFileInfo" BEGIN BLOCK "040704b0" BEGIN VALUE "FileDescription", "OpenTGA" VALUE "ProductName", "OpenTGA" VALUE "CompanyName", "Schoenberger Technologies" VALUE "FileVersion", "2.0.0" VALUE "ProductVersion", "2.0.0" END END BLOCK "VarFileInfo" BEGIN VALUE "Translation", 0x407, 1200 END END\n1 24 "{H / "assets/app.manifest"}"\n')
        subprocess.run(zig + ["rc", "/fo", str(obj / "app.res"), str(rc)], check=True)
        link = tgt + ["-Wl,--subsystem,windows", "-Wl,--stack,33554432", str(obj / "app.res"), "-lopengl32", "-lgdi32", "-luser32", "-lshell32", "-lcomdlg32", "-lole32", "-limm32", "-ldwmapi", "-s"]
    else:
        link = ["-ldl", "-lpthread", "-lm"]
    subprocess.run(zig + ["c++"] + objs + link + ["-o", str(exe)], check=True)
    print(exe, exe.stat().st_size)


if __name__ == "__main__":
    libs(); scripts(); build("windows" in sys.argv[1:])
