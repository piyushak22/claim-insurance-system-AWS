export default function Layout({ children }) {
  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <div className="badge">AV</div>
          <div>
            <div style={{fontWeight:800}}>Claims</div>
            <div className="meta">Data & Analytics</div>
          </div>
        </div>
        <nav className="nav">
          <a href="#/dashboard">Dashboard</a>
          <a href="#/claims">Claims</a>
          <a href="#/analytics">Analytics</a>
        </nav>
        <div className="meta" style={{position:"absolute",bottom:12,left:16}}>© Aviva (demo)</div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
