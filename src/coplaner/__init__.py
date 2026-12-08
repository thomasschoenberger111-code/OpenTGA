"""Co-Planer - open-source building services (TGA/MEP) design and calculation core.

Layering (imports may only point downwards):

    io / sim  ->  calc  ->  catalog, core

The user interface is the web app in web/ (Co-Planer.html); it ships a JavaScript
port of `calc` that is checked against this package by tests/test_web_parity.py.

* core     - data model (nodes, segments, networks, projects). No dependencies.
* calc     - pure calculation functions (hydraulics, sizing, heat load).
* catalog  - generic product/pipe data. Manufacturer data is loaded from files.
* io       - project file (JSON), DXF export, later IFC / BCF / GAEB.
"""

__version__ = "0.11.0"

# The product was called OpenTGA until 0.10. Old server settings (OPENTGA_*) keep working.
import os as _os

for _k, _v in list(_os.environ.items()):
    if _k.startswith("OPENTGA_"):
        _os.environ.setdefault("COPLANER_" + _k[len("OPENTGA_"):], _v)
del _k, _v
