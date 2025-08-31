import { useMemo, useState } from "react";

export default function ClaimTable({ rows = [], loading = false, onSelect, pageSize = 10 }) {
  // Always coerce to an array to avoid “is not iterable”
  const data = Array.isArray(rows) ? rows : [];
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, page, pageSize]);

  const initials = (name = "") =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((s) => s[0]?.toUpperCase())
      .slice(0, 2)
      .join("") || "•";

  return (
    <div className="table-card">
      <div className="table">
        <div className="thead">
          <div>POLICY HOLDER</div>
          <div>POLICY #</div>
          <div>STAGE</div>
          <div>UPDATED ▾</div>
        </div>

        <div className="tbody">
          {loading ? (
            <div className="row">
              <div className="cell" style={{ gridColumn: "1 / -1" }}>Loading…</div>
            </div>
          ) : paged.length === 0 ? (
            <div className="row">
              <div className="cell" style={{ gridColumn: "1 / -1" }}>No records</div>
            </div>
          ) : (
            paged.map((r) => (
              <div className="row hover" key={r.id} onClick={() => onSelect?.(r)}>
                <div className="cell">
                  <span className="avatar">{initials(r.policyHolder)}</span>
                  {r.policyHolder}
                </div>
                <div className="cell">{r.policyNumber}</div>
                <div className="cell stage">
                  <span className="pill">{String(r.stage)}</span>
                  {String(r.stage) === "DocumentCollection" && (r.documentCount ?? 0) < 2 && (
                    <span className="pill warn" style={{ marginLeft: 8 }}>Needs 2 docs</span>
                  )}
                </div>
                <div className="cell">{new Date(r.lastUpdatedUtc).toLocaleString()}</div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="pager">
        <button className="btn ghost" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
          Prev
        </button>
        <span className="meta">Page {page} / {totalPages}</span>
        <button className="btn ghost" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
          Next
        </button>
      </div>
    </div>
  );
}
