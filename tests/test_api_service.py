"""API service layer: strict schemas and the same numbers as the calculation core."""

import math

import pytest

pydantic = pytest.importorskip("pydantic")

from coplaner.api import schemas as S  # noqa: E402
from coplaner.api import service  # noqa: E402
from coplaner.calc import pipe_pressure_drop, solve_heating_tree, water_at  # noqa: E402
from coplaner.io import demo_project  # noqa: E402


def test_water_matches_core():
    r = service.water(S.WaterRequest(temp_c=62.5))
    w = water_at(62.5)
    assert r.rho_kg_m3 == w.rho and r.mu_pa_s == w.mu and r.cp_j_kgk == w.cp


def test_pipe_heat_flow_and_catalog_size():
    r = service.pipe(S.PipeRequest.model_validate(
        {"heat_w": 3900, "delta_t_k": 15, "temp_c": 62.5, "material": "copper", "size": "18x1",
         "length_m": 10, "zeta_sum": 2}))
    w = water_at(62.5)
    m = 3900 / (w.cp * 15)
    ref = pipe_pressure_drop(m, 0.016, 10, 0.0015e-3, w, 2)
    assert r.d_inner_mm == 16.0 and math.isclose(r.m_dot_kg_s, m)
    assert math.isclose(r.dp_total_pa, ref.dp_total) and r.regime == "turbulent"
    assert math.isclose(r.flow_l_h, m / w.rho * 3.6e6)


def test_pipe_custom_diameter_and_warnings():
    r = service.pipe(S.PipeRequest.model_validate(
        {"flow_l_h": 2000, "d_inner_mm": 20, "roughness_mm": 0.007, "v_max": 0.7, "r_max": 150}))
    assert r.size is None and r.velocity_m_s > 0.7 and len(r.warnings) == 2


def test_pipe_size_picks_smallest_meeting_criteria():
    r = service.pipe_size(S.PipeSizeRequest.model_validate(
        {"heat_w": 12000, "delta_t_k": 5, "temp_c": 32.5, "material": "mlcp"}))
    assert r.chosen is not None and r.chosen.meets_criteria
    ok = [c for c in r.candidates if c.meets_criteria]
    assert r.chosen == ok[0]
    assert all(not c.meets_criteria for c in r.candidates[:r.candidates.index(r.chosen)])


def test_heatload_breakdown_sums_up():
    r = service.room_heat_load(S.HeatLoadRequest.model_validate({
        "room": {"name": "Wohnen", "volume_m3": 62.5, "components": [
            {"name": "AW", "area_m2": 12, "u_value": 0.24}, {"name": "Fenster", "area_m2": 4, "u_value": 1.1}]},
        "theta_e_c": -12}))
    assert math.isclose(sum(c.phi_w for c in r.components), r.phi_transmission_w)
    assert math.isclose(r.phi_ventilation_w, 0.34 * 0.5 * 62.5 * 32)
    assert r.norm_compliant is False


def test_heatload_bad_temperatures():
    with pytest.raises(service.CalcError):
        service.room_heat_load(S.HeatLoadRequest.model_validate(
            {"room": {"name": "R", "volume_m3": 10, "theta_int_c": 5}, "theta_e_c": 10}))


def test_heating_network_same_as_core():
    d = demo_project().to_dict()
    r = service.heating_network(S.HeatingNetworkRequest.model_validate({"project": d}))
    ref = solve_heating_tree(demo_project())
    assert math.isclose(r.pump_dp_pa, ref.pump_dp_pa) and r.index_terminal == ref.index_terminal
    assert r.sizes == {s.id: s.size for s in ref.segments.values()}
    idx = next(t for t in r.terminals if t.node_id == r.index_terminal)
    assert idx.excess_pa == 0


def test_heating_network_model_errors():
    bad = {"project": {"network": {
        "nodes": [{"id": "S", "x": 0, "y": 0, "kind": "source"},
                  {"id": "T", "x": 1000, "y": 0, "kind": "terminal", "demand_w": 500}],
        "segments": [{"id": "P1", "a": "S", "b": "X"}]}}}
    with pytest.raises(service.CalcError):
        service.heating_network(S.HeatingNetworkRequest.model_validate(bad))


@pytest.mark.parametrize("body", [
    {"temp_c": "40"},               # string instead of number
    {"temp_c": 40, "extra": 1},     # unknown field
    {"temp_c": 140},                # out of range
])
def test_strict_schema_rejects(body):
    with pytest.raises(pydantic.ValidationError):
        S.WaterRequest.model_validate(body)


@pytest.mark.parametrize("body", [
    {"heat_w": 100, "material": "copper", "size": "22x1"},
    {"m_dot_kg_s": 0.1, "flow_l_h": 3, "material": "copper", "size": "22x1"},
    {"m_dot_kg_s": 0.1},
    {"m_dot_kg_s": 0.1, "d_inner_mm": 20},
    {"m_dot_kg_s": 0.1, "material": "copper", "size": "22x1", "d_inner_mm": 20},
])
def test_pipe_request_rules(body):
    with pytest.raises(pydantic.ValidationError):
        S.PipeRequest.model_validate(body)


def test_responses_survive_strict_revalidation():
    """FastAPI dumps the return value and validates it against response_model again."""
    for obj in (service.water(S.WaterRequest(temp_c=20)), service.pipe_catalog(),
                service.heating_network(S.HeatingNetworkRequest.model_validate(
                    {"project": demo_project().to_dict()}))):
        type(obj).model_validate(obj.model_dump())
        type(obj).model_validate_json(obj.model_dump_json())
