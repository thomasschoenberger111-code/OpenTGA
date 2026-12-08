"""Hydraulic calculation of a branched (tree) heating network.

Scope of this first version (documented limits, see docs/ROADMAP.md):
  * tree topology only (one source, no loops); meshed networks -> Hardy Cross later
  * two-pipe system, return assumed symmetric to supply (return_factor = 2)
  * fluid properties evaluated once at the mean system temperature
  * local resistances from topology: elbows (by deflection angle) and tees
    (through vs. branch), using placeholder zeta values from catalog.fittings

Outputs: per-segment sizes and pressure drops, per-terminal path pressure
drop, index circuit, required pump pressure and the excess pressure that a
balancing valve must throttle at each terminal (hydraulic balancing).
"""

from __future__ import annotations

import math
from collections import deque
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from ..catalog import Catalog, ZETA_DEFAULTS, default_catalog
from ..core import ModelError, Network, NodeKind, Project
from .fluids import water_at
from .hydraulics import pipe_pressure_drop


@dataclass
class Criteria:
    """Sizing criteria. Defaults are common rules of thumb, not norms."""
    v_max: float = 0.7        # m/s
    r_max: float = 150.0      # Pa/m
    min_d_inner_mm: float = 12.0   # excludes 12x1 copper, keeps 16x2 multilayer
    zeta: Dict[str, float] = field(default_factory=lambda: dict(ZETA_DEFAULTS))

    @classmethod
    def from_dict(cls, d: dict) -> "Criteria":
        """Read the `criteria` block written by the web app (unknown keys ignored)."""
        c = cls()
        for k in ("v_max", "r_max", "min_d_inner_mm"):
            if isinstance(d.get(k), (int, float)):
                setattr(c, k, float(d[k]))
        z = d.get("zeta")
        if isinstance(z, dict):
            for k in c.zeta:
                if isinstance(z.get(k), (int, float)):
                    c.zeta[k] = float(z[k])
        return c


@dataclass
class SegmentResult:
    id: str
    material: str
    size: str
    d_inner_mm: float
    length_m: float
    m_dot: float
    flow_lh: float
    velocity: float
    re: float
    r_pa_per_m: float
    zeta_sum: float
    dp_friction: float
    dp_local: float
    dp_total: float
    warnings: List[str] = field(default_factory=list)


@dataclass
class TerminalResult:
    node_id: str
    demand_w: float
    m_dot: float
    path: List[str]            # segment ids source -> terminal
    path_dp_pa: float          # supply+return pipes + device resistance
    excess_pa: float = 0.0     # to be throttled by balancing valve


@dataclass
class NetworkResult:
    segments: Dict[str, SegmentResult]
    terminals: Dict[str, TerminalResult]
    index_terminal: str
    pump_dp_pa: float
    total_flow_kg_s: float
    warnings: List[str] = field(default_factory=list)


def _orient_tree(net: Network):
    """Return (root_id, parent_seg, children) for a tree; raise if not a tree."""
    srcs = net.sources()
    if len(srcs) != 1:
        raise ModelError(f"need exactly one source node, found {len(srcs)}")
    root = srcs[0].id
    parent_seg: Dict[str, Optional[str]] = {root: None}
    children: Dict[str, List[str]] = {nid: [] for nid in net.nodes}  # child *segment* ids
    seen_segs = set()
    q = deque([root])
    while q:
        nid = q.popleft()
        for seg in net.incident(nid):
            if seg.id == parent_seg[nid]:
                continue
            other = net.other_end(seg, nid)
            if other in parent_seg:
                raise ModelError(
                    f"network contains a loop at segment {seg.id!r}; "
                    "meshed networks are not supported yet"
                )
            parent_seg[other] = seg.id
            children[nid].append(seg.id)
            seen_segs.add(seg.id)
            q.append(other)
    unreachable = set(net.nodes) - set(parent_seg)
    if unreachable:
        raise ModelError(f"nodes not connected to the source: {sorted(unreachable)}")
    return root, parent_seg, children


def _direction(net: Network, seg_id: str, from_node: str):
    seg = net.segments[seg_id]
    other = net.other_end(seg, from_node)
    a, b = net.nodes[from_node].xyz(), net.nodes[other].xyz()
    v = tuple(bb - aa for aa, bb in zip(a, b))
    n = math.sqrt(sum(c * c for c in v))
    return tuple(c / n for c in v)


def _deflection_deg(d_in, d_out) -> float:
    dot = max(-1.0, min(1.0, sum(a * b for a, b in zip(d_in, d_out))))
    return math.degrees(math.acos(dot))


