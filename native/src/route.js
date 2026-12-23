// The routing of all services (1-2 s) runs on a second thread. The editor keeps the last result until the new one is there.
{
  let lastKey = null, last = null, asked = null, next = null;
  const pack = P => JSON.stringify({ nodes: P.nodes, segs: P.segs, supply_temp_c: P.supply_temp_c, return_temp_c: P.return_temp_c, criteria: P.criteria, building: P.building });
  const start = k => { if (native.work(k)) { asked = k; next = null; } else next = k; };
  globalThis.buildSystems = P => { const k = pack(P); if (k !== lastKey && k !== asked) start(k); else if (k === asked) next = null; return last; };
  globalThis.__routed = json => {
    const S = JSON.parse(json); lastKey = asked; asked = null;
    if (S) { const B = __otga.P.building; if (S.site && S.site.drain) S.site.drain.L = siteLayout(B, wallLayout(B, buildingGeometry(B))); last = S; }
    if (next) { const k = next; next = null; if (k !== lastKey) start(k); }
    __otga.commit();
  };
}
