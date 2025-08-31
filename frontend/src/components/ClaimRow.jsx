export function ClaimRow({ claim, onSelect }) {
  return (
    <tr style={{ cursor: "pointer" }} onClick={onSelect} title="Open details">
      <td>{claim.policyHolder}</td>
      <td>{claim.policyNumber}</td>
      <td>
        <span className="badge">{claim.stage}</span>
      </td>
    </tr>
  );
}
