// components/MyBookings/Tabs/CreatedTab.tsx
import React, { useState } from "react";
import { useRouter } from "expo-router";
import { palette } from "../../../constants/theme";
import OtpVerifyModal from "../../../components/modals/OtpVerifyModal";
import { FixSummary, requiredFixes } from "../../moderation/FixNote";
import BookingList, { BookingCard, Pill, countdown, isLiveNow, upcomingSections } from "./BookingList";

export type EventDoc = {
  _id: string;
  title: string;
  emoji?: string;
  date?: string;
  time?: string;
  location?: any;
  kind?: string;
  status?: string;
  priceCents?: number;
  creatorClerkId?: string;
  bannerUri?: string;
  bannerImage?: string;
  attendees?: any[];
  startsAt?: string;
  endsAt?: string;
  joinPolicy?: string;
  recurringSchedule?: any[];
  isRecurring?: boolean;
  reviewReason?: string;
  moderation?: { status?: string; changes?: { check: string; fix: string; field?: string }[] };
};

function statusPill(e: EventDoc): Pill {
  const status = String(e.status || "active").toLowerCase();
  if (e.moderation?.status === "changes_requested") return { label: "Changes needed", bg: palette.amber200, fg: palette.amber700 };
  if (status === "waiting" || status === "pending") return { label: "In review", bg: palette.amber200, fg: palette.amber700 };
  if (status === "rejected") return { label: "Rejected", bg: palette.red50, fg: palette.red600 };
  if (status === "paused") return { label: "Paused", bg: palette.red50, fg: palette.red600 };
  if (isLiveNow(e)) return { label: "● Live", bg: palette.red600, fg: palette.white };
  if (e.isRecurring) return { label: "Recurring", bg: palette.violet100, fg: palette.violet700 };
  return { label: "Published", bg: palette.green50, fg: palette.green700 };
}

export default function CreatedTab({
  created, refreshing, onRefresh, onPressEvent, onManageEvent,
}: {
  created: EventDoc[]; refreshing: boolean;
  onRefresh: () => void; onPressEvent: (ev: EventDoc) => void;
  onManageEvent?: (ev: EventDoc) => void;
}) {
  const router = useRouter();
  const [verifyModal, setVerifyModal] = useState({ visible: false, eventId: "", title: "" });

  return (
    <>
      <BookingList
        sections={upcomingSections(created)}
        refreshing={refreshing}
        onRefresh={onRefresh}
        renderCard={(e) => {
          const fixes = requiredFixes(e);
          return (
          <BookingCard
            e={e}
            pill={statusPill(e)}
            note={e.status === "rejected" && e.reviewReason ? e.reviewReason : countdown(e)}
            helpKind="hosting"
            helpTopic={String(e.status).toLowerCase() === "rejected" ? "my rejected event" : "an event I am hosting"}
            onPress={() => onPressEvent(e)}
            extra={<FixSummary fixes={fixes} onFix={() => router.push({ pathname: e.isRecurring ? "/edit-recurring/[eventId]" : "/edit-event/[eventId]", params: { eventId: e._id } } as any)} />}
            actions={[
              { label: "Verify OTP", icon: "key-outline", onPress: () => setVerifyModal({ visible: true, eventId: e._id, title: e.title }) },
              { label: "Manage", icon: "settings-outline", primary: true, onPress: () => onManageEvent?.(e) },
            ]}
          />
          );
        }}
        empty={{ icon: "create-outline", title: "No events yet", sub: "Host something and it will show up here.", cta: "Go to map", onCta: () => router.push("/newApp/home") }}
      />
      <OtpVerifyModal
        visible={verifyModal.visible}
        onClose={() => setVerifyModal((prev) => ({ ...prev, visible: false }))}
        eventId={verifyModal.eventId}
        eventTitle={verifyModal.title}
        onSuccess={onRefresh}
      />
    </>
  );
}
