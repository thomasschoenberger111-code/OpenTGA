"""Single-pipe hydraulics: Darcy-Weisbach with Colebrook-White friction."""

from __future__ import annotations

import math
from dataclasses import dataclass

from .fluids import Water

RE_LAMINAR = 2320.0


def friction_factor(re: float, d_m: float, k_m: float) -> float:
    """Darcy friction factor.

    * Re < 2320: laminar, 64/Re
    * otherwise: Colebrook-White solved by fixed-point iteration, seeded
      with Swamee-Jain. The transition range 2320..4000 is not physically
      well defined; the turbulent value is used (conservative for sizing).
    """
    if re <= 0:
        raise ValueError("Reynolds number must be > 0")
    if re < RE_LAMINAR:
        return 64.0 / re
    rel = k_m / d_m
    lam = 0.25 / math.log10(rel / 3.7 + 5.74 / re**0.9) ** 2  # Swamee-Jain seed
    for _ in range(50):
        new = (-2.0 * math.log10(rel / 3.7 + 2.51 / (re * math.sqrt(lam)))) ** -2
        if abs(new - lam) < 1e-12:
            lam = new
            break
        lam = new
    return lam


@dataclass(frozen=True)
class PipeFlow:
    m_dot: float        # kg/s
    d_inner_m: float
    length_m: float
    velocity: float     # m/s
    re: float
    lam: float
    r_pa_per_m: float   # friction pressure gradient [Pa/m]
    dp_friction: float  # Pa
    dp_local: float     # Pa
    dp_total: float     # Pa
    zeta_sum: float


def pipe_pressure_drop(
    m_dot: float,
    d_inner_m: float,
    length_m: float,
    k_m: float,
    fluid: Water,
    zeta_sum: float = 0.0,
) -> PipeFlow:
    """Pressure drop of one straight run plus local resistances.

    dp = lambda * L/d * rho v^2/2  +  sum(zeta) * rho v^2/2
    """
    if m_dot < 0:
        raise ValueError("m_dot must be >= 0")
    area = math.pi * d_inner_m**2 / 4.0
    v = m_dot / (fluid.rho * area)
    if v == 0.0:
        return PipeFlow(m_dot, d_inner_m, length_m, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, zeta_sum)
    re = v * d_inner_m / fluid.nu
    lam = friction_factor(re, d_inner_m, k_m)
    dyn = fluid.rho * v * v / 2.0
    r = lam / d_inner_m * dyn
    dp_f = r * length_m
    dp_l = zeta_sum * dyn
    return PipeFlow(m_dot, d_inner_m, length_m, v, re, lam, r, dp_f, dp_l, dp_f + dp_l, zeta_sum)
