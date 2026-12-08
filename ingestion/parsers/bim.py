"""IFC and JSON -> engineering properties as JSON (+ Markdown summary for search).

IFC: ifcopenshell when installed (exact property sets and quantities);
otherwise a built-in STEP (ISO 10303-21) reader that resolves
IfcRelDefinesByProperties -> IfcPropertySet / IfcElementQuantity and
IfcRelContainedInSpatialStructure -> storey, which covers what TGA objects carry.

Output JSON:
  {"schema": "coplaner.properties/1", "source_format": "ifc", "ifc_schema": "IFC4",
   "objects": [{"id": "<GlobalId>", "ifc_class": "IfcPipeSegment", "name": "...",
                "storey": "EG", "psets": {"Pset_PipeSegmentTypeCommon": {"NominalDiameter": 0.022}}}],
   "counts": {"IfcPipeSegment": 12, ...}}
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional

from ..common import ParseResult, read_text_file

MAX_SUMMARY_OBJECTS = 3000
SKIP_CLASSES = {"IFCOWNERHISTORY", "IFCPROPERTYSET", "IFCELEMENTQUANTITY", "IFCPERSON",
                "IFCORGANIZATION", "IFCAPPLICATION", "IFCPERSONANDORGANIZATION"}


# ------------------------------------------------------------ STEP reading
def _decode_step_string(s: str) -> str:
    s = s.replace("''", "'")

    def x2(m):
        h = m.group(1)
        return "".join(chr(int(h[i:i + 4], 16)) for i in range(0, len(h), 4))

    s = re.sub(r"\\X2\\([0-9A-Fa-f]+)\\X0\\", x2, s)
    s = re.sub(r"\\X\\([0-9A-Fa-f]{2})", lambda m: bytes([int(m.group(1), 16)]).decode("latin-1"), s)
    s = re.sub(r"\\S\\(.)", lambda m: chr(ord(m.group(1)) + 128), s)
    return s


class _Typed:
    __slots__ = ("type", "args")

    def __init__(self, t, a):
        self.type, self.args = t, a


class _Ref:
    __slots__ = ("id",)

    def __init__(self, i):
        self.id = i


def _parse_args(s: str, i: int = 0):
    """Parse '(...)' starting at s[i] == '('. Returns (list, next_index)."""
    assert s[i] == "("
    i += 1
    out: List[Any] = []
    n = len(s)
    while i < n:
        c = s[i]
        if c in " \t\r\n,":
            i += 1
        elif c == ")":
            return out, i + 1
        elif c == "(":
            v, i = _parse_args(s, i)
            out.append(v)
        elif c == "'":
            j = i + 1
            buf = []
            while j < n:
                if s[j] == "'":
                    if j + 1 < n and s[j + 1] == "'":
                        buf.append("''")
                        j += 2
                        continue
                    break
                buf.append(s[j])
                j += 1
            out.append(_decode_step_string("".join(buf)))
            i = j + 1
        elif c == "#":
            m = re.compile(r"#(\d+)").match(s, i)
            out.append(_Ref(int(m.group(1))))
            i = m.end()
        elif c == "$" or c == "*":
            out.append(None)
            i += 1
        elif c == ".":
            j = s.index(".", i + 1)
            e = s[i + 1:j]
            out.append(True if e == "T" else False if e == "F" else None if e == "U" else e)
            i = j + 1
        elif c.isalpha():
            m = re.compile(r"[A-Za-z0-9_]+").match(s, i)
            name = m.group(0)
            i = m.end()
            while i < n and s[i] in " \t":
                i += 1
            if i < n and s[i] == "(":
                v, i = _parse_args(s, i)
                out.append(_Typed(name.upper(), v))
            else:
                out.append(name)
        else:
            m = re.compile(r"[-+0-9.Ee]+").match(s, i)
            if not m:
                i += 1
                continue
            tok = m.group(0)
            try:
                out.append(int(tok) if re.fullmatch(r"[-+]?\d+", tok) else float(tok))
            except ValueError:
                out.append(tok)
            i = m.end()
    return out, i


_ENTITY = re.compile(r"#(\d+)\s*=\s*([A-Za-z0-9_]+)\s*(\(.*\))\s*$", re.S)


def _statements(data: str):
    """Split the DATA section at ';' outside of strings."""
    start = data.find("DATA;")
    end = data.rfind("ENDSEC;")
    body = data[start + 5:end if end > start else None] if start >= 0 else data
    buf, in_str = [], False
    for ch in body:
        if ch == "'":
            in_str = not in_str
        if ch == ";" and not in_str:
            yield "".join(buf).strip()
            buf = []
        else:
            buf.append(ch)


def _value(v):
    if isinstance(v, _Typed):
        return _value(v.args[0]) if len(v.args) == 1 else [_value(a) for a in v.args]
    if isinstance(v, list):
        return [_value(a) for a in v]
    if isinstance(v, _Ref):
        return f"#{v.id}"
    return v


def _ifc_step(path: Path) -> Dict[str, Any]:
    text = read_text_file(path)
    m = re.search(r"FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'", text)
    schema = m.group(1) if m else ""
    ents: Dict[int, tuple] = {}
    for st in _statements(text):
        mm = _ENTITY.match(st)
        if not mm:
            continue
        try:
            args, _ = _parse_args(mm.group(3))
        except Exception:
            continue
        ents[int(mm.group(1))] = (mm.group(2).upper(), args)

    def get(ref):
        return ents.get(ref.id) if isinstance(ref, _Ref) else None

    def props(pdef) -> Optional[tuple]:
        t, a = pdef
        if t == "IFCPROPERTYSET" and len(a) >= 5:
            d = {}
            for r in a[4] or []:
                p = get(r)
                if not p:
                    continue
                pt, pa = p
                if pt == "IFCPROPERTYSINGLEVALUE":
                    d[pa[0]] = _value(pa[2])
                elif pt == "IFCPROPERTYENUMERATEDVALUE":
                    d[pa[0]] = _value(pa[2])
                elif pt in ("IFCPROPERTYLISTVALUE", "IFCPROPERTYBOUNDEDVALUE", "IFCPROPERTYTABLEVALUE"):
                    d[pa[0]] = _value(pa[2:4])
            return a[2], d
        if t == "IFCELEMENTQUANTITY" and len(a) >= 6:
            d = {}
            for r in a[5] or []:
                q = get(r)
                if q and q[0].startswith("IFCQUANTITY") and len(q[1]) >= 4:
                    d[q[1][0]] = _value(q[1][3])
            return a[2], d
        return None

    objects: Dict[int, Dict[str, Any]] = {}
    for eid, (t, a) in ents.items():
        if t.startswith("IFCREL") or t in SKIP_CLASSES:
            continue
        if a and isinstance(a[0], str) and len(a[0]) == 22:
            objects[eid] = {
                "id": a[0], "ifc_class": _ifc_name(t),
                "name": a[2] if len(a) > 2 and isinstance(a[2], str) else "",
                "object_type": a[4] if len(a) > 4 and isinstance(a[4], str) else "",
                "storey": "", "psets": {},
            }
    for eid, (t, a) in ents.items():
        if t == "IFCRELDEFINESBYPROPERTIES" and len(a) >= 6:
            pd = get(a[5])
            res = props(pd) if pd else None
            if not res:
                continue
            for r in a[4] or []:
                if isinstance(r, _Ref) and r.id in objects:
                    objects[r.id]["psets"].setdefault(res[0] or "Pset", {}).update(res[1])
        elif t == "IFCRELCONTAINEDINSPATIALSTRUCTURE" and len(a) >= 6:
            st = get(a[5])
            sname = st[1][2] if st and len(st[1]) > 2 and isinstance(st[1][2], str) else ""
            for r in a[4] or []:
                if isinstance(r, _Ref) and r.id in objects:
                    objects[r.id]["storey"] = sname
        elif t == "IFCRELDEFINESBYTYPE" and len(a) >= 6:
            ty = a[5]
            if isinstance(ty, _Ref) and ty.id in objects:
                for r in a[4] or []:
                    if isinstance(r, _Ref) and r.id in objects:
                        objects[r.id]["type"] = objects[ty.id]["name"]
    # property sets attached directly to type objects (HasPropertySets, attribute 6)
    for eid, (t, a) in ents.items():
        if eid in objects and t.endswith("TYPE") and len(a) > 5 and isinstance(a[5], list):
            for r in a[5]:
                pd = get(r)
                res = props(pd) if pd else None
                if res:
                    objects[eid]["psets"].setdefault(res[0] or "Pset", {}).update(res[1])
    return {"ifc_schema": schema, "objects": list(objects.values()), "engine": "step-reader"}


_IFC_NAMES: Dict[str, str] = {}


def _ifc_name(upper: str) -> str:
    """IFCPIPESEGMENT -> IfcPipeSegment (known names), else Ifc + Capitalized."""
    if upper in _IFC_NAMES:
        return _IFC_NAMES[upper]
    known = ["Flow", "Segment", "Fitting", "Terminal", "Controller", "Moving", "Storage", "Treatment",
             "Energy", "Conversion", "Device", "Pipe", "Duct", "Cable", "Carrier", "Building", "Element",
             "Storey", "Space", "Site", "Project", "Wall", "Standard", "Case", "Slab", "Door", "Window",
             "Stair", "Flight", "Roof", "Column", "Beam", "Covering", "Opening", "Distribution", "System",
             "Port", "Proxy", "Valve", "Pump", "Boiler", "Tank", "Sanitary", "Air", "Fan", "Damper",
             "Unitary", "Equipment", "Light", "Fixture", "Outlet", "Switching", "Electric", "Appliance",
             "Fire", "Suppression", "Waste", "Furnishing", "Member", "Plate", "Railing", "Ramp",
             "Footing", "Pile", "Zone", "Group", "Type", "Junction", "Box", "Coil", "Heat", "Exchanger",
             "Chiller", "Radiator", "Sensor", "Actuator", "Alarm", "Interceptor", "Meter", "Filter",
             "Silencer", "Protective", "Transformer", "Motor", "Connection", "Annotation", "Grid"]
    rest = upper[3:] if upper.startswith("IFC") else upper
    out, i = "Ifc", 0
    low = rest.lower()
    while i < len(low):
        for w in sorted(known, key=len, reverse=True):
            if low.startswith(w.lower(), i):
                out += w
                i += len(w)
                break
        else:
            out += low[i]
            i += 1
    _IFC_NAMES[upper] = out
    return out


def _ifc_ifcopenshell(path: Path) -> Dict[str, Any]:
    import ifcopenshell  # type: ignore
    import ifcopenshell.util.element as ue  # type: ignore

    f = ifcopenshell.open(str(path))
    objs = []
    for el in f.by_type("IfcObject") + f.by_type("IfcTypeObject"):
        try:
            psets = ue.get_psets(el)
        except Exception:
            psets = {}
        for v in psets.values():
            v.pop("id", None)
        storey = ""
        try:
            c = ue.get_container(el)
            storey = c.Name or "" if c is not None else ""
        except Exception:
            pass
        typ = ""
        try:
            t = ue.get_type(el)
            typ = (t.Name or "") if t is not None and t != el else ""
        except Exception:
            pass
        objs.append({"id": el.GlobalId, "ifc_class": el.is_a(), "name": el.Name or "",
                     "object_type": getattr(el, "ObjectType", None) or "", "storey": storey,
                     "type": typ, "psets": psets})
    return {"ifc_schema": f.schema, "objects": objs, "engine": "ifcopenshell"}


# --------------------------------------------------------------------- JSON
def _flatten(d: Any, prefix: str = "", out: Optional[Dict[str, Any]] = None, depth: int = 0):
    out = {} if out is None else out
    if isinstance(d, dict) and depth < 6:
        for k, v in d.items():
            _flatten(v, f"{prefix}.{k}" if prefix else str(k), out, depth + 1)
    elif isinstance(d, list) and depth < 6 and d and all(not isinstance(x, (dict, list)) for x in d):
        out[prefix] = d if len(d) <= 20 else d[:20] + ["…"]
    elif isinstance(d, list) and depth < 6:
        for i, v in enumerate(d[:200]):
            _flatten(v, f"{prefix}[{i}]", out, depth + 1)
    else:
        out[prefix or "value"] = d
    return out


def _json_objects(data: Any) -> List[Dict[str, Any]]:
    """Find object lists: Co-Planer project, top-level list, or lists of dicts inside a dict."""
    objs: List[Dict[str, Any]] = []

    def take(items, kind):
        for i, it in enumerate(items):
            if isinstance(it, dict):
                oid = str(it.get("id") or it.get("GlobalId") or it.get("name") or f"{kind}[{i}]")
                props = {k: v for k, v in _flatten(it).items()}
                objs.append({"id": oid, "kind": kind, "name": str(it.get("name", "")), "properties": props})

    if isinstance(data, dict) and isinstance(data.get("network"), dict):   # Co-Planer project
        take(data["network"].get("nodes", []), "node")
        take(data["network"].get("segments", []), "segment")
        for k in ("rooms", "fixtures", "components"):
            if isinstance(data.get(k), list):
                take(data[k], k.rstrip("s"))
    elif isinstance(data, list):
        take(data, "item")
    elif isinstance(data, dict):
        for k, v in data.items():
            if isinstance(v, list) and v and all(isinstance(x, dict) for x in v[:5]):
                take(v, str(k))
    return objs


# --------------------------------------------------------------- summaries
def _fmt(v: Any) -> str:
    if isinstance(v, float):
        return f"{v:.6g}"
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(_fmt(x) for x in v[:12]) + ("…" if len(v) > 12 else "") + "]"
    return str(v)


def _ifc_markdown(path: Path, res: Dict[str, Any]) -> str:
    objs = res["objects"]
    counts = Counter(o["ifc_class"] for o in objs)
    lines = [f"# IFC-Modell {path.name}", "",
             f"Schema: {res.get('ifc_schema', '')}, Objekte: {len(objs)}", "", "## Objektklassen", ""]
    lines += [f"- {k}: {n}" for k, n in counts.most_common()]
    by_storey: Dict[str, List[Dict[str, Any]]] = {}
    for o in objs[:MAX_SUMMARY_OBJECTS]:
        if o.get("psets") or o["ifc_class"] in ("IfcBuildingStorey", "IfcSpace"):
            by_storey.setdefault(o.get("storey") or "ohne Geschoss", []).append(o)
    for storey, items in by_storey.items():
        lines += ["", f"## Geschoss: {storey}"]
        for o in items:
            lines += ["", f"### {o['ifc_class']} {o.get('name') or ''} ({o['id']})".rstrip()]
            if o.get("type"):
                lines.append(f"- Typ: {o['type']}")
            for ps, d in (o.get("psets") or {}).items():
                vals = "; ".join(f"{k} = {_fmt(v)}" for k, v in list(d.items())[:30])
                lines.append(f"- {ps}: {vals}")
    if len(objs) > MAX_SUMMARY_OBJECTS:
        lines += ["", f"… {len(objs) - MAX_SUMMARY_OBJECTS} weitere Objekte nur im JSON"]
    return "\n".join(lines) + "\n"


def parse_ifc(path: Path, settings=None) -> ParseResult:
    warnings = []
    try:
        res = _ifc_ifcopenshell(path)
    except ImportError:
        res = _ifc_step(path)
        warnings.append("ifcopenshell not installed: built-in STEP reader used "
                        "(property sets and quantities only, no geometry)")
    except Exception as e:
        res = _ifc_step(path)
        warnings.append(f"ifcopenshell failed ({e.__class__.__name__}): built-in STEP reader used")
    counts = Counter(o["ifc_class"] for o in res["objects"])
    props = {"schema": "coplaner.properties/1", "source_format": "ifc", "ifc_schema": res["ifc_schema"],
             "engine": res["engine"], "counts": dict(counts.most_common()), "objects": res["objects"]}
    return ParseResult(markdown=_ifc_markdown(path, res), title=path.stem, parser=res["engine"],
                       properties=props, warnings=warnings)


def parse_json(path: Path, settings=None) -> ParseResult:
    try:
        data = json.loads(read_text_file(path))
    except json.JSONDecodeError as e:
        return ParseResult(parser="json", title=path.stem, warnings=[f"invalid JSON: {e}"])
    objs = _json_objects(data)
    is_project = isinstance(data, dict) and isinstance(data.get("network"), dict)
    title = str(data.get("name") or data.get("title") or path.stem) if isinstance(data, dict) else path.stem
    props = {"schema": "coplaner.properties/1", "source_format": "coplaner-project" if is_project else "json",
             "counts": dict(Counter(o["kind"] for o in objs)), "objects": objs}
    lines = [f"# {title}", ""]
    if objs:
        for o in objs[:MAX_SUMMARY_OBJECTS]:
            lines += [f"## {o['kind']} {o['id']}"] + [f"- {k}: {_fmt(v)}" for k, v in
                                                       list(o["properties"].items())[:40]] + [""]
    else:
        flat = _flatten(data)
        lines += [f"- {k}: {_fmt(v)}" for k, v in list(flat.items())[:5000]]
        props["properties"] = flat
    return ParseResult(markdown="\n".join(lines) + "\n", title=title,
                       parser="coplaner-project" if is_project else "json", properties=props)
