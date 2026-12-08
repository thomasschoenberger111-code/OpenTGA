import json

from coplaner.calc import solve_heating_tree
from coplaner.core import Project
from coplaner.io import demo_project, load_project, save_project, text_report, write_dxf
from coplaner.io.dxf import read_pairs


def test_json_roundtrip(tmp_path):
    p = demo_project()
    solve_heating_tree(p)
    f = tmp_path / "p.json"
    save_project(p, str(f))
    q = load_project(str(f))
    assert q.to_dict() == p.to_dict()
    # recalculation gives identical results
    a, b = solve_heating_tree(p), solve_heating_tree(q)
    assert a.pump_dp_pa == b.pump_dp_pa


def test_web_app_keys_survive_round_trip(tmp_path):
    d = demo_project().to_dict()
    d["criteria"] = {"v_max": 0.5}
    d["underlay"] = {"name": "plan.dxf", "polys": [[0, 0, 1000, 0]]}
    d["network"]["nodes"][0]["unknown_future_key"] = 1
    p = Project.from_dict(d)
    assert p.criteria["v_max"] == 0.5
    f = tmp_path / "p.json"
    save_project(p, str(f))
    back = json.loads(f.read_text(encoding="utf-8"))
    assert back["underlay"]["name"] == "plan.dxf" and back["criteria"] == {"v_max": 0.5}


def test_criteria_from_file_are_used():
    p = demo_project()
    loose = solve_heating_tree(p, apply_sizes=False)
    p.extra["criteria"] = {"v_max": 0.2, "r_max": 30}
    strict = solve_heating_tree(p, apply_sizes=False)
    assert strict.segments["P1"].d_inner_mm > loose.segments["P1"].d_inner_mm


def test_newer_schema_is_rejected(tmp_path):
    import pytest
    from coplaner.core import ModelError
    d = demo_project().to_dict()
    d["schema_version"] = 999
    with pytest.raises(ModelError):
        Project.from_dict(d)


def test_dxf_structure(tmp_path):
    p = demo_project()
    res = solve_heating_tree(p)
    f = tmp_path / "plan.dxf"
    write_dxf(p.network, str(f), {s.id: s.size for s in res.segments.values()})
    pairs = read_pairs(str(f))
    codes = [v for c, v in pairs if c == 0]
    assert codes[0] == "SECTION" and codes[-1] == "EOF"
    assert codes.count("SECTION") == codes.count("ENDSEC") == 3
    assert codes.count("LINE") == len(p.network.segments)
    assert codes.count("TABLE") == codes.count("ENDTAB") == 2
    # declared layer count matches LAYER entries inside the table
    declared = [v for i, (c, v) in enumerate(pairs)
                if c == 2 and v == "LAYER" and pairs[i - 1] == (0, "TABLE")]
    assert declared
    n_layer_entries = codes.count("LAYER")
    idx = pairs.index((2, "LAYER"))
    assert int(pairs[idx + 1][1]) == n_layer_entries
    # every LINE has the 6 coordinate codes
    for i, (c, v) in enumerate(pairs):
        if (c, v) == (0, "LINE"):
            block = []
            for cc, vv in pairs[i + 1:]:
                if cc == 0:
                    break
                block.append(cc)
            assert {10, 20, 30, 11, 21, 31} <= set(block)


def test_report_mentions_index_circuit():
    p = demo_project()
    res = solve_heating_tree(p)
    txt = text_report(p, res)
    assert "index circuit" in txt and "Pump dp" in txt
