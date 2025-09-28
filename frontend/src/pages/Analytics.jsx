import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAnalyticsSummary,
  getAnalyticsSeries,
  getStageBreakdown,
  getCycleTimes,
} from "../lib/api";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from "recharts";

const QUICK_RANGES = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "ytd", label: "Year to date" },
];

const BUCKET_OPTIONS = [
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];

const KPI_CONFIG = [
  { key: "totalClaims", label: "Total claims" },
  { key: "openClaims", label: "Open claims" },
  { key: "closedClaims", label: "Closed claims" },
  { key: "avgCycleTimeDays", label: "Avg cycle (days)", invert: true },
  { key: "fraudFlagged", label: "Fraud flagged" },
];

const STAGE_COLORS = {
  InitialFiling: "#60a5fa",
  PreliminaryReview: "#818cf8",
  Investigation: "#38bdf8",
  FraudCheck: "#f97316",
  SettlementProcessing: "#34d399",
  CaseClosure: "#64748b",
};

export default function Analytics() {
  const defaultRange = useMemo(() => getPresetRange("30d"), []);
  const [from, setFrom] = useState(defaultRange.from);
  const [to, setTo] = useState(defaultRange.to);
  const [rangeKey, setRangeKey] = useState("30d");
  const [bucket, setBucket] = useState("day");

  const [summary, setSummary] = useState(null);
  const [previousSummary, setPreviousSummary] = useState(null);
  const [seriesRaw, setSeriesRaw] = useState([]);
  const [stagesRaw, setStagesRaw] = useState([]);
  const [cycle, setCycle] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchAnalytics = useCallback(
    async (rangeFrom, rangeTo) => {
      if (!rangeFrom || !rangeTo) return;

      setLoading(true);
      setError("");
      try {
        const [summaryRes, seriesRes, stagesRes, cycleRes] = await Promise.all([
          getAnalyticsSummary(rangeFrom, rangeTo),
          getAnalyticsSeries("day", rangeFrom, rangeTo),
          getStageBreakdown(),
          getCycleTimes(rangeFrom, rangeTo),
        ]);

        setSummary(summaryRes);
        setSeriesRaw(Array.isArray(seriesRes) ? seriesRes : []);
        setStagesRaw(Array.isArray(stagesRes) ? stagesRes : []);
        setCycle(cycleRes);

        const previousRange = getPreviousRange(rangeFrom, rangeTo);
        if (previousRange) {
          const prev = await getAnalyticsSummary(
            previousRange.from,
            previousRange.to
          );
          setPreviousSummary(prev);
        } else {
          setPreviousSummary(null);
        }

        setLastUpdated(new Date());
      } catch (err) {
        setError(err?.message || "Unable to load analytics right now.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchAnalytics(from, to);
  }, [from, to, fetchAnalytics]);

  const trendData = useMemo(
    () => buildTrend(seriesRaw, bucket),
    [seriesRaw, bucket]
  );

  const stageData = useMemo(() => {
    const total = stagesRaw.reduce((acc, item) => acc + (item.count || 0), 0);
    return stagesRaw.map((item) => {
      const percent = total > 0 ? (item.count / total) * 100 : 0;
      return {
        ...item,
        percent,
        fill: STAGE_COLORS[item.stage] || "#94a3b8",
      };
    });
  }, [stagesRaw]);

  const kpis = useMemo(() => {
    if (!summary) return [];
    return KPI_CONFIG.map((cfg) => {
      const value = getKpiValue(cfg.key, summary);
      const previousValue = previousSummary
        ? getKpiValue(cfg.key, previousSummary)
        : null;
      return {
        ...cfg,
        value,
        previousValue,
        delta: previousSummary ? computeDelta(value, previousValue) : null,
      };
    });
  }, [summary, previousSummary]);

  const handleQuickRange = (key) => {
    setRangeKey(key);
    const preset = getPresetRange(key);
    setFrom(preset.from);
    setTo(preset.to);
  };

  const handleDateChange = (setter) => (event) => {
    setRangeKey("custom");
    setter(event.target.value);
  };

  const refresh = () => {
    fetchAnalytics(from, to);
  };

  return (
    <div className="analytics-page">
      <header className="analytics-header">
        <div>
          <h1 className="analytics-title">Analytics</h1>
          <p className="analytics-subtitle">
            Trends, stage distribution, and cycle time insights.
          </p>
        </div>
        <div className="analytics-header-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              window.location.hash = "#/dashboard";
            }}
            disabled={loading}
          >
            Back to Dashboard
          </button>
          {lastUpdated && (
            <span className="analytics-updated">
              Last updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
          <button
            className="btn primary"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      <section className="analytics-filters">
        <div className="filter-group">
          <label className="filter-label">From</label>
          <input
            type="date"
            value={from}
            onChange={handleDateChange(setFrom)}
            className="input"
          />
        </div>
        <div className="filter-group">
          <label className="filter-label">To</label>
          <input
            type="date"
            value={to}
            onChange={handleDateChange(setTo)}
            className="input"
          />
        </div>
        <div className="filter-group">
          <span className="filter-label">Quick ranges</span>
          <div className="chip-group">
            {QUICK_RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`chip ${rangeKey === item.key ? "active" : ""}`}
                onClick={() => handleQuickRange(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-group">
          <span className="filter-label">Bucket</span>
          <div className="chip-group">
            {BUCKET_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip ${bucket === option.value ? "active" : ""}`}
                onClick={() => setBucket(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && <div className="analytics-error">{error}</div>}

      {loading && !summary ? (
        <div className="analytics-loading">Loading analytics�</div>
      ) : (
        <>
          <section className="analytics-kpis">
            {kpis.map((item) => (
              <KpiCard key={item.key} {...item} />
            ))}
          </section>

          <section className="analytics-grid">
            <Card title="Claims trend" description="New claims created in the selected window.">
              <div className="chart-container">
                {trendData.length === 0 ? (
                  <EmptyState message="No claims in this range." />
                ) : (
                  <ResponsiveContainer>
                    <AreaChart data={trendData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="claimsGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2563eb" stopOpacity={0.35} />
                          <stop offset="80%" stopColor="#2563eb" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={16} />
                      <YAxis allowDecimals={false} width={36} />
                      <Tooltip content={<TrendTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="count"
                        stroke="#2563eb"
                        strokeWidth={2}
                        fill="url(#claimsGradient)"
                        dot={{ r: 3 }}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card title="Stage distribution" description="Share of active claims per workflow stage.">
              <div className="chart-container">
                {stageData.length === 0 ? (
                  <EmptyState message="No stages recorded." />
                ) : (
                  <ResponsiveContainer>
                    <BarChart data={stageData} margin={{ top: 12, right: 16, left: 0, bottom: 24 }}>
                      <CartesianGrid vertical={false} stroke="#e5e7eb" />
                      <XAxis dataKey="stage" angle={-15} textAnchor="end" height={50} />
                      <YAxis allowDecimals={false} width={36} />
                      <Tooltip content={<StageTooltip />} />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {stageData.map((entry) => (
                          <Cell key={entry.stage} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
              {stageData.length > 0 && (
                <ul className="stage-list">
                  {stageData.map((item) => (
                    <li key={item.stage}>
                      <span className="stage-color" style={{ background: item.fill }} />
                      <span className="stage-name">{item.stage}</span>
                      <span className="stage-count">{formatNumber(item.count)}</span>
                      <span className="stage-percent">{item.percent.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          <Card
            title="Cycle time"
            description="Days from creation to closure for completed claims."
          >
            {cycle ? (
              <div className="cycle-grid">
                <CycleStat label="Mean" value={cycle.meanDays} suffix="days" />
                <CycleStat label="Median" value={cycle.medianDays} suffix="days" />
                <CycleStat label="P95" value={cycle.p95Days} suffix="days" />
                <CycleStat label="Samples" value={cycle.sampleSize} />
              </div>
            ) : (
              <EmptyState message="Cycle time data is not available." />
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function KpiCard({ label, value, previousValue, delta, invert }) {
  const formatter = label.includes("cycle") ? formatDecimal : formatNumber;
  const trendClass = delta
    ? delta.diff === 0
      ? "neutral"
      : (delta.diff > 0) ^ (invert ? 1 : 0)
      ? "positive"
      : "negative"
    : "neutral";

  return (
    <div className="analytics-card kpi-card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{formatter(value)}</div>
      {previousValue !== null && previousValue !== undefined && delta && (
        <div className={`metric-delta ${trendClass}`}>
          {formatDelta(delta)}
        </div>
      )}
    </div>
  );
}

function Card({ title, description, children }) {
  return (
    <section className="analytics-card">
      <header className="card-header">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </header>
      <div>{children}</div>
    </section>
  );
}

function CycleStat({ label, value, suffix }) {
  const display = suffix
    ? `${formatDecimal(value)} ${suffix}`
    : formatDecimal(value);
  return (
    <div className="cycle-card">
      <div className="cycle-label">{label}</div>
      <div className="cycle-value">{display}</div>
    </div>
  );
}
function EmptyState({ message }) {
  return <div className="empty-state">{message}</div>;
}

function TrendTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{item.tooltipLabel || item.label}</div>
      <div className="chart-tooltip-value">{payload[0].value} claims</div>
    </div>
  );
}

function StageTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{item.stage}</div>
      <div className="chart-tooltip-value">{formatNumber(item.count)} claims</div>
      <div className="chart-tooltip-sub">{item.percent.toFixed(1)}% of total</div>
    </div>
  );
}

function buildTrend(series, bucket) {
  if (!Array.isArray(series) || series.length === 0) return [];
  const sorted = [...series].sort((a, b) => new Date(a.date) - new Date(b.date));
  if (bucket === "day") {
    return sorted.map((item) => {
      const d = new Date(item.date);
      return {
        ...item,
        count: item.count ?? 0,
        label: d.toLocaleDateString(),
        tooltipLabel: d.toLocaleDateString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
        }),
      };
    });
  }

  const buckets = new Map();
  sorted.forEach((item) => {
    const parsed = parseDate(item.date);
    if (!parsed) return;
    const bucketInfo = getBucketInfo(parsed, bucket);
    const existing = buckets.get(bucketInfo.key) || {
      count: 0,
      label: bucketInfo.label,
      tooltipLabel: bucketInfo.tooltip,
      start: bucketInfo.start,
    };
    existing.count += item.count || 0;
    buckets.set(bucketInfo.key, existing);
  });

  return Array.from(buckets.values())
    .sort((a, b) => a.start - b.start)
    .map((item) => ({
      count: item.count,
      label: item.label,
      tooltipLabel: item.tooltipLabel,
    }));
}

function getBucketInfo(date, bucket) {
  if (bucket === "week") {
    const start = startOfWeek(date);
    const end = addDays(start, 6);
    return {
      key: `${formatDateISO(start)}_week`,
      label: `Week of ${formatShortDate(start)}`,
      tooltip: `${formatShortDate(start)} - ${formatShortDate(end)}`,
      start,
    };
  }
  if (bucket === "month") {
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const label = start.toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
    });
    return {
      key: `${formatDateISO(start)}_month`,
      label,
      tooltip: label,
      start,
    };
  }
  return {
    key: formatDateISO(date),
    label: date.toLocaleDateString(),
    tooltip: date.toLocaleDateString(),
    start: date,
  };
}

function startOfWeek(date) {
  const day = date.getUTCDay();
  const diff = (day + 6) % 7; // make Monday the first day
  return addDays(date, -diff);
}

function addDays(date, days) {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function getKpiValue(key, summary) {
  if (key === "closedClaims") {
    return Math.max(0, (summary.totalClaims || 0) - (summary.openClaims || 0));
  }
  return summary[key] ?? 0;
}

function computeDelta(current, previous) {
  if (previous === 0) {
    return {
      diff: current - previous,
      pct: null,
    };
  }
  return {
    diff: current - previous,
    pct: ((current - previous) / Math.abs(previous)) * 100,
  };
}

function formatDelta(delta) {
  if (!delta) return "";
  const sign = delta.diff > 0 ? "+" : delta.diff < 0 ? "-" : "";
  const direction =
    delta.diff === 0 ? "flat vs prior" : delta.diff > 0 ? "higher vs prior" : "lower vs prior";
  if (delta.pct === null) {
    const diffMagnitude = Math.abs(delta.diff);
    return `${sign}${formatDecimal(diffMagnitude)} ${direction}`;
  }
  const pctMagnitude = Math.abs(delta.pct || 0).toFixed(0);
  return `${sign}${pctMagnitude}% ${direction}`;
}

function formatNumber(value) {
  const formatter = new Intl.NumberFormat();
  return formatter.format(value ?? 0);
}

function formatDecimal(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "0";
  return Number(value).toFixed(1).replace(/\.0$/, "");
}

function parseDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function getPresetRange(key) {
  const today = new Date();
  if (key === "7d") return makeRollingRange(today, 7);
  if (key === "30d") return makeRollingRange(today, 30);
  if (key === "90d") return makeRollingRange(today, 90);
  if (key === "ytd") {
    const fromDate = new Date(today.getFullYear(), 0, 1);
    return {
      from: formatDateISO(fromDate),
      to: formatDateISO(today),
    };
  }
  return { from: "", to: "" };
}

function makeRollingRange(endDate, spanDays) {
  const toDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const fromDate = new Date(toDate);
  fromDate.setDate(fromDate.getDate() - (spanDays - 1));
  return {
    from: formatDateISO(fromDate),
    to: formatDateISO(toDate),
  };
}

function getPreviousRange(from, to) {
  const fromDate = parseDate(`${from}T00:00:00`);
  const toDate = parseDate(`${to}T00:00:00`);
  if (!fromDate || !toDate) return null;
  if (toDate < fromDate) return null;
  const diff = toDate.getTime() - fromDate.getTime();
  const prevTo = new Date(fromDate);
  prevTo.setDate(prevTo.getDate() - 1);
  const prevFrom = new Date(prevTo.getTime() - diff);
  return {
    from: formatDateISO(prevFrom),
    to: formatDateISO(prevTo),
  };
}

function formatDateISO(date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatShortDate(date) {
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}







