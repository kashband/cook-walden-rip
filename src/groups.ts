/**
 * Visitor-facing grouping of the seven diagram statuses into the three things a
 * visitor actually asks about: "is someone from our community here?", "is this
 * space held by an IABA family?", and "everything else".
 */
import type { Plot } from "./plots";

export type Group = "burial" | "reserved" | "other";

export function groupOf(p: Plot): Group {
  if (p.person) return "burial"; // occupied (+ the one red burial that is in IABA records)
  if (p.status === "occupied") return "burial";
  if (p.status === "vacant") return "reserved";
  return "other";
}

export const GROUP_LABELS: Record<Group, string> = {
  burial: "IABA burial",
  reserved: "Reserved by an IABA family",
  other: "Not part of IABA",
};

export const GROUP_COPY: Record<Group, string> = {
  burial: "A member of the IABA community rests here.",
  reserved:
    "This space is owned by an IABA family and is not in use yet. " +
    "If you are interested in it, IABA can connect you with the owner.",
  other: "This space is not part of the IABA section's records.",
};

/** High-contrast on aerial imagery and distinguishable with common colour-blindness. */
export const GROUP_FILL: Record<Group, string> = {
  burial: "#1e40af",
  reserved: "#facc15",
  other: "transparent",
};
