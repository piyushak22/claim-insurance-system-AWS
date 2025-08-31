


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
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  // 204 No Content?
  if (res.status === 204) return null;
  return res.json();
}

export function getClaims() {
  return http("GET", "/claims");
}

export function getClaim(id) {
  return http("GET", `/claims/${id}`);
}

export function createClaim(payload) {
  return http("POST", "/claims", payload);
}

export function addDoc(id, name) {
  return http(
    "POST",
    `/claims/${id}/documents?name=${encodeURIComponent(name)}`
  );
}

export function advance(id) {
  return http("PATCH", `/claims/${id}/advance`);
}


export function searchClaims({q="", stage="", page=1, pageSize=10}) {
  const params = new URLSearchParams({ q, stage, page, pageSize });
  return http("GET", `/claims/search?${params.toString()}`);
}