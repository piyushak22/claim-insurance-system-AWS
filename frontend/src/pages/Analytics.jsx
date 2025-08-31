import { useEffect, useMemo, useState } from "react";
import { getClaims } from "../lib/api";
import { Chart } from "chart.js/auto";

function Bar({ labels, data }) {
  const id = useMemo(() => "c"+Math.random().toString(36).slice(2), []);
  useEffect(() => {
    const ctx = document.getElementById(id);
    if (!ctx) return;
    const chart = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets: [{ label: "Claims", data }] },
      options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
    return () => chart.destroy();
  }, [id, labels, data]);
  return <canvas id={id} height="120" />;
}

function Doughnut({ labels, data }) {
  const id = useMemo(() => "d"+Math.random().toString(36).slice(2), []);
  useEffect(() => {
    const ctx = document.getElementById(id);
    if (!ctx) return;
    const chart = new Chart(ctx, {
      type: "doughnut",
      data: { labels, datasets: [{ data }] },
      options: { responsive: true, plugins: { legend: { position: "bottom" } } }
    });
    return () => chart.destroy();
  }, [id, labels, data]);
  return <canvas id={id} height="120" />;
}

export default function Analytics() {
  const [claims, setClaims] = useState([]);
  useEffect(() => { getClaims().then(setClaims).catch(console.error); }, []);

  const stageLabels = [
    "InitialFiling","DocumentCollection","PreliminaryReview","Investigation",
    "MedicalReview","DamageAssessment","FraudCheck","ApprovalOrDenial",
    "SettlementProcessing","CaseClosure"
  ];
  const byStage = stageLabels.map(s => claims.filter(c => String(c.stage)===s).length);

  const open = claims.filter(c => (c.status ?? "Open")==="Open").length;
  const closed = claims.length - open;

  return (
    <div style={{ display:"grid", gap:16 }}>
      <div className="table-card">
        <div style={{padding:"12px 14px", borderBottom:"1px solid var(--line)", fontWeight:700}}>Claims by stage</div>
        <div style={{padding:"12px"}}><Bar labels={stageLabels} data={byStage} /></div>
      </div>
      <div className="table-card">
        <div style={{padding:"12px 14px", borderBottom:"1px solid var(--line)", fontWeight:700}}>Open vs Closed</div>
        <div style={{padding:"12px"}}><Doughnut labels={["Open","Closed"]} data={[open, closed]} /></div>
      </div>
    </div>
  );
}
s