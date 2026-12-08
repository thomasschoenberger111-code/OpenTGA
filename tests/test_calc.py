import math

import pytest

from coplaner.calc import (Component, Criteria, RoomInput, friction_factor, heat_load,
                          pipe_pressure_drop, solve_heating_tree, water_at)
from coplaner.catalog import default_catalog
from coplaner.core import ModelError, Network, Node, NodeKind, Project, Segment
from coplaner.io import demo_project


# ---------------------------------------------------------------- fluids
def test_water_density_known_values():
    assert water_at(20).rho == pytest.approx(998.21, abs=0.1)
    assert water_at(60).rho == pytest.approx(983.2, abs=0.2)
    assert water_at(4).rho == pytest.approx(1000.0, abs=0.05)


def test_water_viscosity_known_values():
    assert water_at(20).mu == pytest.approx(1.002e-3, rel=0.01)
    assert water_at(60).mu == pytest.approx(0.466e-3, rel=0.02)


def test_water_out_of_range():
    with pytest.raises(ValueError):
        water_at(120)


# ------------------------------------------------------------ hydraulics
def test_friction_factor_moody_reference():
    # Re=1e5, eps/d=0.001 -> lambda ~ 0.0222 (Moody chart / Colebrook)
    assert friction_factor(1e5, 0.1, 0.0001) == pytest.approx(0.0222, rel=0.01)


def test_friction_factor_laminar():
    assert friction_factor(1000, 0.02, 1e-5) == pytest.approx(0.064)


def test_colebrook_vs_swamee_jain():
    for re in (5e3, 3e4, 2e5, 1e6):
        for rel in (1e-5, 1e-4, 1e-3):
            sj = 0.25 / math.log10(rel / 3.7 + 5.74 / re**0.9) ** 2
            assert friction_factor(re, 1.0, rel) == pytest.approx(sj, rel=0.03)


def test_pipe_pressure_drop_hand_calc():
    f = water_at(20)  # rho 998.2, mu 1.002e-3
    d, L, m = 0.020, 10.0, 0.05
    pf = pipe_pressure_drop(m, d, L, 1.5e-6, f, zeta_sum=2.0)
    v = m / (f.rho * math.pi * d**2 / 4)
    assert pf.velocity == pytest.approx(v)
    dyn = f.rho * v * v / 2
    assert pf.dp_local == pytest.approx(2.0 * dyn)
    assert pf.dp_friction == pytest.approx(pf.lam * L / d * dyn)
    assert pf.dp_total == pytest.approx(pf.dp_friction + pf.dp_local)


def test_zero_flow():
    pf = pipe_pressure_drop(0.0, 0.02, 5.0, 1e-5, water_at(20))
    assert pf.dp_total == 0.0


# ------------------------------------------------------------ heat load
def test_heat_load_hand_calc():
    room = RoomInput("R", volume_m3=50.0, theta_int_c=20.0, n_air_change=0.5,
                     components=[Component("wall", 10.0, 0.3), Component("window", 2.0, 1.3)])
    r = heat_load(room, theta_e_c=-12.0)
    # (10*(0.3+0.05) + 2*(1.3+0.05)) * 32 = 198.4 ; 0.34*0.5*50*32 = 272
    assert r.phi_transmission_w == pytest.approx(198.4)
    assert r.phi_ventilation_w == pytest.approx(272.0)
    assert r.phi_total_w == pytest.approx(470.4)


# ------------------------------------------------------------ network
def test_demo_flow_conservation_and_balancing():
    p = demo_project()
    res = solve_heating_tree(p)
    fluid = water_at(p.mean_temp_c)
    total_demand = sum(t.demand_w for t in p.network.terminals())
    assert res.total_flow_kg_s == pytest.approx(total_demand / (fluid.cp * p.delta_t))
    assert res.segments["P1"].m_dot == pytest.approx(res.total_flow_kg_s)
    # index circuit needs no throttling, all others >= 0
    assert res.terminals[res.index_terminal].excess_pa == pytest.approx(0.0)
    assert all(t.excess_pa >= -1e-9 for t in res.terminals.values())
    # pump pressure = index path + generator resistance
    assert res.pump_dp_pa == pytest.approx(
        res.terminals[res.index_terminal].path_dp_pa + p.network.nodes["BOILER"].source_dp_pa)


def test_sizing_meets_criteria():
    p = demo_project()
    crit = Criteria()
    res = solve_heating_tree(p, criteria=crit)
    for r in res.segments.values():
        assert r.velocity <= crit.v_max + 1e-9
        assert r.r_pa_per_m <= crit.r_max + 1e-9
        assert r.d_inner_mm >= crit.min_d_inner_mm
    assert not res.warnings


def test_sizes_are_written_back_only_when_requested():
    p = demo_project()
    solve_heating_tree(p, apply_sizes=False)
    assert all(s.size is None for s in p.network.segments.values())
    solve_heating_tree(p)
    assert all(s.size for s in p.network.segments.values())


def test_fixed_size_is_respected_and_warns_when_too_small():
    p = demo_project()
    p.network.segments["P1"].size = "12x1"   # far too small for 223 l/h
    res = solve_heating_tree(p)
    assert res.segments["P1"].size == "12x1"
    assert any(w.startswith("P1") for w in res.warnings)


def test_tee_through_is_the_straight_branch():
    p = demo_project()
    res = solve_heating_tree(p)
    # J2: P3 continues straight (+x) -> through 0.4 ; P5 turns (-y) -> branch 1.3
    assert res.segments["P3"].zeta_sum == pytest.approx(0.4)
    assert res.segments["P5"].zeta_sum == pytest.approx(1.3)
    # J3: P6 turns 90 deg -> elbow 1.0
    assert res.segments["P6"].zeta_sum == pytest.approx(1.0)


def test_loop_is_rejected():
    net = Network()
    net.add_node(Node("S", 0, 0, 0, NodeKind.SOURCE))
    net.add_node(Node("A", 1000, 0, 0))
    net.add_node(Node("B", 1000, 1000, 0))
    net.add_node(Node("T", 2000, 0, 0, NodeKind.TERMINAL, demand_w=500))
    for sid, a, b in [("1", "S", "A"), ("2", "A", "B"), ("3", "B", "S"), ("4", "A", "T")]:
        net.add_segment(Segment(sid, a, b))
    with pytest.raises(ModelError, match="loop"):
        solve_heating_tree(Project(network=net))


def test_disconnected_node_is_rejected():
    p = demo_project()
    p.network.add_node(Node("ORPHAN", 0, 5000, 0))
    with pytest.raises(ModelError, match="not connected"):
        solve_heating_tree(p)


def test_model_validation():
    net = Network()
    net.add_node(Node("A", 0, 0, 0))
    with pytest.raises(ModelError):
        net.add_node(Node("A", 1, 1, 1))
    with pytest.raises(ModelError):
        net.add_segment(Segment("x", "A", "NOPE"))
    assert any("source" in i for i in net.validate())


def test_catalog_inner_diameters():
    cat = default_catalog()
    assert cat.get("copper").size("22x1").d_inner_mm == pytest.approx(20.0)
    assert cat.get("steel").size("DN20").d_inner_mm == pytest.approx(21.7)
    assert cat.get("mlcp").size("16x2").d_inner_mm == pytest.approx(12.0)
