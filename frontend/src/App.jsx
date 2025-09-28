// src/App.jsx
import React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Layout from "./layout/Layout";
import { getClaims } from "./lib/api";
import ClaimTable from "./components/ClaimTable";
import ClaimDetailDrawer from "./components/ClaimDetailDrawer";
import NewClaimModal from "./components/NewClaimModal";
import Analytics from "./pages/Analytics";

// --- tiny helper for hash routing ---
function useHashRoute() {
  const [path, setPath] = useState(window.location.hash || "#/dashboard");
  useEffect(() => {
    const handle = () => setPath(window.location.hash || "#/dashboard");
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, []);
  return path;
}

function KpiCard({ title, value }) {
  return (
    <div className="kpi-card">
      <div className="kpi-title">{title}</div>
      <div className="kpi-value">{value}</div>
    </div>
  );
}

const SETTLEMENT_STAGES = new Set(["SettlementProcessing", "CaseClosure"]);

export default function App() {
  // ---- state (claims dashboard) ----
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [stageSel, setStageSel] = useState(""); // "" = all
  const [showNew, setShowNew] = useState(false);
  const [selectedId, setSelectedId] = useState(null); // selected claim id

  const route = useHashRoute();
  const newBtnRef = useRef(null); // return focus here when modal closes

  // ---- data load (claims) ----
  const reload = async () => {
    setLoading(true);
    try {
      const data = await getClaims();
      setClaims(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("Failed to load claims:", e);
      setClaims([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!route.startsWith("#/analytics")) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  // ---- filtering + KPIs (dashboard) ----
  const filtered = useMemo(() => {
    let arr = claims || [];
    if (q.trim()) {
      const s = q.trim().toLowerCase();
      arr = arr.filter(
        (c) =>
          (c.policyHolder || "").toLowerCase().includes(s) ||
          (c.policyNumber || "").toLowerCase().includes(s) ||
          String(c.stage || "").toLowerCase().includes(s)
      );
    }
    if (stageSel) {
      arr = arr.filter((c) => String(c.stage) === stageSel);
    }
    return arr;
  }, [claims, q, stageSel]);

  const kpis = useMemo(
    () => ({
      open: (claims || []).filter((c) => (c.status ?? "Open") === "Open").length,
      inCollection: (claims || []).filter((c) => String(c.stage) === "DocumentCollection").length,
      inSettlement: (claims || []).filter((c) => SETTLEMENT_STAGES.has(String(c.stage))).length,
    }),
    [claims]
  );

  // ---- page content (simple routing) ----
  let page;
  if (route.startsWith("#/analytics")) {
    page = <Analytics />;
  } else {
    page = (
      <>
        <div className="page-header">
          <div>
            <h1 className="title">Claims Dashboard</h1>
            <div className="subtitle">10-stage workflow, professional UI</div>
          </div>
          <div className="header-actions">
            <button
              className="btn ghost"
              onClick={() => {
                window.location.hash = "#/analytics";
              }}
            >
              Analytics ->
            </button>
            <button
              ref={newBtnRef}
              className="btn primary"
              onClick={() => setShowNew(true)}
            >
              + New Claim
            </button>
            <button className="btn ghost" onClick={reload} disabled={loading}>
              Reload
            </button>
          </div>
        </div>

        <div className="kpi-grid">
          <KpiCard title="Open claims" value={kpis.open} />
          <KpiCard title="In document collection" value={kpis.inCollection} />
          <KpiCard title="In settlement / closure" value={kpis.inSettlement} />
        </div>

        <div className="controls">
          <input
            className="input"
            placeholder="Search by holder, policy #, or stage..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="select"
            value={stageSel}
            onChange={(e) => setStageSel(e.target.value)}
          >
            <option value="">All stages</option>
            {[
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
            ].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button className="btn ghost" onClick={reload} disabled={loading}>
            Refresh
          </button>
        </div>

        <ClaimTable
          rows={filtered}
          loading={loading}
          onSelect={(row) => setSelectedId(row?.id ?? row?.Id)}
        />
      </>
    );
  }

  // ---- render ----
  return (
    <Layout>
      {page}

      <ClaimDetailDrawer
        id={selectedId}
        onClose={() => setSelectedId(null)}
        onChanged={reload}
      />
      <NewClaimModal
        open={showNew}
        onClose={() => setShowNew(false)}
        onCreated={reload}
        returnFocusRef={newBtnRef}
      />
    </Layout>
  );
}
