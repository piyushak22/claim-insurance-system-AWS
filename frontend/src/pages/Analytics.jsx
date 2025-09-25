import React, { useEffect, useState } from "react";
import { getAnalyticsSummary, getAnalyticsSeries, getStageBreakdown, getCycleTimes } from "../lib/api";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";

export default function Analytics() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [summary, setSummary] = useState(null);
  const [series, setSeries] = useState([]);
  const [stages, setStages] = useState([]);
  const [cycle, setCycle] = useState(null);

  useEffect(() => {
    (async () => {
      setSummary(await getAnalyticsSummary(from, to));
      setSeries(await getAnalyticsSeries("day", from, to));
      setStages(await getStageBreakdown());
      setCycle(await getCycleTimes());
    })();
  }, [from, to]);

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold">Analytics</h1>

      <div className="flex gap-3 items-end">
        <div>
          <label className="block text-sm">From</label>
          <input type="date" value={from} onChange={e=>setFrom(e.target.value)} className="border p-2 rounded"/>
        </div>
        <div>
          <label className="block text-sm">To</label>
          <input type="date" value={to} onChange={e=>setTo(e.target.value)} className="border p-2 rounded"/>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Kpi label="Total Claims" value={summary.totalClaims}/>
          <Kpi label="Open Claims" value={summary.openClaims}/>
          <Kpi label="Avg Cycle Time (days)" value={summary.avgCycleTimeDays}/>
          <Kpi label="Fraud Flagged" value={summary.fraudFlagged}/>
        </div>
      )}

      <Card title="Claims per day">
        <div style={{ width: "100%", height: 280 }}>
          <ResponsiveContainer>
            <LineChart data={series}>
              <XAxis dataKey="date" tickFormatter={d => new Date(d).toLocaleDateString()}/>
              <YAxis allowDecimals={false}/>
              <Tooltip labelFormatter={d => new Date(d).toLocaleDateString()}/>
              <Line type="monotone" dataKey="count" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Stage breakdown">
        <div style={{ width: "100%", height: 320 }}>
          <ResponsiveContainer>
            <BarChart data={stages}>
              <XAxis dataKey="stage" />
              <YAxis allowDecimals={false}/>
              <Tooltip />
              <Bar dataKey="count" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {cycle && (
        <Card title="Cycle time (days)">
          <ul className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <li className="p-3 border rounded"><b>Mean</b><div>{cycle.meanDays}</div></li>
            <li className="p-3 border rounded"><b>Median</b><div>{cycle.medianDays}</div></li>
            <li className="p-3 border rounded"><b>P95</b><div>{cycle.p95Days}</div></li>
            <li className="p-3 border rounded"><b>Samples</b><div>{cycle.sampleSize}</div></li>
          </ul>
        </Card>
      )}
    </div>
  );
}

function Kpi({ label, value }) {
  return (
    <div className="p-4 border rounded-xl">
      <div className="text-sm opacity-70">{label}</div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  );
}
function Card({ title, children }) {
  return (
    <div className="p-4 border rounded-xl">
      <div className="font-semibold mb-2">{title}</div>
      {children}
    </div>
  );
}
