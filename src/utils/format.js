export function formatCurrency(amount) {
  const n = Number(amount || 0);
  return `Rs ${n.toLocaleString()}`;
}
export function formatDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString();
}
export function formatShortDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString();
}
export function cn(...parts) { return parts.filter(Boolean).join(" "); }
