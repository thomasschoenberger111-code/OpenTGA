"""Calculation services: validated schema in -> schema out.

Thin adapters around the dependency-free core (coplaner.calc / catalog / core).
No web framework, no network, no external API: the same functions are used by
server.py, by tests and could be used by a CLI.

Errors in the input that the schemas cannot catch (unknown material, loops in
a network, indoor temperature below outdoor ...) raise `CalcError`; the server
turns that into HTTP 422.
"""

from __future__ import annotations

from typing import List, Optional, Tuple

from .. import __version__
from ..calc import Criteria, heat_load, pipe_pressure_drop, solve_heating_tree, water_at
from ..calc.heatload import Component, RoomInput
from ..catalog import default_catalog
from ..core import Network, Node, NodeKind, Project, Segment
from ..core.model import ModelError
from . import schemas as S

G = 9.80665
LAMINAR_RE = 2320.0
_CATALOG = default_catalog()


class CalcError(ValueError):
    """Input is well-formed but cannot be calculated."""


# ----------------------------------------------------------------- helpers
def _mass_flow(req: S._FlowSpec, rho: float, cp: float) -> float:
    if req.m_dot_kg_s is not None:
        return req.m_dot_kg_s
    if req.flow_l_h is not None:
        return req.flow_l_h / 3600.0 / 1000.0 * rho
    return req.heat_w / (cp * req.delta_t_k)


def _series(material: str):
    try:
        return _CATALOG.get(material)
    except KeyError as e:
        raise CalcError(str(e.args[0])) from None


# ------------------------------------------------------------------- water
def water(req: S.WaterRequest) -> S.WaterResponse:
    w = water_at(req.temp_c)
    return S.WaterResponse(temp_c=w.temp_c, rho_kg_m3=w.rho, mu_pa_s=w.mu,
                           nu_m2_s=w.nu, cp_j_kgk=w.cp)


# -------------------------------------------------------------------- pipe
def pipe(req: S.PipeRequest) -> S.PipeResponse:
    w = water_at(req.temp_c)
    m = _mass_flow(req, w.rho, w.cp)
    size_label: Optional[str] = None
    if req.d_inner_mm is None:
        series = _series(req.material)
        try:
            ps = series.size(req.size)
        except KeyError as e:
            raise CalcError(str(e.args[0])) from None
        d_mm, size_label = ps.d_inner_mm, ps.label
        k_mm = req.roughness_mm if req.roughness_mm is not None else series.roughness_mm
    else:
        d_mm = req.d_inner_mm
        k_mm = req.roughness_mm if req.roughness_mm is not None else _series(req.material).roughness_mm
    pf = pipe_pressure_drop(m, d_mm / 1000.0, req.length_m, k_mm / 1000.0, w, req.zeta_sum)
    warn: List[str] = []
    if req.v_max is not None and pf.velocity > req.v_max:
        warn.append(f"velocity {pf.velocity:.2f} m/s > v_max {req.v_max}")
    if req.r_max is not None and pf.r_pa_per_m > req.r_max:
        warn.append(f"R {pf.r_pa_per_m:.0f} Pa/m > r_max {req.r_max}")
    return S.PipeResponse(
        material=req.material, size=size_label, d_inner_mm=d_mm, roughness_mm=k_mm,
        temp_c=req.temp_c, m_dot_kg_s=m, flow_l_h=m / w.rho * 3.6e6, length_m=req.length_m,
        velocity_m_s=pf.velocity, reynolds=pf.re,
        regime="laminar" if pf.re < LAMINAR_RE else "turbulent",
        friction_factor=pf.lam, r_pa_per_m=pf.r_pa_per_m, zeta_sum=pf.zeta_sum,
        dp_friction_pa=pf.dp_friction, dp_local_pa=pf.dp_local, dp_total_pa=pf.dp_total,
        warnings=warn,
    )


def pipe_size(req: S.PipeSizeRequest) -> S.PipeSizeResponse:
    """Smallest catalog size with v <= v_max and R <= r_max (same rule as the network solver)."""
    w = water_at(req.temp_c)
    m = _mass_flow(req, w.rho, w.cp)
    series = _series(req.material)
    k_m = series.roughness_mm / 1000.0
    cands: List[S.PipeCandidate] = []
    chosen: Optional[S.PipeCandidate] = None
    for s in series.sorted_sizes():
        if s.d_inner_mm < req.min_d_inner_mm:
            continue
        pf = pipe_pressure_drop(m, s.d_inner_mm / 1000.0, req.length_m, k_m, w, req.zeta_sum)
        ok = pf.velocity <= req.v_max and pf.r_pa_per_m <= req.r_max
        c = S.PipeCandidate(size=s.label, d_inner_mm=s.d_inner_mm, velocity_m_s=pf.velocity,
                            r_pa_per_m=pf.r_pa_per_m, dp_total_pa=pf.dp_total, meets_criteria=ok)
        cands.append(c)
        if ok and chosen is None:
            chosen = c
    warn = [] if chosen else ["no catalog size meets the criteria"]
    return S.PipeSizeResponse(material=series.material, m_dot_kg_s=m, flow_l_h=m / w.rho * 3.6e6,
                              chosen=chosen, candidates=cands, warnings=warn)


