// components/MyBookings/Tabs/GoingTab.tsx
import React, { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import { apiFetch } from "../../../lib/apiFetch";
import { palette } from "../../../constants/theme";
import BookingList, { BookingCard, countdown, isLiveNow, upcomingSections, whenText } from "./BookingList";
import type { EventDoc } from "./CreatedTab";
import { openSupport } from "../../../lib/support";

export default function GoingTab({
  going, refreshing, onRefresh, onPressEvent,
}: {
  going: EventDoc[]; refreshing: boolean;
  onRefresh: () => void; onPressEvent: (ev: EventDoc) => void;
}) {
  const router = useRouter();
  const [ticket, setTicket] = useState<EventDoc | null>(null);

  // the "going" API sends only the viewer's own code, as myCheckInOtp
  const { myCheckInOtp: listCode, myCheckedIn: checkedIn } = (ticket || {}) as { myCheckInOtp?: string; myCheckedIn?: boolean };
  // the server sends the code only once it unlocks, so ask again when the ticket opens
  const { userId } = useAuth();
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const [fresh, setFresh] = useState<{ id: string; code: string } | null>(null);
  useEffect(() => {
    if (!ticket) return;
    const extra = Constants.expoConfig?.extra as any;
    (async () => {
      try {
        const res = await apiFetch(`${extra?.apiBaseUrl}/api/events/is-joined?eventId=${ticket._id}&clerkUserId=${userIdRef.current}`, {
          headers: { "x-api-key": extra?.eventApiKey || "" },
        });
        const json = await res.json();
        if (res.ok) setFresh({ id: ticket._id, code: json.checkInOtp || "" });
      } catch {}
    })();
  }, [ticket]);
  const code = (fresh && fresh.id === ticket?._id && fresh.code) || listCode;
  // same rule as the event page: the code unlocks 60 minutes before the start
  const startMs = ticket ? new Date(ticket.startsAt || `${ticket.date}T${ticket.time || "00:00"}:00`).getTime() : NaN;
  const locked = Number.isFinite(startMs) && Date.now() < startMs - 3600000;

  return (
    <>
    <BookingList
      sections={upcomingSections(going)}
      refreshing={refreshing}
      onRefresh={onRefresh}
      renderCard={(e) => (
        <BookingCard
          e={e}
          pill={isLiveNow(e)
            ? { label: "● Live", bg: palette.red600, fg: palette.white }
            : { label: "Booked", bg: palette.green50, fg: palette.green700 }}
          note={countdown(e)}
          helpKind="going"
          helpTopic="my booking (ticket or payment)"
          onPress={() => onPressEvent(e)}
          actions={[
            { label: "Show OTP", icon: "key-outline", onPress: () => setTicket(e) },
            { label: "View ticket", icon: "ticket-outline", primary: true, onPress: () => setTicket(e) },
          ]}
        />
      )}
      empty={{ icon: "ticket-outline", title: "Nothing booked", sub: "Events you join will show up here.", cta: "Explore events", onCta: () => router.push("/newApp/trip") }}
    />
    <Modal visible={!!ticket} transparent animationType="fade" onRequestClose={() => setTicket(null)}>
      <Pressable style={S.scrim} onPress={() => setTicket(null)}>
        <Pressable style={S.box}>
          <Text style={S.title}>Your ticket</Text>
          <Text style={S.sub} numberOfLines={2}>{ticket?.title}</Text>
          {!!ticket && <Text style={S.sub}>{whenText(ticket)}</Text>}
          <Text style={S.sub} numberOfLines={2}>{ticket?.location?.formattedAddress || ticket?.location?.city || "Venue not set"}</Text>
          {checkedIn ? (
            <Text style={S.done}>✓ You are checked in</Text>
          ) : locked ? (
            <Text style={S.note}>Your code unlocks 60 minutes before the event starts.</Text>
          ) : code ? (
            <>
              <Text style={S.code} selectable>{String(code)}</Text>
              <Text style={S.note}>Show this to the host at the entrance.</Text>
            </>
          ) : (
            <Text style={S.note}>No code for this booking yet. Please contact the host.</Text>
          )}
          {!checkedIn && (
            <Pressable
              style={S.help}
              accessibilityRole="button"
              onPress={() => { setTicket(null); openSupport(`Hi, I have a problem with my check-in code.\nEvent: ${ticket?.title}`, ticket?._id, "going"); }}
            >
              <Text style={S.helpText}>Code problem? Get help</Text>
            </Pressable>
          )}
          <Pressable style={S.btn} onPress={() => setTicket(null)} accessibilityRole="button">
            <Text style={S.btnText}>Done</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

const S = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: 28 },
  box: { backgroundColor: palette.white, borderRadius: 24, padding: 22, alignItems: "center", gap: 8 },
  title: { fontFamily: "Figtree_700Bold", fontSize: 20, color: palette.slate900 },
  sub: { fontFamily: "Figtree_500Medium", fontSize: 14, color: palette.slate500, textAlign: "center" },
  code: { fontFamily: "Figtree_700Bold", fontSize: 42, letterSpacing: 8, color: palette.violet700, marginTop: 10 },
  note: { fontFamily: "Figtree_500Medium", fontSize: 14, color: palette.slate500, textAlign: "center", marginTop: 6 },
  done: { fontFamily: "Figtree_700Bold", fontSize: 17, color: palette.green700, marginTop: 10 },
  help: { height: 36, justifyContent: "center", marginTop: 8 },
  helpText: { fontFamily: "Figtree_600SemiBold", fontSize: 13, color: palette.violet600 },
  btn: { alignSelf: "stretch", height: 50, borderRadius: 16, backgroundColor: palette.violet600, alignItems: "center", justifyContent: "center", marginTop: 14 },
  btnText: { fontFamily: "Figtree_700Bold", fontSize: 15, color: palette.white },
});
