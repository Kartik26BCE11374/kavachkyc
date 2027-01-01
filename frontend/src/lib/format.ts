export function inr(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

export function inrCompact(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  const abs = Math.abs(n);
  if (abs >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(2)} Cr`;
  if (abs >= 1_00_000) return `₹${(n / 1_00_000).toFixed(2)} L`;
  if (abs >= 1_000) return `₹${(n / 1_000).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
}

export function dt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function dateOnly(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function rel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  const diff = (Date.now() - d.getTime()) / 1000;
  if (Number.isNaN(diff)) return iso;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return dateOnly(iso);
}

export function titleCase(s: string): string {
  return s
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function severityClass(sev: string): string {
  switch (sev) {
    case "critical":
      return "pill pill-critical";
    case "high":
      return "pill pill-high";
    case "medium":
      return "pill pill-medium";
    case "low":
      return "pill pill-low";
    default:
      return "pill pill-muted";
  }
}

export function statusClass(status: string): string {
  switch (status) {
    case "open":
      return "pill pill-info";
    case "under_review":
      return "pill pill-medium";
    case "escalated":
      return "pill pill-high";
    case "held":
    case "blocked":
      return "pill pill-critical";
    case "sar_filed":
      return "pill pill-accent";
    case "cleared":
    case "submitted":
      return "pill pill-low";
    case "overdue":
      return "pill pill-critical";
    case "dismissed":
      return "pill pill-muted";
    default:
      return "pill pill-muted";
  }
}

export function kycClass(status: string): string {
  switch (status) {
    case "verified":
      return "pill pill-low";
    case "in_review":
      return "pill pill-info";
    case "re_kyc_due":
      return "pill pill-medium";
    case "expired":
      return "pill pill-critical";
    default:
      return "pill pill-muted";
  }
}

export function truncate(s: string, n = 14): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
