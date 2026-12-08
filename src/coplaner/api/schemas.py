"""Strict request/response models of the Co-Planer HTTP API (v1).

All models forbid unknown fields and use Pydantic strict mode: a number must be
sent as a JSON number (not "1.5"), a flag as true/false. Units are part of the
field names (…_mm, …_m, …_pa, …_w, …_kg_s, …_l_h, …_c).
"""

from __future__ import annotations

from typing import Dict, List, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


# --------------------------------------------------------------------- health
class KnowledgeStatus(Strict):
    backend: str = Field(description="vector backend in use: chroma | qdrant | sqlite")
    documents: int
    chunks: int
    tables: int


class HealthResponse(Strict):
    status: Literal["ok"] = "ok"
    service: Literal["coplaner"] = "coplaner"
    version: str
    api_version: str
    time_utc: str
    knowledge: KnowledgeStatus


# ---------------------------------------------------------------------- water
class WaterRequest(Strict):
    temp_c: float = Field(ge=0.0, le=100.0, description="water temperature [degC]")


class WaterResponse(Strict):
    temp_c: float
    rho_kg_m3: float
    mu_pa_s: float
    nu_m2_s: float
    cp_j_kgk: float


# ------------------------------------------------------------- flow (shared)
class _FlowSpec(Strict):
    """Exactly one of m_dot_kg_s, flow_l_h or heat_w (+ delta_t_k)."""

    m_dot_kg_s: Optional[float] = Field(default=None, ge=0.0)
    flow_l_h: Optional[float] = Field(default=None, ge=0.0)
    heat_w: Optional[float] = Field(default=None, ge=0.0)
    delta_t_k: Optional[float] = Field(default=None, gt=0.0, description="spread for heat_w [K]")
    temp_c: float = Field(default=60.0, ge=0.0, le=100.0, description="mean water temperature")

    @model_validator(mode="after")
    def _one_flow(self):
        given = [n for n in ("m_dot_kg_s", "flow_l_h", "heat_w") if getattr(self, n) is not None]
        if len(given) != 1:
            raise ValueError("give exactly one of m_dot_kg_s, flow_l_h, heat_w")
        if self.heat_w is not None and self.delta_t_k is None:
            raise ValueError("heat_w needs delta_t_k")
        return self


# ----------------------------------------------------------------------- pipe
class PipeRequest(_FlowSpec):
    material: Optional[str] = Field(default=None, description="catalog series: copper | steel | mlcp")
    size: Optional[str] = Field(default=None, description='catalog size label, e.g. "22x1", "DN20"')
    d_inner_mm: Optional[float] = Field(default=None, gt=0.0, le=2000.0)
    roughness_mm: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    length_m: float = Field(default=1.0, ge=0.0, le=100000.0)
    zeta_sum: float = Field(default=0.0, ge=0.0, le=1000.0)
    v_max: Optional[float] = Field(default=None, gt=0.0, description="only for warnings [m/s]")
    r_max: Optional[float] = Field(default=None, gt=0.0, description="only for warnings [Pa/m]")

    @model_validator(mode="after")
    def _pipe(self):
        if self.d_inner_mm is None:
            if not (self.material and self.size):
                raise ValueError("give material + size, or d_inner_mm (+ roughness_mm)")
        elif self.size is not None:
            raise ValueError("give either size or d_inner_mm, not both")
        elif self.roughness_mm is None and not self.material:
            raise ValueError("d_inner_mm needs roughness_mm or a material")
        return self


class PipeResponse(Strict):
    material: Optional[str]
    size: Optional[str]
    d_inner_mm: float
    roughness_mm: float
    temp_c: float
    m_dot_kg_s: float
    flow_l_h: float
    length_m: float
    velocity_m_s: float
    reynolds: float
    regime: Literal["laminar", "turbulent"]
    friction_factor: float
    r_pa_per_m: float
    zeta_sum: float
    dp_friction_pa: float
    dp_local_pa: float
    dp_total_pa: float
    warnings: List[str]


class PipeSizeRequest(_FlowSpec):
    material: str = Field(description="catalog series: copper | steel | mlcp")
    v_max: float = Field(default=0.7, gt=0.0, le=10.0)
    r_max: float = Field(default=150.0, gt=0.0, le=10000.0)
    min_d_inner_mm: float = Field(default=12.0, ge=0.0)
    length_m: float = Field(default=1.0, ge=0.0, le=100000.0)
    zeta_sum: float = Field(default=0.0, ge=0.0, le=1000.0)


