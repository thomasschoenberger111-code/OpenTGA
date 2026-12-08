"""The web app (JavaScript) and the Python core must give the same results.

Runs web/test/solve_cli.js with Node; skipped when Node is not installed.
"""

import json
import pathlib
import shutil
import subprocess

import pytest

from coplaner.calc import solve_heating_tree
from coplaner.io import demo_project, save_project

ROOT = pathlib.Path(__file__).resolve().parent.parent
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="Node.js not installed")


def _js(path):
    out = subprocess.run([NODE, str(ROOT / "web" / "test" / "solve_cli.js"), str(path)],
                         check=True, capture_output=True, text=True).stdout
    return json.loads(out)


@pytest.mark.parametrize("material", ["copper", "steel", "mlcp"])
def test_same_results_as_web_app(tmp_path, material):
    p = demo_project()
    for s in p.network.segments.values():
        s.material = material
    p.extra["criteria"] = {"v_max": 0.6, "r_max": 120, "min_d_inner_mm": 12,
                           "zeta": {"elbow_90": 1.2, "elbow_45": 0.5, "tee_through": 0.5, "tee_branch": 1.5}}
    f = tmp_path / "p.json"
    save_project(p, str(f))
    js = _js(f)
    py = solve_heating_tree(p, apply_sizes=False)
    assert js["ok"] and js["index"] == py.index_terminal
    assert js["pump_pa"] == pytest.approx(py.pump_dp_pa, rel=1e-9)
    for sid, r in py.segments.items():
        assert js["segments"][sid]["size"] == r.size
        assert js["segments"][sid]["dp"] == pytest.approx(r.dp_total, rel=1e-9)
        assert js["segments"][sid]["zeta"] == pytest.approx(r.zeta_sum)
    for tid, t in py.terminals.items():
        assert js["terminals"][tid]["excess_pa"] == pytest.approx(t.excess_pa, rel=1e-9, abs=1e-6)
