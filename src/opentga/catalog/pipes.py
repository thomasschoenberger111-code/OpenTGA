"""Generic pipe catalog.

Built-in data is *generic* (standard dimensions only, no manufacturer data):
  * copper tube EN 1057 (R250), sizes 12x1 ... 88.9x2
  * steel tube EN 10255, medium series, DN15 ... DN100
  * multilayer composite pipe, common generic sizes 16x2 ... 63x4.5

Dimensions are quoted from memory of the standards and MUST be verified
against the current standard before use in real projects.
Manufacturer catalogs are loaded from JSON files with the same structure
(open exchange; VDI 3805 / IFC property sets are planned import paths).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from typing import Dict, List


@dataclass(frozen=True)
class PipeSize:
    label: str          # "22x1" or "DN20"
    d_outer_mm: float
    wall_mm: float

    @property
    def d_inner_mm(self) -> float:
        return self.d_outer_mm - 2.0 * self.wall_mm


@dataclass
class PipeSeries:
    material: str
    description: str
    roughness_mm: float
    sizes: List[PipeSize] = field(default_factory=list)

    def size(self, label: str) -> PipeSize:
        for s in self.sizes:
            if s.label == label:
                return s
        raise KeyError(f"{self.material}: unknown size {label!r}")

    def sorted_sizes(self) -> List[PipeSize]:
        return sorted(self.sizes, key=lambda s: s.d_inner_mm)


class Catalog:
    def __init__(self) -> None:
        self.series: Dict[str, PipeSeries] = {}

    def add(self, s: PipeSeries) -> None:
        self.series[s.material] = s

    def get(self, material: str) -> PipeSeries:
        try:
            return self.series[material]
        except KeyError:
            raise KeyError(f"unknown material {material!r}; known: {sorted(self.series)}")


def default_catalog() -> Catalog:
    cat = Catalog()
    cat.add(PipeSeries(
        "copper", "Copper tube EN 1057 R250 (generic)", 0.0015,
        [PipeSize(*t) for t in [
            ("12x1", 12.0, 1.0), ("15x1", 15.0, 1.0), ("18x1", 18.0, 1.0),
            ("22x1", 22.0, 1.0), ("28x1.5", 28.0, 1.5), ("35x1.5", 35.0, 1.5),
            ("42x1.5", 42.0, 1.5), ("54x2", 54.0, 2.0), ("64x2", 64.0, 2.0),
            ("76.1x2", 76.1, 2.0), ("88.9x2", 88.9, 2.0),
        ]],
    ))
    cat.add(PipeSeries(
        "steel", "Steel tube EN 10255 medium series (generic)", 0.045,
        [PipeSize(*t) for t in [
            ("DN15", 21.3, 2.6), ("DN20", 26.9, 2.6), ("DN25", 33.7, 3.2),
            ("DN32", 42.4, 3.2), ("DN40", 48.3, 3.2), ("DN50", 60.3, 3.6),
            ("DN65", 76.1, 3.6), ("DN80", 88.9, 4.0), ("DN100", 114.3, 4.5),
        ]],
    ))
    cat.add(PipeSeries(
        "mlcp", "Multilayer composite pipe (generic)", 0.007,
        [PipeSize(*t) for t in [
            ("16x2", 16.0, 2.0), ("20x2", 20.0, 2.0), ("26x3", 26.0, 3.0), ("32x3", 32.0, 3.0),
            ("40x3.5", 40.0, 3.5), ("50x4", 50.0, 4.0), ("63x4.5", 63.0, 4.5),
        ]],
    ))
    return cat


def load_catalog_json(path: str) -> Catalog:
    """Load a catalog file:

    {"series": [{"material": "pex", "description": "...", "roughness_mm": 0.007,
                 "sizes": [{"label": "16x2", "d_outer_mm": 16, "wall_mm": 2}]}]}
    """
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    cat = Catalog()
    for sd in data["series"]:
        cat.add(PipeSeries(
            sd["material"], sd.get("description", ""), float(sd["roughness_mm"]),
            [PipeSize(s["label"], float(s["d_outer_mm"]), float(s["wall_mm"]))
             for s in sd["sizes"]],
        ))
    return cat
