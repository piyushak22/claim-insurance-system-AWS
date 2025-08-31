import { useEffect, useState } from "react";
import { getClaim, addDoc, advance } from "../lib/api";
import { ProgressBar } from "./ProgressBar";

export function ClaimDetail({ claimId, onClose }) {
  const [claim, setClaim] = useState(null);
  const [doc, setDoc] = useState("");
  const [error, setError] = useState("");

  const reload = () => getClaim(claimId).then(setClaim);
  useEffect(() => { reload(); }, [claimId]);

  if (!claim) return <div className="meta">Loading…</div>;

  const onAddDoc = async () => {
    setError("");
    if (!doc.trim()) return;
    await addDoc(claim.id, doc.trim());
    setDoc("");
    reload();
  };

  const onAdvance = async () => {
    setError("");
    try {
      await advance(claim.id);
      reload();
    } catch (e) {
      setError(e.message || "Advance failed");
    }
  };

  const atClosure = claim.stage.toLowerCase().includes("closure");

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
        <h2 style={{ margin:0 }}>
          Claim • <b>{claim.policyHolder}</b> ({claim.policyNumber})
        </h2>
        <button className="btn secondary" onClick={onClose}>Close</button>
      </div>

      <ProgressBar stage={claim.stage} />

      <h3 className="section-title">Documents</h3>
      <ul className="list">
        {claim.documents.map((d, i) => <li key={i}>{d}</li>)}
      </ul>

      <div className="stack" style={{ marginTop:8 }}>
        <input
          className="input"
          value={doc}
          onChange={(e) => setDoc(e.target.value)}
          placeholder="e.g. ClaimForm.pdf"
          style={{ flex: 1, minWidth: 240 }}
        />
        <button className="btn secondary" onClick={onAddDoc}>Add Doc</button>
      </div>

      <div className="stack" style={{ marginTop:16 }}>
        <button className={`btn ${atClosure ? "btn-danger" : ""}`} onClick={onAdvance} disabled={atClosure}>
          {atClosure ? "Closed" : "Advance Stage"}
        </button>
        <div className="meta">
          Status: <b>{claim.status}</b> • Updated: {new Date(claim.lastUpdatedUtc).toLocaleString()}
        </div>
      </div>

      {error && (
        <div className="meta" style={{ color:"#b91c1c", marginTop:8 }}>
          ⚠ {error}
        </div>
      )}

      <h3 className="section-title">History</h3>
      {claim.history.length === 0 ? (
        <div className="meta">No transitions yet.</div>
      ) : (
        <ol className="list">
          {claim.history.map((h, i) => (
            <li key={i}>
              {new Date(h.atUtc).toLocaleString()} — {h.from} → {h.to} — {h.note}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
