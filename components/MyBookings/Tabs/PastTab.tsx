// components/MyBookings/Tabs/PastTab.tsx
import React from "react";
import { palette } from "../../../constants/theme";
import BookingList, { BookingCard, monthSections } from "./BookingList";
import type { EventDoc } from "./CreatedTab";

export default function PastTab({
  past, refreshing, onRefresh, onPressEvent, onSummaryEvent,
}: {
  past: EventDoc[]; refreshing: boolean;
  onRefresh: () => void; onPressEvent: (ev: EventDoc) => void;
  onSummaryEvent?: (ev: EventDoc) => void;
}) {
  return (
    <BookingList
      sections={monthSections(past)}
      refreshing={refreshing}
      onRefresh={onRefresh}
      renderCard={(e) => (
        <BookingCard
          e={e}
          faded
          helpKind="past"
          helpTopic="a past event (refund or complaint)"
          pill={{ label: "Ended", bg: palette.slate100, fg: palette.slate500 }}
          onPress={() => onPressEvent(e)}
          actions={[{ label: "View summary", icon: "document-text-outline", onPress: () => onSummaryEvent?.(e) }]}
        />
      )}
      empty={{ icon: "time-outline", title: "No past events", sub: "Your past experiences will show up here." }}
    />
  );
}