class PipeCandidate(Strict):
    size: str
    d_inner_mm: float
    velocity_m_s: float
    r_pa_per_m: float
    dp_total_pa: float
    meets_criteria: bool


class PipeSizeResponse(Strict):
    material: str
    m_dot_kg_s: float
    flow_l_h: float
    chosen: Optional[PipeCandidate]
    candidates: List[PipeCandidate]
    warnings: List[str]


# ------------------------------------------------------------------ heat load
class ComponentIn(Strict):
    name: str = Field(min_length=1, max_length=200)
    area_m2: float = Field(ge=0.0, le=100000.0)
    u_value: float = Field(ge=0.0, le=20.0, description="W/(m2 K)")
    f: float = Field(default=1.0, ge=0.0, le=2.0, description="temperature correction factor")


class RoomIn(Strict):
    name: str = Field(min_length=1, max_length=200)
    volume_m3: float = Field(gt=0.0, le=1.0e6)
    theta_int_c: float = Field(default=20.0, ge=-30.0, le=40.0)
    n_air_change: float = Field(default=0.5, ge=0.0, le=50.0, description="1/h")
    components: List[ComponentIn] = Field(default_factory=list, max_length=500)


class HeatLoadRequest(Strict):
    room: RoomIn
    theta_e_c: float = Field(ge=-60.0, le=30.0, description="outdoor design temperature")
    delta_u_tb: float = Field(default=0.05, ge=0.0, le=1.0, description="thermal-bridge surcharge W/(m2 K)")


class ComponentLoad(Strict):
    name: str
    h_t_w_k: float
    phi_w: float


class HeatLoadResponse(Strict):
    room: str
    theta_int_c: float
    theta_e_c: float
    phi_transmission_w: float
    phi_ventilation_w: float
    phi_total_w: float
    components: List[ComponentLoad]
    norm_compliant: bool
    note: str


# ------------------------------------------------------------ heating network
class NodeIn(Strict):
    id: str = Field(min_length=1, max_length=100)
    x: float = Field(description="mm")
    y: float = Field(description="mm")
    z: float = Field(default=0.0, description="mm")
    kind: Literal["source", "junction", "terminal"] = "junction"
    name: str = ""
    demand_w: float = Field(default=0.0, ge=0.0, description="terminal: design heat demand")
    dp_fixed_pa: float = Field(default=0.0, ge=0.0, description="terminal: device + valve at design flow")
    source_dp_pa: float = Field(default=0.0, ge=0.0, description="source: internal resistance")


class SegmentIn(Strict):
    id: str = Field(min_length=1, max_length=100)
    a: str = Field(min_length=1)
    b: str = Field(min_length=1)
    material: str = "copper"
    size: Optional[str] = Field(default=None, description="null = size it")
    zeta_extra: float = Field(default=0.0, ge=0.0, le=1000.0)
    system: str = "HEATING"


class NetworkIn(Strict):
    nodes: List[NodeIn] = Field(min_length=2, max_length=20000)
    segments: List[SegmentIn] = Field(min_length=1, max_length=20000)


class ZetaIn(Strict):
    elbow_90: Optional[float] = Field(default=None, ge=0.0)
    elbow_45: Optional[float] = Field(default=None, ge=0.0)
    tee_through: Optional[float] = Field(default=None, ge=0.0)
    tee_branch: Optional[float] = Field(default=None, ge=0.0)


class CriteriaIn(Strict):
    v_max: float = Field(default=0.7, gt=0.0, le=10.0)
    r_max: float = Field(default=150.0, gt=0.0, le=10000.0)
    min_d_inner_mm: float = Field(default=12.0, ge=0.0)
    zeta: ZetaIn = Field(default_factory=ZetaIn)


class ProjectIn(Strict):
    schema_version: Optional[int] = Field(default=None, ge=0, description="ignored; accepted for project files")
    name: str = "Untitled"
    supply_temp_c: float = Field(default=70.0, ge=0.0, le=100.0)
    return_temp_c: float = Field(default=55.0, ge=0.0, le=100.0)
    network: NetworkIn
    criteria: CriteriaIn = Field(default_factory=CriteriaIn)


