import { useState } from "react";
import { createClaim } from "../lib/api";

export function AddClaim({ onCreated }) {
  const [holder, setHolder] = useState("");
  const [policy, setPolicy] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!holder.trim() || !policy.trim()) return;
    await createClaim({
      policyHolder: holder.trim(),
      policyNumber: policy.trim(),
      documents: [],
    });
    setHolder("");
    setPolicy("");
    onCreated?.();
  };

  return (
    <form onSubmit={submit} style={{ display: "flex", gap: 8, margin: "12px 0" }}>
      <input
        value={holder}
        onChange={(e) => setHolder(e.target.value)}
        placeholder="Policy holder"
      />
      <input
        value={policy}
        onChange={(e) => setPolicy(e.target.value)}
        placeholder="Policy #"
      />
      <button type="submit">+ Add Claim</button>
    </form>
  );
}
