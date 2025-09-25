// src/components/ClaimDetailDrawer.jsx
import React, { useEffect, useRef, useState } from "react";
import { getClaim, advance, getDocUploadUrl, confirmDocUpload } from "../lib/api";

const STAGES = [
  "InitialFiling",
  "DocumentCollection",
  "PreliminaryReview",
  "Investigation",
  "MedicalReview",
  "DamageAssessment",
  "FraudCheck",
  "ApprovalOrDenial",
  "SettlementProcessing",
  "CaseClosure",
];

export default function ClaimDetailDrawer({ id, onClose, onChanged }) {
  // ---- hooks (always in the same order, every render) ----
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [pct, setPct] = useState(0);
  const fileRef = useRef(null);

  // Load claim when id changes (DO NOT early-return before declaring hooks)
  useEffect(() => {
    setErr("");
    setInfo("");
    if (!id) {
      setDetail(null);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    (async () => {
      setLoading(true);
      try {
        const d = await getClaim(id);
        setDetail(d || null);
      } catch (e) {
        setErr(e?.message || "Failed to load claim.");
        setDetail(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // ---- derived (no hooks; computed each render) ----
  const stage = String(detail?.stage ?? "");
  const docs = detail?.documents ?? [];
  const currentIndex = Math.max(0, STAGES.indexOf(stage));
  const needsTwoDocs = stage === "DocumentCollection" && docs.length < 2;

  async function reloadDetail() {
    if (!id) return;
    const d = await getClaim(id);
    setDetail(d || null);
  }

  async function onAdvance() {
    if (!id) return;
    setErr("");
    setInfo("");
    if (needsTwoDocs) {
      setErr("Need at least 2 documents before Preliminary Review.");
      return;
    }
    setBusy(true);
    try {
      await advance(id);
      await reloadDetail();
      onChanged?.();
    } catch (e) {
      setErr(e?.message || "Advance failed.");
    } finally {
      setBusy(false);
    }
  }

  function putToS3WithProgress(url, file) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url, true);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) setPct(Math.round((ev.loaded / ev.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`S3 upload failed: ${xhr.status}`));
      };
      xhr.onerror = () => reject(new Error("Network error during upload"));
      xhr.send(file);
    });
  }

  async function onUploadFile() {
    setErr("");
    setInfo("");
    const file = fileRef.current?.files?.[0];
    if (!id || !file) {
      setErr("Choose a file first.");
      return;
    }
    setBusy(true);
    setPct(0);
    try {
      const { key, uploadUrl } = await getDocUploadUrl(id, {
        fileName: file.name,
        contentType: file.type,
        size: file.size,
      });

      await putToS3WithProgress(uploadUrl, file);

      await confirmDocUpload(id, {
        key,
        fileName: file.name,
        contentType: file.type,
        size: file.size,
      });

      if (fileRef.current) fileRef.current.value = "";
      await reloadDetail();
      onChanged?.();
      setInfo("Document uploaded.");
    } catch (e) {
      setErr(e?.message || "Upload failed.");
      console.error(e);
    } finally {
      setBusy(false);
      setPct(0);
    }
  }

  // After all hooks are declared, it's safe to conditionally render:
  if (!id) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        right: 0,
        width: "min(440px, 95vw)",
        height: "100vh",
        background: "#fff",
        borderLeft: "1px solid #e5e7eb",
        boxShadow: "0 10px 30px rgba(0,0,0,.18)",
        zIndex: 2147483647,
        overflowY: "auto",
        padding: 16,
      }}
      role="dialog"
      aria-modal="true"
    >
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            {detail?.policyHolder || "Claim"}
          </div>
          {stage && (
            <span
              style={{
                display: "inline-block",
                marginTop: 6,
                padding: "2px 10px",
                borderRadius: 999,
                background: "#eef2ff",
                color: "#4f46e5",
                fontSize: 12,
              }}
            >
              {stage}
            </span>
          )}
        </div>
        <div>
          <button className="btn ghost" onClick={reloadDetail} disabled={loading}>
            ⟳
          </button>
          <button className="btn ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      {/* Progress */}
      <div className="card" style={{ marginTop: 12, padding: 12 }}>
        <div className="kpi-title" style={{ marginBottom: 8 }}>Progress</div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {STAGES.map((s, i) => (
            <div key={s} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 999,
                  background: i <= currentIndex ? "#3b82f6" : "#d1d5db",
                }}
                title={s}
              />
              {i < STAGES.length - 1 && (
                <div
                  style={{
                    width: 28,
                    height: 2,
                    background: i < currentIndex ? "#3b82f6" : "#e5e7eb",
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Alerts */}
      {detail?.stage === "CaseClosure" && (
        <div style={{ marginTop: 12, background: "#fee2e2", color: "#991b1b", padding: 10, borderRadius: 10 }}>
          Already closed.
        </div>
      )}
      {err && (
        <div style={{ marginTop: 12, background: "#fee2e2", color: "#991b1b", padding: 10, borderRadius: 10 }}>
          {err}
        </div>
      )}
      {info && (
        <div style={{ marginTop: 12, background: "#ecfeff", color: "#0e7490", padding: 10, borderRadius: 10 }}>
          {info}
        </div>
      )}

      {/* Actions */}
      <div className="card" style={{ marginTop: 12, padding: 12 }}>
        <div className="kpi-title" style={{ marginBottom: 8 }}>Actions</div>
        <button
          className="btn primary"
          onClick={onAdvance}
          disabled={busy || loading || detail?.stage === "CaseClosure"}
        >
          Advance Stage
        </button>
        {needsTwoDocs && (
          <div style={{ marginTop: 8, color: "#b45309" }}>
            ⚠️ Need at least <b>2 documents</b> before leaving <b>Document Collection</b>.
          </div>
        )}
      </div>

      {/* Documents */}
      <div className="card" style={{ marginTop: 12, padding: 12 }}>
        <div className="kpi-title" style={{ marginBottom: 8 }}>Documents</div>
        {docs.length === 0 ? (
          <div>No documents yet.</div>
        ) : (
          <ul style={{ marginTop: 6 }}>
            {docs.map((d, i) => {
              const k = d?.id ?? d?.s3Key ?? `${d?.name ?? "doc"}-${i}`;
              return (
                <li key={k}>
                  {d?.name || "(unnamed)"}{" "}
                  <span style={{ color: "#6b7280" }}>
                    {d?.contentType ? `• ${d.contentType}` : ""}
                    {typeof d?.size === "number" ? ` • ${d.size} bytes` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10 }}>
          <input ref={fileRef} type="file" />
          <button className="btn primary" onClick={onUploadFile} disabled={busy || loading}>
            {busy ? "Uploading…" : "Upload"}
          </button>
        </div>

        {busy && (
          <div
            style={{
              marginTop: 10,
              width: "100%",
              height: 8,
              background: "#eef2ff",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${pct}%`,
                height: "100%",
                background: "#3b82f6",
                transition: "width 120ms linear",
              }}
            />
          </div>
        )}
      </div>

      {/* History */}
      <div className="card" style={{ marginTop: 12, padding: 12 }}>
        <div className="kpi-title" style={{ marginBottom: 8 }}>Stage history</div>
        {!(detail?.history?.length > 0) ? (
          <div className="text-muted">No transitions yet.</div>
        ) : (
          <ul>
            {detail.history.map((h, i) => {
              const k = h?.id ?? `${h?.from ?? ""}-${h?.to ?? ""}-${h?.atUtc ?? i}`;
              return (
                <li key={k}>
                  {String(h.from)} → {String(h.to)} •{" "}
                  {h?.atUtc ? new Date(h.atUtc).toLocaleString() : ""}
                  {h?.note ? ` • ${h.note}` : ""}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