# --------------------------------------------------------------- heat load
HEATLOAD_NOTE = ("Simplified method (structure of DIN EN 12831-1 with constant factors). "
                 "Not norm-compliant: no ground losses, no heat-up reserve, "
                 "air change and thermal bridges are flat values.")


def room_heat_load(req: S.HeatLoadRequest) -> S.HeatLoadResponse:
    r = req.room
    room = RoomInput(r.name, r.volume_m3, r.theta_int_c, r.n_air_change,
                     [Component(c.name, c.area_m2, c.u_value, c.f) for c in r.components])
    try:
        res = heat_load(room, req.theta_e_c, req.delta_u_tb)
    except ValueError as e:
        raise CalcError(str(e)) from None
    dt = r.theta_int_c - req.theta_e_c
    comps = []
    for c in r.components:
        h = c.area_m2 * (c.u_value + req.delta_u_tb) * c.f
        comps.append(S.ComponentLoad(name=c.name, h_t_w_k=h, phi_w=h * dt))
    return S.HeatLoadResponse(
        room=r.name, theta_int_c=r.theta_int_c, theta_e_c=req.theta_e_c,
        phi_transmission_w=res.phi_transmission_w, phi_ventilation_w=res.phi_ventilation_w,
        phi_total_w=res.phi_total_w, components=comps, norm_compliant=False, note=HEATLOAD_NOTE,
    )


# --------------------------------------------------------- heating network
def _project(p: S.ProjectIn) -> Tuple[Project, Criteria]:
    net = Network()
    try:
        for n in p.network.nodes:
            net.add_node(Node(n.id, n.x, n.y, n.z, NodeKind(n.kind), n.name,
                              n.demand_w, n.dp_fixed_pa, n.source_dp_pa))
        for s in p.network.segments:
            _series(s.material)
            net.add_segment(Segment(s.id, s.a, s.b, s.material, s.size, s.zeta_extra, s.system))
    except ModelError as e:
        raise CalcError(str(e)) from None
    crit = Criteria(v_max=p.criteria.v_max, r_max=p.criteria.r_max,
                    min_d_inner_mm=p.criteria.min_d_inner_mm)
    for k, v in p.criteria.zeta.model_dump().items():
        if v is not None:
            crit.zeta[k] = v
    return Project(p.name, p.supply_temp_c, p.return_temp_c, net), crit


def heating_network(req: S.HeatingNetworkRequest) -> S.HeatingNetworkResponse:
    project, crit = _project(req.project)
    try:
        res = solve_heating_tree(project, criteria=crit, apply_sizes=req.apply_sizes,
                                 return_factor=req.return_factor)
    except (ModelError, KeyError, ValueError) as e:
        msg = e.args[0] if isinstance(e, KeyError) and e.args else str(e)
        raise CalcError(str(msg)) from None
    w = water_at(project.mean_temp_c)
    to_lh = 3.6e6 / w.rho
    segs = [S.SegmentOut(
        id=s.id, material=s.material, size=s.size, d_inner_mm=s.d_inner_mm, length_m=s.length_m,
        m_dot_kg_s=s.m_dot, flow_l_h=s.m_dot * to_lh, velocity_m_s=s.velocity, reynolds=s.re,
        r_pa_per_m=s.r_pa_per_m, zeta_sum=s.zeta_sum, dp_friction_pa=s.dp_friction,
        dp_local_pa=s.dp_local, dp_total_pa=s.dp_total, warnings=list(s.warnings),
    ) for s in res.segments.values()]
    terms = [S.TerminalOut(
        node_id=t.node_id, demand_w=t.demand_w, m_dot_kg_s=t.m_dot, flow_l_h=t.m_dot * to_lh,
        path=list(t.path), path_dp_pa=t.path_dp_pa, excess_pa=t.excess_pa,
    ) for t in res.terminals.values()]
    return S.HeatingNetworkResponse(
        name=project.name, supply_temp_c=project.supply_temp_c, return_temp_c=project.return_temp_c,
        total_flow_kg_s=res.total_flow_kg_s, total_flow_l_h=res.total_flow_kg_s * to_lh,
        pump_dp_pa=res.pump_dp_pa, pump_head_m=res.pump_dp_pa / (w.rho * G),
        index_terminal=res.index_terminal, segments=segs, terminals=terms,
        sizes={s.id: s.size for s in res.segments.values()}, warnings=list(res.warnings),
    )


# ----------------------------------------------------------------- catalog
CATALOG_NOTE = "Generic standard dimensions (no manufacturer data); verify against the current standard."


def pipe_catalog() -> S.CatalogResponse:
    out = []
    for ser in _CATALOG.series.values():
        out.append(S.PipeSeriesOut(
            material=ser.material, description=ser.description, roughness_mm=ser.roughness_mm,
            sizes=[S.PipeSizeOut(label=s.label, d_outer_mm=s.d_outer_mm, wall_mm=s.wall_mm,
                                 d_inner_mm=s.d_inner_mm) for s in ser.sorted_sizes()],
        ))
    return S.CatalogResponse(series=out, note=CATALOG_NOTE)


def version() -> str:
    return __version__
