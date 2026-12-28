import { router } from "expo-router";

export type ReportCategory = "host" | "event" | "user" | "payment" | "other";

export const CATEGORY_LABEL: Record<ReportCategory, string> = {
  host: "Report a host", event: "Report an event", user: "Report a user",
  payment: "Booking or payment issue", other: "Other issue",
};

export const STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted", under_review: "Under review", action_taken: "Action taken", resolved: "Resolved",
};

/** Opens the complaint form. eventId attaches the event and booking; targetUserId names who is reported. */
export function openReport(params: { category?: ReportCategory; eventId?: string; targetUserId?: string; subject?: string } = {}) {
  router.push({ pathname: "/report" as any, params });
}
