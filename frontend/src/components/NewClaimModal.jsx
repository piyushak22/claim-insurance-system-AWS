import { useEffect, useRef, useState } from "react";
import { createClaim } from "../lib/api";

export default function NewClaimModal({ open, onClose, onCreated, returnFocusRef }) {
  const [holder, setHolder] = useState("");
  const [policy, setPolicy] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const modalRef = useRef(null);

  const closeAndRestoreFocus = () => {
    const active = document.activeElement;
    if (active && modalRef.current?.contains(active)) active.blur();
    onClose?.();
    queueMicrotask(() => { try { returnFocusRef?.current?.focus(); } catch {} });
  };

  // Always declare hooks; only run the listener when `open` is true.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && !saving && closeAndRestoreFocus();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, saving]); // safe: hook count/order never changes

  // After hooks are declared, it’s safe to conditionally render nothing
  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!holder.trim() || !policy.trim()) return;
    try {
      setSaving(true);
      setErr("");
      await createClaim({ policyHolder: holder.trim(), policyNumber: policy.trim() });
      setHolder(""); setPolicy("");
      onCreated?.();
      closeAndRestoreFocus();
    } catch (e2) {
      setErr(e2?.message || "Failed to create claim");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal-backdrop open" onClick={closeAndRestoreFocus} />
      <div className="modal open" ref={modalRef}>
        <div className="modal-card" role="dialog" aria-modal="true" aria-label="New Claim">
          <div className="modal-header">
            <h3 style={{ margin: 0 }}>New Claim</h3>
            <button type="button" className="btn ghost" onClick={closeAndRestoreFocus} aria-label="Close">✕</button>
          </div>

          <form onSubmit={submit} style={{ marginTop: 12, display: "grid", gap: 10 }}>
            <input
              className="input"
              placeholder="Policy holder"
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
              autoFocus
            />
            <input
              className="input"
              placeholder="Policy #"
              value={policy}
              onChange={(e) => setPolicy(e.target.value)}
            />
            {err && <div className="meta" style={{ color: "#b91c1c" }}>⚠ {err}</div>}

            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={closeAndRestoreFocus}>Cancel</button>
              <button className="btn primary" type="submit" disabled={saving}>
                {saving ? "Creating…" : "Create"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