class HeatingNetworkRequest(Strict):
    project: ProjectIn
    apply_sizes: bool = Field(default=True, description="write chosen sizes into the returned project")
    return_factor: float = Field(default=2.0, gt=0.0, le=4.0,
                                 description="path dp x factor = supply + return")


class SegmentOut(Strict):
    id: str
    material: str
    size: str
    d_inner_mm: float
    length_m: float
    m_dot_kg_s: float
    flow_l_h: float
    velocity_m_s: float
    reynolds: float
    r_pa_per_m: float
    zeta_sum: float
    dp_friction_pa: float
    dp_local_pa: float
    dp_total_pa: float
    warnings: List[str]


class TerminalOut(Strict):
    node_id: str
    demand_w: float
    m_dot_kg_s: float
    flow_l_h: float
    path: List[str]
    path_dp_pa: float
    excess_pa: float = Field(description="must be throttled at the valve (hydraulic balancing)")


class HeatingNetworkResponse(Strict):
    name: str
    supply_temp_c: float
    return_temp_c: float
    total_flow_kg_s: float
    total_flow_l_h: float
    pump_dp_pa: float
    pump_head_m: float
    index_terminal: str
    segments: List[SegmentOut]
    terminals: List[TerminalOut]
    sizes: Dict[str, str] = Field(description="segment id -> size label")
    warnings: List[str]


# -------------------------------------------------------------------- catalog
class PipeSizeOut(Strict):
    label: str
    d_outer_mm: float
    wall_mm: float
    d_inner_mm: float


class PipeSeriesOut(Strict):
    material: str
    description: str
    roughness_mm: float
    sizes: List[PipeSizeOut]


class CatalogResponse(Strict):
    series: List[PipeSeriesOut]
    note: str


# ------------------------------------------------------------------ knowledge
class KnowledgeSearchRequest(Strict):
    query: str = Field(min_length=2, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=50)
    mode: Literal["hybrid", "vector", "fulltext"] = "hybrid"
    category: Optional[str] = Field(default=None, max_length=100)
    section: Optional[str] = Field(default=None, max_length=100)
    file_type: Optional[str] = Field(default=None, max_length=20)
    source_file: Optional[str] = Field(default=None, max_length=500)
    quote_chars: int = Field(default=500, ge=80, le=4000)


class KnowledgeHit(Strict):
    rank: int
    score: float
    quote: str
    chapter: str = Field(description="heading path inside the document, e.g. '5 Bemessung > 5.2 Rohrweiten'")
    page: Optional[int]
    source_file: str
    file_type: str
    category: str
    section: str
    sha256_hash: str
    chunk_id: str
    matched_by: List[str]
    table: Optional[str] = Field(default=None, description="SQLite table holding the exact data")


class KnowledgeSearchResponse(Strict):
    query: str
    mode_used: str
    backend: str
    hits: List[KnowledgeHit]
    warnings: List[str]


class Passport(Strict):
    source_file: str
    file_type: str
    category: str
    section: str
    sha256_hash: str
    title: str
    size_bytes: int
    parser: str
    pages: Optional[int]
    n_chunks: int
    tables: List[str]
    outputs: List[str]
    ingested_at: str
    warnings: List[str]


class KnowledgeSourcesResponse(Strict):
    documents: List[Passport]


# --------------------------------------------------------------------- tables
class ColumnInfo(Strict):
    name: str
    original: str
    type: Literal["REAL", "INTEGER", "TEXT"]


class TableInfo(Strict):
    table: str
    source_file: str
    sheet: str
    sha256_hash: str
    n_rows: int
    columns: List[ColumnInfo]


class TablesResponse(Strict):
    tables: List[TableInfo]


Scalar = Union[float, str]


class Condition(Strict):
    column: str = Field(min_length=1, max_length=100)
    op: Literal["=", "!=", "<", "<=", ">", ">=", "like", "in"] = "="
    value: Union[Scalar, List[Scalar]]


class TableQueryRequest(Strict):
    table: str = Field(min_length=1, max_length=100)
    columns: Optional[List[str]] = Field(default=None, max_length=200)
    where: List[Condition] = Field(default_factory=list, max_length=20)
    order_by: Optional[str] = Field(default=None, max_length=100)
    descending: bool = False
    limit: int = Field(default=100, ge=1, le=1000)
    offset: int = Field(default=0, ge=0)


class TableQueryResponse(Strict):
    table: str
    columns: List[str]
    rows: List[Dict[str, Union[int, float, str, None]]]
    n_matching: int
