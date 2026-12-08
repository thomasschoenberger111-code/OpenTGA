"""Default local-resistance coefficients (zeta) for fittings.

!!! PLACEHOLDER VALUES !!!
These are typical orders of magnitude only. Real values depend on fitting
type, diameter ratio and flow split, and must come from manufacturer data
or VDI 2073 / DIN EN 12056 tables. Replace via a catalog JSON file
(see catalog.pipes.load_catalog_json) before using results for design.
"""

ZETA_DEFAULTS = {
    "elbow_90": 1.0,       # press/solder elbow, 90 deg
    "elbow_45": 0.4,       # 45 deg
    "tee_through": 0.4,    # flow continues straight through the tee
    "tee_branch": 1.3,     # flow turns into the branch (separation)
}
