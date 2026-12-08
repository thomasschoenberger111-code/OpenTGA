"""Room heat load - SIMPLIFIED method.

!!! NOT NORM-COMPLIANT YET !!!
This is the textbook structure of DIN EN 12831-1 (transmission + ventilation)
with constant factors, so the data flow and API are in place. Before using
it for real design it must be replaced/extended with the full method
(temperature correction factors, ground heat loss, minimum air change by
room type, heat-up reserve, national annex values) and validated against
the norm's worked examples.

    Phi_T = sum_i  A_i * (U_i + dU_tb) * f_i * (theta_int - theta_e)
    Phi_V = rho*cp * n * V * (theta_int - theta_e),   rho*cp ~ 0.34 Wh/(m3 K)
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import List

RHO_CP_WH_M3K = 0.34  # air, approx.


@dataclass
class Component:
    name: str
    area_m2: float
    u_value: float      # W/(m2 K)
    f: float = 1.0      # temperature correction: 1.0 outside air, <1 unheated/ground


@dataclass
class RoomInput:
    name: str
    volume_m3: float
    theta_int_c: float = 20.0
    n_air_change: float = 0.5     # 1/h  (placeholder, depends on room type / norm)
    components: List[Component] = field(default_factory=list)


@dataclass
class HeatLoadResult:
    room: str
    phi_transmission_w: float
    phi_ventilation_w: float

    @property
    def phi_total_w(self) -> float:
        return self.phi_transmission_w + self.phi_ventilation_w


def heat_load(room: RoomInput, theta_e_c: float, delta_u_tb: float = 0.05) -> HeatLoadResult:
    """delta_u_tb: flat thermal-bridge surcharge [W/(m2 K)] (placeholder)."""
    dt = room.theta_int_c - theta_e_c
    if dt <= 0:
        raise ValueError("indoor temperature must exceed outdoor design temperature")
    phi_t = sum(c.area_m2 * (c.u_value + delta_u_tb) * c.f * dt for c in room.components)
    phi_v = RHO_CP_WH_M3K * room.n_air_change * room.volume_m3 * dt
    return HeatLoadResult(room.name, phi_t, phi_v)
