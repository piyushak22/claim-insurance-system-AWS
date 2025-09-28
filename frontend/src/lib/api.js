// frontend/src/lib/api.jsx

const API_BASE =
  import.meta.env.VITE_API_BASE ?? "http://localhost:5124/api";

async function http(method, path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const data = await res.json();
      if (data?.message) msg = data.message;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  if (res.status === 204) return null; // No Content
  return res.json();
}



/* --------------------- Claims (existing) --------------------- */

export function getClaims() {
  return http("GET", "/claims");
}

export function getClaim(id) {
  return http("GET", `/claims/${id}`);
}

export function createClaim(payload) {
  return http("POST", "/claims", payload);
}


export function advance(id) {
  return http("PATCH", `/claims/${id}/advance`);
}

export function searchClaims({ q = "", stage = "", page = 1, pageSize = 10 }) {
  const params = new URLSearchParams({ q, stage, page, pageSize });
  return http("GET", `/claims/search?${params.toString()}`);
}

export function getDocUploadUrl(claimId, { fileName, contentType, size }) {
  return http("POST", `/claims/${claimId}/documents/upload-url`, {
    fileName,
    contentType: contentType || "application/octet-stream",
    size: size ?? 0,
  });
}
export function confirmDocUpload(claimId, { key, fileName, contentType, size }) {
  return http("POST", `/claims/${claimId}/documents/confirm`, {
    key,
    fileName,
    contentType: contentType || "application/octet-stream",
    size: size ?? 0,
  });
}

/* --------------------- Analytics (new) --------------------- */

// GET /api/analytics/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
export function getAnalyticsSummary(from, to) {
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return http("GET", `/analytics/summary${suffix}`);
}

// GET /api/analytics/timeseries?bucket=day|week&from=...&to=...
export function getAnalyticsSeries(bucket = "day", from, to) {
  const qs = new URLSearchParams({ bucket });
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  return http("GET", `/analytics/timeseries?${qs.toString()}`);
}

// GET /api/analytics/stages
export function getStageBreakdown() {
  return http("GET", `/analytics/stages`);
}

// GET /api/analytics/cycletime?from=YYYY-MM-DD&to=YYYY-MM-DD
export function getCycleTimes(from, to) {
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return http("GET", `/analytics/cycletime${suffix}`);
}
