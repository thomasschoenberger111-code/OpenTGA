"""Command line: python -m coplaner demo [--out DIR]  |  calc FILE.json"""

from __future__ import annotations

import argparse
import os
import sys

from .calc import solve_heating_tree
from .io import demo_project, load_project, save_project, text_report, write_dxf


def _run(project, out_dir: str | None) -> None:
    res = solve_heating_tree(project)
    print(text_report(project, res))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        save_project(project, os.path.join(out_dir, "project.json"))
        labels = {s.id: f"{s.size}  {s.flow_lh:.0f} l/h" for s in res.segments.values()}
        write_dxf(project.network, os.path.join(out_dir, "plan.dxf"), labels)
        with open(os.path.join(out_dir, "report.txt"), "w", encoding="utf-8") as fh:
            fh.write(text_report(project, res) + "\n")
        print(f"\nWritten to {out_dir}/: project.json, plan.dxf, report.txt")


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="coplaner")
    sub = p.add_subparsers(dest="cmd", required=True)
    d = sub.add_parser("demo", help="run the built-in demo network")
    d.add_argument("--out", help="directory for project.json / plan.dxf / report.txt")
    c = sub.add_parser("calc", help="calculate a project file")
    c.add_argument("file")
    c.add_argument("--out")
    a = p.parse_args(argv)
    if a.cmd == "demo":
        _run(demo_project(), a.out)
    else:
        _run(load_project(a.file), a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