def solve_heating_tree(
    project: Project,
    catalog: Optional[Catalog] = None,
    criteria: Optional[Criteria] = None,
    apply_sizes: bool = True,
    return_factor: float = 2.0,
) -> NetworkResult:
    catalog = catalog or default_catalog()
    crit = criteria or Criteria.from_dict(project.criteria)
    net = project.network
    issues = net.validate()
    if issues:
        raise ModelError("; ".join(issues))
    if project.delta_t <= 0:
        raise ModelError("supply temperature must be above return temperature")

    fluid = water_at(project.mean_temp_c)
    root, parent_seg, children = _orient_tree(net)

    # --- terminal mass flows and subtree flows (post-order) -------------
    m_term = {
        n.id: n.demand_w / (fluid.cp * project.delta_t) for n in net.terminals()
    }
    order: List[str] = []
    stack = [root]
    while stack:
        nid = stack.pop()
        order.append(nid)
        for sid in children[nid]:
            stack.append(net.other_end(net.segments[sid], nid))
    node_flow: Dict[str, float] = {}
    for nid in reversed(order):
        flow = m_term.get(nid, 0.0)
        for sid in children[nid]:
            flow += node_flow[net.other_end(net.segments[sid], nid)]
        node_flow[nid] = flow

    # flow carried by the segment that arrives at node `nid`
    def seg_flow(sid: str, parent_node: str) -> float:
        return node_flow[net.other_end(net.segments[sid], parent_node)]

    # --- local resistance per segment, derived from topology -------------
    zeta_of: Dict[str, float] = {sid: 0.0 for sid in net.segments}
    for nid in order:
        kids = children[nid]
        if not kids:
            continue
        psid = parent_seg[nid]
        if len(kids) == 1 and psid is not None:
            ang = _deflection_deg(_direction(net, psid, net.other_end(net.segments[psid], nid)),
                                  _direction(net, kids[0], nid))
            if ang >= 60:
                zeta_of[kids[0]] += crit.zeta["elbow_90"]
            elif ang >= 10:
                zeta_of[kids[0]] += crit.zeta["elbow_45"]
        elif len(kids) >= 2:
            if psid is not None:
                # "through" = the branch that continues most nearly straight
                d_in = _direction(net, psid, net.other_end(net.segments[psid], nid))
                through = min(kids, key=lambda sid: _deflection_deg(d_in, _direction(net, sid, nid)))
            else:  # source with several outlets: largest flow
                through = max(kids, key=lambda sid: seg_flow(sid, nid))
            for sid in kids:
                zeta_of[sid] += crit.zeta["tee_through" if sid == through else "tee_branch"]
    for sid, seg in net.segments.items():
        zeta_of[sid] += seg.zeta_extra

    # --- sizing + pressure drop per segment ------------------------------
    results: Dict[str, SegmentResult] = {}
    warnings: List[str] = []
    for nid in order:
        for sid in children[nid]:
            seg = net.segments[sid]
            m = seg_flow(sid, nid)
            series = catalog.get(seg.material)
            k_m = series.roughness_mm / 1000.0
            length_m = net.length_mm(seg) / 1000.0
            seg_warn: List[str] = []

            if seg.size is None:
                chosen = None
                for s in series.sorted_sizes():
                    if s.d_inner_mm < crit.min_d_inner_mm:
                        continue
                    pf = pipe_pressure_drop(m, s.d_inner_mm / 1000.0, length_m, k_m, fluid)
                    if pf.velocity <= crit.v_max and pf.r_pa_per_m <= crit.r_max:
                        chosen = s
                        break
                if chosen is None:
                    chosen = series.sorted_sizes()[-1]
                    seg_warn.append("no catalog size meets criteria; largest used")
                size = chosen
            else:
                size = series.size(seg.size)

            pf = pipe_pressure_drop(
                m, size.d_inner_mm / 1000.0, length_m, k_m, fluid, zeta_of[sid]
            )
            if pf.velocity > crit.v_max:
                seg_warn.append(f"velocity {pf.velocity:.2f} m/s > {crit.v_max}")
            if pf.r_pa_per_m > crit.r_max:
                seg_warn.append(f"R {pf.r_pa_per_m:.0f} Pa/m > {crit.r_max}")
            results[sid] = SegmentResult(
                sid, seg.material, size.label, size.d_inner_mm, length_m, m,
                m * 3600.0, pf.velocity, pf.re, pf.r_pa_per_m, zeta_of[sid],
                pf.dp_friction, pf.dp_local, pf.dp_total, seg_warn,
            )
            warnings.extend(f"{sid}: {w}" for w in seg_warn)
            if apply_sizes and seg.size is None:
                seg.size = size.label

    # --- path pressure drops, index circuit, balancing -------------------
    terminals: Dict[str, TerminalResult] = {}
    for t in net.terminals():
        path: List[str] = []
        nid = t.id
        while parent_seg[nid] is not None:
            sid = parent_seg[nid]
            path.append(sid)
            nid = net.other_end(net.segments[sid], nid)
        path.reverse()
        pipes_dp = sum(results[sid].dp_total for sid in path)
        terminals[t.id] = TerminalResult(
            t.id, t.demand_w, m_term[t.id], path, return_factor * pipes_dp + t.dp_fixed_pa
        )
    if not terminals:
        raise ModelError("network has no terminals")
    index_id = max(terminals, key=lambda k: terminals[k].path_dp_pa)
    index_dp = terminals[index_id].path_dp_pa
    for tr in terminals.values():
        tr.excess_pa = index_dp - tr.path_dp_pa

    src = net.nodes[root]
    return NetworkResult(
        segments=results,
        terminals=terminals,
        index_terminal=index_id,
        pump_dp_pa=index_dp + src.source_dp_pa,
        total_flow_kg_s=node_flow[root],
        warnings=warnings,
    )
