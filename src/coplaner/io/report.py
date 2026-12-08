"""Plain-text calculation report."""

from __future__ import annotations

from ..calc.network_calc import NetworkResult
from ..core import Project


def text_report(project: Project, res: NetworkResult) -> str:
    out = []
    out.append(f"Co-Planer - {project.name}")
    out.append(f"System {project.supply_temp_c:.0f}/{project.return_temp_c:.0f} degC "
               f"(dT {project.delta_t:.0f} K)")
    out.append("")
    hdr = f"{'Seg':<6}{'Size':<9}{'L [m]':>7}{'Flow [l/h]':>11}{'v [m/s]':>9}{'R [Pa/m]':>10}{'zeta':>6}{'dp [Pa]':>9}"
    out.append(hdr)
    out.append("-" * len(hdr))
    for r in res.segments.values():
        out.append(f"{r.id:<6}{r.size:<9}{r.length_m:>7.2f}{r.flow_lh:>11.1f}"
                   f"{r.velocity:>9.2f}{r.r_pa_per_m:>10.1f}{r.zeta_sum:>6.1f}{r.dp_total:>9.0f}")
    out.append("")
    hdr2 = f"{'Terminal':<10}{'Q [W]':>8}{'Path dp [Pa]':>14}{'Throttle [Pa]':>15}"
    out.append(hdr2)
    out.append("-" * len(hdr2))
    for t in res.terminals.values():
        mark = "  <- index circuit" if t.node_id == res.index_terminal else ""
        out.append(f"{t.node_id:<10}{t.demand_w:>8.0f}{t.path_dp_pa:>14.0f}{t.excess_pa:>15.0f}{mark}")
    out.append("")
    out.append(f"Total flow : {res.total_flow_kg_s * 3600:.1f} kg/h")
    out.append(f"Pump dp    : {res.pump_dp_pa:.0f} Pa  ({res.pump_dp_pa / 100:.1f} mbar)")
    if res.warnings:
        out.append("")
        out.append("Warnings:")
        out += [f"  - {w}" for w in res.warnings]
    return "\n".join(out)
