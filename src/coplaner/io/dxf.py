"""Minimal dependency-free DXF writer (R12 / AC1009 ASCII).

Writes the network plan view (X/Y, millimetres) as LINE + TEXT entities,
one layer per system plus a label layer. R12 is chosen because it is the
most widely readable DXF flavour. When `ezdxf` becomes an optional extra,
a richer exporter (blocks, dimensions, layouts) can live next to this one.
"""

from __future__ import annotations

from typing import Dict, List, Optional

from ..core import Network, NodeKind

_COLORS = {"HEATING": 1, "HEATING_LABELS": 7, "NODES": 3}


def _pairs(*items) -> List[str]:
    out: List[str] = []
    for code, val in items:
        out.append(f"{code:>3}")
        out.append(str(val))
    return out


def write_dxf(
    network: Network,
    path: str,
    labels: Optional[Dict[str, str]] = None,
    text_height: float = 120.0,
) -> None:
    """labels: optional {segment_id: text} drawn at the segment midpoint."""
    labels = labels or {}
    layers = sorted({s.system for s in network.segments.values()} | {"NODES", "LABELS"})
    L: List[str] = []

    # header
    L += _pairs((0, "SECTION"), (2, "HEADER"), (9, "$ACADVER"), (1, "AC1009"), (0, "ENDSEC"))
    # tables: linetype + layers
    L += _pairs((0, "SECTION"), (2, "TABLES"))
    L += _pairs((0, "TABLE"), (2, "LTYPE"), (70, 1),
                (0, "LTYPE"), (2, "CONTINUOUS"), (70, 0), (3, "Solid line"), (72, 65), (73, 0), (40, 0.0),
                (0, "ENDTAB"))
    L += _pairs((0, "TABLE"), (2, "LAYER"), (70, len(layers)))
    for name in layers:
        color = _COLORS.get(name, 7)
        L += _pairs((0, "LAYER"), (2, name), (70, 0), (62, color), (6, "CONTINUOUS"))
    L += _pairs((0, "ENDTAB"), (0, "ENDSEC"))

    # entities
    L += _pairs((0, "SECTION"), (2, "ENTITIES"))
    for s in network.segments.values():
        a, b = network.nodes[s.a], network.nodes[s.b]
        L += _pairs((0, "LINE"), (8, s.system),
                    (10, a.x), (20, a.y), (30, a.z), (11, b.x), (21, b.y), (31, b.z))
        text = labels.get(s.id) or (s.size or "")
        if text:
            mx, my, mz = (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2
            L += _pairs((0, "TEXT"), (8, "LABELS"), (10, mx), (20, my + text_height * 0.4),
                        (30, mz), (40, text_height), (1, text))
    for n in network.nodes.values():
        if n.kind != NodeKind.JUNCTION or n.name:
            L += _pairs((0, "TEXT"), (8, "NODES"), (10, n.x + text_height * 0.3),
                        (20, n.y - text_height * 1.3), (30, n.z), (40, text_height),
                        (1, n.name or n.id))
    L += _pairs((0, "ENDSEC"), (0, "EOF"))

    with open(path, "w", encoding="ascii", errors="replace", newline="\r\n") as fh:
        fh.write("\n".join(L) + "\n")


def read_pairs(path: str):
    """Tiny reader used by tests: returns list of (code, value) tuples."""
    with open(path, encoding="ascii") as fh:
        lines = [ln.rstrip("\r\n") for ln in fh]
    if len(lines) % 2:
        raise ValueError("odd number of lines in DXF")
    return [(int(lines[i].strip()), lines[i + 1]) for i in range(0, len(lines), 2)]
