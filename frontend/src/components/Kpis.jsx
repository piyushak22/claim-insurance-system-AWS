export default function Kpis({ claims }) {
  const total = claims.length;
  const inDocs = claims.filter(c => c.stage.toLowerCase().includes("document")).length;
  const closing = claims.filter(c => /settlement|closure/i.test(c.stage)).length;
  return (
    <div className="kpis">
      <div className="kpi"><div className="label">Open claims</div><div className="value">{total}</div></div>
      <div className="kpi"><div className="label">In document collection</div><div className="value">{inDocs}</div></div>
      <div className="kpi"><div className="label">In settlement / closure</div><div className="value">{closing}</div></div>
    </div>
  );
}
