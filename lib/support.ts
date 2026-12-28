// Opens the in-app support chat with an empty message box.
import { router } from "expo-router";

// context and eventId go to the team's inbox only; the user never sees them.
export type SupportKind = "hosting" | "going" | "past" | "report";

// kind picks which topic buttons the chat offers.
export function openSupport(context?: string, eventId?: string, kind?: SupportKind) {
  router.push({
    pathname: "/support" as any,
    params: { ...(context && { context }), ...(eventId && { eventId }), ...(kind && { kind }) },
  });
}
