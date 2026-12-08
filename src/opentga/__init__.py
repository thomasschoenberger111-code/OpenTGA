"""OpenTGA - open-source building services (TGA/MEP) design and calculation core.

Layering (imports may only point downwards):

    io / sim  ->  calc  ->  catalog, core

The user interface is the web app in web/ (OpenTGA.html); it ships a JavaScript
port of `calc` that is checked against this package by tests/test_web_parity.py.

* core     - data model (nodes, segments, networks, projects). No dependencies.
* calc     - pure calculation functions (hydraulics, sizing, heat load).
* catalog  - generic product/pipe data. Manufacturer data is loaded from files.
* io       - project file (JSON), DXF export, later IFC / BCF / GAEB.
"""

__version__ = "0.10.0"
