"""Water properties for heating / domestic water range (0..100 degC).

Pure-Python correlations so the core has zero dependencies.
A CoolProp adapter (glycol mixtures, refrigerants) can later implement
the same `Water`-like interface.

Sources of the correlations (public domain / textbook):
  * density: Kell (1975) formula for air-free water at 1 atm
  * dynamic viscosity: Vogel-type equation  mu = A * 10^(B / (T - C))
  * specific heat: linear interpolation of tabulated values
"""

from __future__ import annotations

from dataclasses import dataclass

_CP_TABLE = [  # (degC, J/(kg K))
    (0, 4217.0), (10, 4195.5), (20, 4181.8), (40, 4179.6),
    (60, 4184.1), (80, 4196.4), (100, 4216.0),
]


@dataclass(frozen=True)
class Water:
    temp_c: float
    rho: float   # kg/m3
    mu: float    # Pa s
    cp: float    # J/(kg K)

    @property
    def nu(self) -> float:
        """Kinematic viscosity [m2/s]."""
        return self.mu / self.rho


def _density(t: float) -> float:
    num = (999.83952 + 16.945176 * t - 7.9870401e-3 * t**2
           - 46.170461e-6 * t**3 + 105.56302e-9 * t**4 - 280.54253e-12 * t**5)
    return num / (1.0 + 16.879850e-3 * t)


def _viscosity(t: float) -> float:
    return 2.414e-5 * 10 ** (247.8 / (t + 273.15 - 140.0))


def _cp(t: float) -> float:
    pts = _CP_TABLE
    if t <= pts[0][0]:
        return pts[0][1]
    for (t0, c0), (t1, c1) in zip(pts, pts[1:]):
        if t <= t1:
            return c0 + (c1 - c0) * (t - t0) / (t1 - t0)
    return pts[-1][1]


def water_at(temp_c: float) -> Water:
    if not (0.0 <= temp_c <= 100.0):
        raise ValueError(f"water correlations valid for 0..100 degC, got {temp_c}")
    return Water(temp_c, _density(temp_c), _viscosity(temp_c), _cp(temp_c))
