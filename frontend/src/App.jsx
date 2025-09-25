// src/App.jsx
import React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Layout from "./layout/Layout";
import {
  getClaims,
  getAnalyticsSummary,
  getAnalyticsSeries,
  getStageBreakdown,
  getCycleTimes,
} from "./lib/api";
import ClaimTable from "./components/ClaimTable";
import ClaimDetailDrawer from "./components/ClaimDetailDrawer";
import NewClaimModal from "./components/NewClaimModal";

/* ---------------- ErrorBoundary for charts ---------------- */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, err: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, err: error };
  }
  componentDidCatch(error) {
    console.error("Chart render error:", error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ padding: 12 }}>
          <div className="kpi-title" style={{ marginBottom: 6 }}>
            Chart unavailable
          </div>
          <div className="text-sm">
            The chart library failed to render. The data below is still available.
          </div>
          {this.props.fallback}
        </div>
      );
    }
    return this.props.children;
  }
}

/* ---------------- Lazy load Recharts ---------------- */
function useRecharts() {
  const [R, setR] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let mounted = true;
    import("recharts")
      .then((mod) => mounted && setR(mod))
      .catch((e) => {
        console.error("Failed to load recharts:", e);
        setErr(e);
      });
    return () => {
      mounted = false;
    };
  }, []);
  return { R, err };
}

