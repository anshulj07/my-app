import React, { useCallback, useEffect, useState } from "react";
import { money } from "../../lib/currency";
import { View, Text, Pressable, StyleSheet, Alert } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../lib/apiFetch";
import { openSupport } from "../../lib/support";
import { palette } from "../../constants/theme";
import OtpVerifyModal from "../../components/modals/OtpVerifyModal";
import BroadcastModal from "../../components/modals/BroadcastModal";
import AttendanceSheet from "../../components/MyBookings/AttendanceSheet";
import { timeAgo } from "../../components/Reviews/timeAgo";
import { Screen, Group, Row, Loading, useApi, F, Icon } from "../../components/profile/SettingsUI";

export default function ManageEventScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const { base, headers } = useApi();

  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [modal, setModal] = useState<"otp" | "guests" | "broadcast" | null>(null);

  const load = useCallback(async () => {
    if (!base || !userId || !eventId) return;
    try {
      const [eRes, rRes] = await Promise.all([
        apiFetch(`${base}/api/events/${eventId}`, { headers }),
        apiFetch(`${base}/api/reviews?eventId=${eventId}`, { headers }),
      ]);
      const eJson = await eRes.json();
      const rJson = await rRes.json();
      if (eJson.ok) setEvent(eJson.event);
      if (rJson.ok) setReviews(rJson.reviews || []);
    } catch (e) {
      console.log("Load error", e);
    } finally {
      setLoading(false);
    }
  }, [base, userId, eventId]);

  useEffect(() => { load(); }, [load]);

  const cancelEvent = () => {
    Alert.alert("Cancel this event?", "This removes the event for everyone. It cannot be undone.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Cancel event", style: "destructive",
        onPress: async () => {
          try {
            const res = await apiFetch(`${base}/api/events/${eventId}`, { method: "DELETE", headers });
            if (!res.ok) throw new Error();
            router.back();
          } catch {
            Alert.alert("Couldn't cancel the event", "Please try again.");
          }
        },
      },
    ]);
  };

  if (loading) return <Screen title="Manage event"><Loading /></Screen>;
  if (!event) return <Screen title="Manage event"><Text style={L.none}>Couldn't load this event.</Text></Screen>;

  const attendees: any[] = event.attendees || [];
  const checkedIn = attendees.filter((a) => a.checkedIn).length;
  const paid = event.kind === "paid";
  const rating = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : "–";
  const stats = [
    { label: "Booked", value: String(attendees.length) },
    { label: "Checked in", value: String(checkedIn) },
    paid
      ? { label: "Ticket value", value: money((event.priceCents || 0) * attendees.length, event.location?.countryCode) }
      : { label: "Rating", value: rating },
  ];
  const actions: { icon: Icon; label: string; onPress: () => void }[] = [
    { icon: "scan-outline", label: "Check in", onPress: () => setModal("otp") },
    { icon: "people-outline", label: "Guests", onPress: () => setModal("guests") },
    { icon: "megaphone-outline", label: "Message all", onPress: () => setModal("broadcast") },
    { icon: "create-outline", label: "Edit", onPress: () => router.push({ pathname: event.isRecurring ? "/edit-recurring/[eventId]" : "/edit-event/[eventId]", params: { eventId } } as any) },
  ];
  const feed = [
    ...attendees.map((a) => ({ icon: "person-add" as Icon, name: a.name || "Guest", text: "booked a spot", at: a.joinedAt })),
    ...reviews.map((r) => ({ icon: "star" as Icon, name: r.userName || "Guest", text: `rated ${r.rating} out of 5`, at: r.createdAt })),
  ].filter((f) => f.at).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 6);

  return (
    <Screen title="Manage event">
      <Pressable style={L.hero} onPress={() => router.push({ pathname: "/newApp/event-detail", params: { eventId, kind: event.kind, title: event.title, emoji: event.emoji || "📍" } } as any)}>
        <View style={L.emoji}><Text style={{ fontSize: 26 }}>{event.emoji || "📍"}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={L.title} numberOfLines={2}>{event.title}</Text>
          <Text style={L.sub}>View event page</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={palette.slate400} />
      </Pressable>

      <View style={L.stats}>
        {stats.map((s, i) => (
          <View key={s.label} style={[L.stat, i > 0 && L.statLine]}>
            <Text style={L.statValue}>{s.value}</Text>
            <Text style={L.sub}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={L.actions}>
        {actions.map((a) => (
          <Pressable key={a.label} style={L.action} onPress={a.onPress} accessibilityRole="button">
            <View style={L.actionIcon}><Ionicons name={a.icon} size={22} color={palette.violet600} /></View>
            <Text style={L.actionText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={L.section}>Recent activity</Text>
      <Group>
        {feed.length === 0 ? <Text style={L.none}>Nothing yet</Text> : feed.map((f, i) => (
          <Row key={i} icon={f.icon} label={f.name} hint={`${f.text} · ${timeAgo(f.at)}`} last={i === feed.length - 1} />
        ))}
      </Group>

      <Group>
        <Row icon="headset-outline" label="Help and support" hint="Chat with our team about this event" onPress={() => openSupport(`Hi, I need help with an event I am hosting.\nEvent: ${event.title}`, String(eventId), "hosting")} />
        <Row icon="close-circle-outline" label="Cancel event" hint="Removes it for everyone" danger last onPress={cancelEvent} />
      </Group>

      <OtpVerifyModal visible={modal === "otp"} onClose={() => setModal(null)} eventId={eventId} eventTitle={event.title} onSuccess={load} />
      <AttendanceSheet visible={modal === "guests"} onClose={() => setModal(null)} attendees={attendees} hostView />
      <BroadcastModal visible={modal === "broadcast"} onClose={() => setModal(null)} eventId={eventId} hostClerkUserId={userId!} onSuccess={load} count={attendees.length} />
    </Screen>
  );
}

const L = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, marginBottom: 12 },
  emoji: { width: 52, height: 52, borderRadius: 16, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: F.x, fontSize: 16, color: palette.slate900 },
  sub: { fontFamily: F.m, fontSize: 12.5, color: palette.slate500, marginTop: 2 },
  stats: { flexDirection: "row", borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, marginBottom: 12 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 14 },
  statLine: { borderLeftWidth: 1, borderLeftColor: palette.slate100 },
  statValue: { fontFamily: F.x, fontSize: 20, color: palette.violet600 },
  actions: { flexDirection: "row", gap: 10, marginBottom: 22 },
  action: { flex: 1, alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  actionIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  actionText: { fontFamily: F.b, fontSize: 12, color: palette.slate900 },
  section: { fontFamily: F.x, fontSize: 16, color: palette.slate900, marginBottom: 10 },
  none: { fontFamily: F.m, fontSize: 13.5, color: palette.slate500, textAlign: "center", padding: 20 },
});
