import { useEffect, useState } from "react";
import { getClaim, addDoc, advance } from "../lib/api";

export default function ClaimDetailDrawer({ id, onClose, onChanged }) {
  const [claim, setClaim] = useState(null);
  const [doc, setDoc] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [actioning, setActioning] = useState(false); // disable buttons during actions

  // load when the drawer opens or id changes
  useEffect(() => {
    if (!id) { setClaim(null); setError(""); return; }
    let cancelled = false;
    (async () => {
      setLoading(true); setError("");
      try {
        const data = await getClaim(id);
        if (!cancelled) setClaim(data);
      } catch (e) {
        if (!cancelled) { setError(e?.message ?? "Failed to load claim"); setClaim(null); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const pct = (stage) => {
    if (!stage) return 0;
    const list = ["initial","document","preliminary","investigation","medical","damage","fraud","approval","settlement","closure"];
    const i = list.findIndex(k => String(stage).toLowerCase().includes(k));
    return Math.max(0, Math.min(100, Math.round(((i + 1) / list.length) * 100)));
  };

  const onAddDoc = async () => {
    const name = doc.trim();
    if (!id || !name || actioning) return;
    try {
      setActioning(true); setError("");
      // backend returns updated ClaimDetailDto
      const updated = await addDoc(id, name);
      setClaim(updated);
      setDoc("");
      onChanged?.(); // refresh table/KPIs in parent
    } catch (e) {
      setError(e?.message ?? "Failed to add document");
    } finally {
      setActioning(false);
    }
  };

  const onAdvance = async () => {
    if (!id || actioning) return;
    try {
      setActioning(true); setError("");
      // backend returns updated ClaimDetailDto
      const updated = await advance(id);
      setClaim(updated);
      onChanged?.(); // reflect new stage in list/KPIs
    } catch (e) {
      setError(e?.message ?? "Advance failed");
    } finally {
      setActioning(false);
    }
  };

  const onDocKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onAddDoc();
    }
  };

  return (
    <div className={`drawer ${id ? "open" : ""}`}>
      <div className="drawer-header">
        <div>
          <div style={{ fontWeight: 800 }}>Claim detail</div>
          {claim && <div className="meta">{claim.policyHolder} • {claim.policyNumber}</div>}
        </div>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>

      <div className="drawer-body">
        {loading && <div className="meta">Loading...</div>}
        {!loading && error && <div className="meta" style={{ color: "#b91c1c" }}>⚠ {error}</div>}
        {!loading && !error && !claim && <div className="meta">Select a claim to view details.</div>}

        {!loading && !error && claim && (
          <>
            <div className="meta" style={{ marginBottom: 6 }}>
              Stage: <b>{claim.stage}</b>
            </div>
            <div className="progress" style={{ marginBottom: 8 }}>
              <div style={{ width: `${pct(claim.stage)}%` }} />
            </div>

            {typeof claim.fraudScore === "number" && (
              <div className="meta" style={{ marginBottom: 10 }}>
                Fraud risk score: <b>{claim.fraudScore.toFixed(2)}</b> (0 low – 1 high)
              </div>
            )}

            <h3 style={{ margin: "16px 0 8px" }}>Documents</h3>
            <ul style={{ paddingLeft: 18 }}>
              {(claim.documents ?? []).map((d, i) => (
                <li key={i}>{typeof d === "string" ? d : (d?.name ?? "")}</li>
              ))}
            </ul>
            <div className="stack" style={{ marginTop: 8 }}>
              <input
                className="input"
                placeholder="e.g. ClaimForm.pdf"
                value={doc}
                onChange={(e) => setDoc(e.target.value)}
                onKeyDown={onDocKeyDown}
              />
              <button
                className="btn ghost"
                onClick={onAddDoc}
                disabled={!doc.trim() || actioning}
                title={!doc.trim() ? "Enter a document name" : "Add document"}
              >
                {actioning ? "Working..." : "Add Doc"}
              </button>
            </div>

            <div className="stack" style={{ marginTop: 14 }}>
              <button className="btn primary" onClick={onAdvance} disabled={actioning}>
                {actioning ? "Advancing..." : "Advance Stage"}
              </button>
              <div className="meta">
                Status: <b>{claim.status}</b> • Updated: {new Date(claim.lastUpdatedUtc).toLocaleString()}
              </div>
            </div>

            <h3 style={{ margin: "16px 0 8px" }}>History</h3>
            {(!claim.history || claim.history.length === 0) ? (
              <div className="meta">No transitions yet.</div>
            ) : (
              <ol style={{ paddingLeft: 18 }}>
                {claim.history.map((h, i) => (
                  <li key={i}>
                    {new Date(h.atUtc).toLocaleString()} — {h.from} → {h.to} — {h.note}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </div>
  );
}
