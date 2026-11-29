"""Core data model.

Conventions (see docs/DECISIONS.md, ADR-3):
  * Geometry is stored in millimetres (what a draftsman works in).
  * Calculations use SI (m, Pa, kg/s, W, degC). Conversion happens at the
    calc boundary, never inside the model.

A building-services system is a *graph*: nodes (source, junctions, terminals)
connected by segments (pipes / ducts). Geometry, fittings, schematics and
bills of material are all derived from this one graph.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field, fields
from enum import Enum
from typing import Dict, List, Optional

SCHEMA_VERSION = 1


class ModelError(ValueError):
    """Raised when the model is inconsistent."""


class NodeKind(str, Enum):
    SOURCE = "source"        # heat generator / pump station / riser start
    JUNCTION = "junction"    # bend, tee, reducer ...
    TERMINAL = "terminal"    # radiator, fixture, air outlet ...


@dataclass
class Node:
    id: str
    x: float
    y: float
    z: float = 0.0
    kind: NodeKind = NodeKind.JUNCTION
    name: str = ""
    demand_w: float = 0.0       # TERMINAL: design heat demand [W]
    dp_fixed_pa: float = 0.0    # TERMINAL: device + valve resistance at design flow [Pa]
    source_dp_pa: float = 0.0   # SOURCE: internal resistance of the generator [Pa]

    def xyz(self):
        return (self.x, self.y, self.z)


@dataclass
class Segment:
    id: str
    a: str
    b: str
    material: str = "copper"
    size: Optional[str] = None  # catalog size label, e.g. "22x1" or "DN20"; None = to be sized
    zeta_extra: float = 0.0     # manual extra local resistance (valves, strainers ...)
    system: str = "HEATING"     # layer / system name


@dataclass
class Network:
    nodes: Dict[str, Node] = field(default_factory=dict)
    segments: Dict[str, Segment] = field(default_factory=dict)

    # ---- construction -------------------------------------------------
    def add_node(self, node: Node) -> Node:
        if node.id in self.nodes:
            raise ModelError(f"duplicate node id {node.id!r}")
        self.nodes[node.id] = node
        return node

    def add_segment(self, seg: Segment) -> Segment:
        if seg.id in self.segments:
            raise ModelError(f"duplicate segment id {seg.id!r}")
        for end in (seg.a, seg.b):
            if end not in self.nodes:
                raise ModelError(f"segment {seg.id!r} references unknown node {end!r}")
        if seg.a == seg.b:
            raise ModelError(f"segment {seg.id!r} connects a node to itself")
        self.segments[seg.id] = seg
        return seg

    # ---- queries ------------------------------------------------------
    def length_mm(self, seg: Segment) -> float:
        a, b = self.nodes[seg.a], self.nodes[seg.b]
        return math.dist(a.xyz(), b.xyz())

    def incident(self, node_id: str) -> List[Segment]:
        return [s for s in self.segments.values() if node_id in (s.a, s.b)]

    def other_end(self, seg: Segment, node_id: str) -> str:
        return seg.b if seg.a == node_id else seg.a

    def sources(self) -> List[Node]:
        return [n for n in self.nodes.values() if n.kind == NodeKind.SOURCE]

    def terminals(self) -> List[Node]:
        return [n for n in self.nodes.values() if n.kind == NodeKind.TERMINAL]

    def validate(self) -> List[str]:
        """Return a list of human-readable problems (empty list = OK)."""
        issues: List[str] = []
        if len(self.sources()) != 1:
            issues.append(f"expected exactly 1 source, found {len(self.sources())}")
        for s in self.segments.values():
            if self.length_mm(s) < 1e-6:
                issues.append(f"segment {s.id}: zero length")
        for n in self.terminals():
            if n.demand_w <= 0:
                issues.append(f"terminal {n.id}: demand_w must be > 0")
        return issues

    # ---- (de)serialisation ---------------------------------------------
    def to_dict(self) -> dict:
        return {
            "nodes": [
                {**n.__dict__, "kind": n.kind.value} for n in self.nodes.values()
            ],
            "segments": [s.__dict__.copy() for s in self.segments.values()],
        }

    @classmethod
    def from_dict(cls, d: dict) -> "Network":
        """Unknown keys are ignored, so files written by newer tools still load."""
        node_keys = {f.name for f in fields(Node)}
        seg_keys = {f.name for f in fields(Segment)}
        net = cls()
        for nd in d.get("nodes", []):
            nd = {k: v for k, v in nd.items() if k in node_keys}
            nd["kind"] = NodeKind(nd.get("kind", "junction"))
            net.add_node(Node(**nd))
        for sd in d.get("segments", []):
            net.add_segment(Segment(**{k: v for k, v in sd.items() if k in seg_keys}))
        return net


@dataclass
class Project:
    name: str = "Untitled"
    supply_temp_c: float = 70.0
    return_temp_c: float = 55.0
    network: Network = field(default_factory=Network)
    # Keys the core does not interpret (criteria, origin, rooms, underlay, ...),
    # kept so that a load/save round trip never loses data written by the web app.
    extra: Dict[str, object] = field(default_factory=dict)

    @property
    def criteria(self) -> dict:
        c = self.extra.get("criteria")
        return c if isinstance(c, dict) else {}

    @property
    def delta_t(self) -> float:
        return self.supply_temp_c - self.return_temp_c

    @property
    def mean_temp_c(self) -> float:
        return 0.5 * (self.supply_temp_c + self.return_temp_c)

    _CORE_KEYS = ("schema_version", "name", "supply_temp_c", "return_temp_c", "network")

    def to_dict(self) -> dict:
        d = dict(self.extra)
        d.update({
            "schema_version": SCHEMA_VERSION,
            "name": self.name,
            "supply_temp_c": self.supply_temp_c,
            "return_temp_c": self.return_temp_c,
            "network": self.network.to_dict(),
        })
        return d

    @classmethod
    def from_dict(cls, d: dict) -> "Project":
        ver = d.get("schema_version", 0)
        if ver > SCHEMA_VERSION:
            raise ModelError(
                f"project file schema {ver} is newer than supported {SCHEMA_VERSION}"
            )
        return cls(
            name=d.get("name", "Untitled"),
            supply_temp_c=d.get("supply_temp_c", 70.0),
            return_temp_c=d.get("return_temp_c", 55.0),
            network=Network.from_dict(d.get("network", {})),
            extra={k: v for k, v in d.items() if k not in cls._CORE_KEYS},
        )
