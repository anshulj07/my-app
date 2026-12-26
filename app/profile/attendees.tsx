import React, { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../lib/apiFetch";
import { palette } from "../../constants/theme";
import AttendanceSheet from "../../components/MyBookings/AttendanceSheet";
import { Screen, Loading, ErrorText, useApi, F } from "../../components/profile/SettingsUI";

export default function AttendeesDetail() {
  const router = useRouter();
  const { userId } = useAuth();
  const { base, headers } = useApi();
  const [events, setEvents] = useState<any[]>([]);
  const [people, setPeople] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<"new" | "repeated" | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!base || !userId) return;
    setLoading(true); setErr(null);
    try {
      const res = await apiFetch(`${base}/api/bookings/my-bookings?clerkUserId=${encodeURIComponent(userId)}&limit=500`, { headers });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Failed to load attendees");
      const created: any[] = json.createdEvents || [];
      const byId = new Map<string, any>();
      let count = 0;
      created.forEach((ev) => (ev.attendees || []).forEach((a: any) => {
        const id = a.clerkId || a.clerkUserId;
        if (!id) return;
        count++;
        const p = byId.get(id) || { id, name: "Guest", imageUrl: "", count: 0 };
        p.count++;
        if (p.name === "Guest" && a.name) p.name = a.name;
        if (!p.imageUrl && a.imageUrl) p.imageUrl = a.imageUrl;
        byId.set(id, p);
      }));
      setTotal(count);
      setPeople([...byId.values()]);
      setEvents(created
        .filter((e) => e.status === "ended" || e.status === "completed")
        .sort((a, b) => new Date(b.endedAt || b.startsAt || 0).getTime() - new Date(a.endedAt || a.startsAt || 0).getTime()));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [base, userId]);

  useEffect(() => { load(); }, [load]);

  const returning = people.filter((p) => p.count > 1);
  const once = people.filter((p) => p.count === 1);
  const cards = [
    { key: "repeated" as const, label: "Returning", value: returning.length, icon: "repeat" as const },
    { key: "new" as const, label: "Came once", value: once.length, icon: "person-add" as const },
  ];

  return (
    <Screen title="Attendees">
      <View style={L.hero}>
        <Text style={L.heroLabel}>Total bookings on your events</Text>
        <Text style={L.heroValue}>{total}</Text>
        <Text style={L.heroLabel}>{people.length} different people</Text>
      </View>

      <View style={L.split}>
        {cards.map((c) => (
          <Pressable key={c.key} style={L.stat} onPress={() => setFilter(c.key)}>
            <Ionicons name={c.icon} size={18} color={palette.violet600} />
            <Text style={L.statValue}>{c.value}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text style={L.sub}>{c.label}</Text>
              <Ionicons name="chevron-forward" size={12} color={palette.slate400} />
            </View>
          </Pressable>
        ))}
      </View>

      <Text style={L.section}>Past events</Text>
      {loading ? <Loading /> : err ? (
        <Pressable onPress={load}><ErrorText text={`${err}. Tap to retry.`} /></Pressable>
      ) : events.length === 0 ? (
        <View style={L.empty}>
          <Ionicons name="people-outline" size={36} color={palette.slate300} />
          <Text style={L.title}>No past events yet</Text>
          <Text style={L.sub}>Guest numbers appear here after your events end.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {events.map((e) => (
            <Pressable key={e._id} style={L.row}
              onPress={() => router.push({ pathname: "/event-interest/[eventId]", params: { eventId: e._id, kind: e.kind, title: e.title, emoji: e.emoji || "📍" } } as any)}>
              {e.bannerUri || e.coverPhoto
                ? <Image source={{ uri: e.bannerUri || e.coverPhoto }} style={L.thumb} contentFit="cover" />
                : <View style={L.thumb}><Text style={{ fontSize: 24 }}>{e.emoji || "📍"}</Text></View>}
              <View style={{ flex: 1 }}>
                <Text style={L.title} numberOfLines={1}>{e.title}</Text>
                <Text style={L.sub}>{new Date(e.endedAt || e.startsAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</Text>
              </View>
              <View style={L.badge}>
                <Ionicons name="people" size={13} color={palette.violet600} />
                <Text style={L.badgeText}>{e.finalAttendeeCount ?? (e.attendees?.length || 0)}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <AttendanceSheet visible={!!filter} onClose={() => setFilter(null)} attendees={filter === "new" ? once : returning} />
    </Screen>
  );
}

const L = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, backgroundColor: palette.violet600, marginBottom: 12 },
  heroLabel: { fontFamily: F.s, fontSize: 13, color: palette.violet100 },
  heroValue: { fontFamily: F.x, fontSize: 36, color: palette.white, marginVertical: 2 },
  split: { flexDirection: "row", gap: 12, marginBottom: 22 },
  stat: { flex: 1, gap: 2, padding: 16, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  statValue: { fontFamily: F.x, fontSize: 24, color: palette.slate900 },
  section: { fontFamily: F.x, fontSize: 16, color: palette.slate900, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  thumb: { width: 52, height: 52, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: F.b, fontSize: 15, color: palette.slate900 },
  sub: { fontFamily: F.m, fontSize: 12.5, color: palette.slate500, marginTop: 2 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: palette.violet50 },
  badgeText: { fontFamily: F.x, fontSize: 12.5, color: palette.violet600 },
  empty: { alignItems: "center", gap: 8, paddingTop: 36 },
});