// --- tiny helper for hash routing ---
function useHashRoute() {
  const [path, setPath] = useState(window.location.hash || "#/dashboard");
  useEffect(() => {
    const h = () => setPath(window.location.hash || "#/dashboard");
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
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
  const [selectedId, setSelectedId] = useState(null); // <— the only selection state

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

  // ============================
  // Analytics page state & load
  // ============================
  const [from, setFrom] = useState(""); // YYYY-MM-DD
  const [to, setTo] = useState(""); // YYYY-MM-DD
  const [summary, setSummary] = useState(null);
  const [series, setSeries] = useState([]);
  const [stages, setStages] = useState([]);
  const [cycle, setCycle] = useState(null);
  const [aLoading, setALoading] = useState(false);
  const [aError, setAError] = useState("");
  const { R, err: rechartsErr } = useRecharts();

  const loadAnalytics = async () => {
    setALoading(true);
    setAError("");
    try {
      const [s, ts, sb, ct] = await Promise.all([
        getAnalyticsSummary(from, to),
        getAnalyticsSeries("day", from, to),
        getStageBreakdown(),
        getCycleTimes(),
      ]);
      setSummary(s ?? null);
      setSeries(Array.isArray(ts) ? ts : []);
      setStages(Array.isArray(sb) ? sb : []);
      setCycle(ct ?? null);
    } catch (e) {
      console.error("Analytics load failed:", e);
      setAError((e && e.message) || "Failed to load analytics");
      setSummary(null);
      setSeries([]);
      setStages([]);
      setCycle(null);
    } finally {
      setALoading(false);
    }
  };

  useEffect(() => {
    if (route.startsWith("#/analytics")) loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, from, to]);

  // ---- page content (simple routing) ----
  let page;
  if (route.startsWith("#/analytics")) {
    const LineChartUI =
      R && (
        <R.ResponsiveContainer>
          <R.LineChart data={series || []}>
            <R.XAxis
              dataKey="date"
              tickFormatter={(d) => (d ? new Date(d).toLocaleDateString() : "")}
            />
            <R.YAxis allowDecimals={false} />
            <R.Tooltip labelFormatter={(d) => (d ? new Date(d).toLocaleDateString() : "")} />
            <R.Line type="monotone" dataKey="count" />
          </R.LineChart>
        </R.ResponsiveContainer>
      );

    const BarChartUI =
      R && (
        <R.ResponsiveContainer>
          <R.BarChart data={stages || []}>
            <R.XAxis dataKey="stage" />
            <R.YAxis allowDecimals={false} />
            <R.Tooltip />
            <R.Bar dataKey="count" />
          </R.BarChart>
        </R.ResponsiveContainer>
      );

    page = (
      <div style={{ padding: 16 }}>
        <div className="page-header">
          <div>
            <h1 className="title">Analytics</h1>
            <div className="subtitle">Trends, stage distribution & cycle time</div>
          </div>
          <div className="header-actions">
            <button
              className="btn ghost"
              onClick={() => {
                window.location.hash = "#/dashboard";
              }}
            >
              ← Back to Dashboard
            </button>
            <button className="btn ghost" onClick={loadAnalytics} disabled={aLoading}>
              ⟳
            </button>
          </div>
        </div>

        {/* Date filters */}
        <div className="controls" style={{ gap: 12 }}>
          <div>
            <label className="kpi-title">From</label>
            <input
              className="input"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="kpi-title">To</label>
            <input
              className="input"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <button className="btn ghost" onClick={loadAnalytics} disabled={aLoading}>
            Apply
          </button>
        </div>

        {/* Errors / loading */}
        {aError && (
          <div className="card" style={{ marginTop: 12, padding: 12, color: "#a00" }}>
            {aError}
          </div>
        )}
        {aLoading && (
          <div className="card" style={{ marginTop: 12, padding: 12 }}>
            Loading analytics…
          </div>
        )}

        {/* KPI tiles */}
        {summary && (
          <div className="kpi-grid" style={{ marginTop: 16 }}>
            <KpiCard title="Total claims" value={summary.totalClaims} />
            <KpiCard title="Open claims" value={summary.openClaims} />
            <KpiCard title="Avg cycle time (days)" value={summary.avgCycleTimeDays} />
            <KpiCard title="Fraud flagged" value={summary.fraudFlagged} />
          </div>
        )}

        {/* Claims per day (line) */}
        <div className="card" style={{ padding: 16, marginTop: 16 }}>
          <div className="kpi-title" style={{ marginBottom: 8 }}>
            Claims per day
          </div>
          <div style={{ width: "100%", height: 280 }}>
            <ErrorBoundary
              fallback={
                <pre style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(series || [], null, 2)}
                </pre>
              }
            >
              {R && !rechartsErr ? (
                LineChartUI
              ) : (
                <pre style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(series || [], null, 2)}
                </pre>
              )}
            </ErrorBoundary>
          </div>
        </div>

        {/* Stage breakdown (bar) */}
        <div className="card" style={{ padding: 16, marginTop: 16 }}>
          <div className="kpi-title" style={{ marginBottom: 8 }}>
            Stage breakdown
          </div>
          <div style={{ width: "100%", height: 320 }}>
            <ErrorBoundary
              fallback={
                <ul style={{ marginTop: 8 }}>
                  {(stages || []).map((x, i) => (
                    <li key={`${x?.stage ?? "stage"}-${i}`}>
                      {x.stage}: <b>{x.count}</b>
                    </li>
                  ))}
                </ul>
              }
            >
              {R && !rechartsErr ? (
                BarChartUI
              ) : (
                <ul style={{ marginTop: 8 }}>
                  {(stages || []).map((x, i) => (
                    <li key={`${x?.stage ?? "stage"}-${i}`}>
                      {x.stage}: <b>{x.count}</b>
                    </li>
                  ))}
                </ul>
              )}
            </ErrorBoundary>
          </div>
        </div>

        {/* Cycle time stats */}
        {cycle && (
          <div className="card" style={{ padding: 16, marginTop: 16 }}>
            <div className="kpi-title" style={{ marginBottom: 8 }}>
              Cycle time (days)
            </div>
            <ul className="kpi-grid">
              <KpiCard title="Mean" value={cycle.meanDays} />
              <KpiCard title="Median" value={cycle.medianDays} />
              <KpiCard title="P95" value={cycle.p95Days} />
              <KpiCard title="Samples" value={cycle.sampleSize} />
            </ul>
          </div>
        )}
      </div>
    );
  } else {
    // Dashboard / Claims
    page = (
      <>
        <div className="page-header">
          <div>
            <h1 className="title">Claims Dashboard</h1>
            <div className="subtitle">10-stage workflow • professional UI</div>
          </div>
          <div className="header-actions">
            <button
              className="btn ghost"
              onClick={() => {
                window.location.hash = "#/analytics";
              }}
            >
              Analytics →
            </button>
            <button
              ref={newBtnRef}
              className="btn primary"
              onClick={() => setShowNew(true)}
            >
              + New Claim
            </button>
            <button className="btn ghost" onClick={reload} disabled={loading}>
              ⟳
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
          onSelect={(row) => setSelectedId(row?.id ?? row?.Id)} // handle both cases
        />
      </>
    );
  }

  // ---- render ----
  return (
    <Layout>
      {page}

      {/* Drawer + New Claim modal */}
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
