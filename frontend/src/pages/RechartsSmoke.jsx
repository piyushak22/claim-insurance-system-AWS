import React from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";

const data = [
  { date: "2025-01-01", count: 3 },
  { date: "2025-01-02", count: 7 },
  { date: "2025-01-03", count: 4 },
];

export default function RechartsSmoke() {
  return (
    <div style={{ padding: 16 }}>
      <h1>Recharts Smoke</h1>
      <div style={{ width: "100%", height: 260 }}>
        <ResponsiveContainer>
          <LineChart data={data}>
            <XAxis dataKey="date" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Line type="monotone" dataKey="count" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
