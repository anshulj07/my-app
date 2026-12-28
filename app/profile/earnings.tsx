import React, { useCallback, useEffect, useState } from "react";
import { money } from "../../lib/currency";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../lib/apiFetch";
import { palette } from "../../constants/theme";
import { Screen, Loading, ErrorText, useApi, F } from "../../components/profile/SettingsUI";

// each event is priced in its own country's currency
const amount = (cents: number, e?: any) => money(cents, e?.location?.countryCode);

export default function EarningsDetail() {
  const router = useRouter();
  const { userId } = useAuth();
  const { base, headers } = useApi();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!base || !userId) return;
    setLoading(true); setErr(null);
    try {
      const res = await apiFetch(`${base}/api/bookings/my-bookings?clerkUserId=${encodeURIComponent(userId)}&limit=500`, { headers });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Failed to load data");
      const list = (Array.isArray(json.createdEvents) ? json.createdEvents : [])
        .filter((e: any) => e.kind === "paid")
        .map((e: any) => {
          // Ended events store their totals; live ones are summed from paid attendees.
          if (e.finalEarnings == null) {
            const paid = Array.isArray(e.attendees) ? e.attendees.filter((a: any) => a.isPaid || !!a.razorpayPaymentId).length : 0;
            return { ...e, earned: paid * (e.priceCents || 0), guests: paid };
          }
          return { ...e, earned: e.finalEarnings, guests: e.finalAttendeeCount ?? 0 };
        })
        .filter((e: any) => e.earned > 0 || e.status === "ended" || e.status === "completed")
        .sort((a: any, b: any) => new Date(b.endedAt || b.startsAt || 0).getTime() - new Date(a.endedAt || a.startsAt || 0).getTime());
      setEvents(list);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [base, userId]);

  useEffect(() => { load(); }, [load]);

  const total = events.reduce((sum, e) => sum + (e.earned || 0), 0);
  const guests = events.reduce((sum, e) => sum + (e.guests || 0), 0);

  return (
    <Screen title="Earnings">
      <View style={L.hero}>
        <Text style={L.heroLabel}>Total earned</Text>
        <Text style={L.heroValue}>{amount(total, events[0])}</Text>
        <Text style={L.heroSub}>{events.length} paid {events.length === 1 ? "event" : "events"} · {guests} paying {guests === 1 ? "guest" : "guests"}</Text>
      </View>

      <Pressable style={[L.row, { marginBottom: 16 }]} onPress={() => router.push("/profile/payout" as any)} accessibilityRole="button">
        <View style={L.emoji}><Ionicons name="card-outline" size={22} color={palette.violet600} /></View>
        <Text style={[L.title, { flex: 1 }]}>Payout details</Text>
        <Ionicons name="chevron-forward" size={18} color={palette.slate400} />
      </Pressable>

      {loading ? <Loading /> : err ? (
        <Pressable onPress={load}><ErrorText text={`${err}. Tap to retry.`} /></Pressable>
      ) : events.length === 0 ? (
        <View style={L.empty}>
          <Ionicons name="wallet-outline" size={36} color={palette.slate300} />
          <Text style={L.title}>No earnings yet</Text>
          <Text style={L.sub}>Money from your paid events shows up here.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {events.map((e) => (
            <Pressable key={e._id} style={L.row}
              onPress={() => router.push({ pathname: "/event-interest/[eventId]", params: { eventId: e._id, kind: e.kind, title: e.title, emoji: e.emoji || "📍" } } as any)}>
              <View style={L.emoji}><Text style={{ fontSize: 24 }}>{e.emoji || "🎟"}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={L.title} numberOfLines={1}>{e.title}</Text>
                <Text style={L.sub}>{new Date(e.endedAt || e.startsAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} · {e.guests} {e.guests === 1 ? "guest" : "guests"}</Text>
              </View>
              <Text style={L.amount}>{amount(e.earned || 0, e)}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const L = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, backgroundColor: palette.violet600, marginBottom: 16 },
  heroLabel: { fontFamily: F.s, fontSize: 13, color: palette.violet100 },
  heroValue: { fontFamily: F.x, fontSize: 36, color: palette.white, marginVertical: 2 },
  heroSub: { fontFamily: F.m, fontSize: 13, color: palette.violet100 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  emoji: { width: 48, height: 48, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: F.b, fontSize: 15, color: palette.slate900 },
  sub: { fontFamily: F.m, fontSize: 12.5, color: palette.slate500, marginTop: 2 },
  amount: { fontFamily: F.x, fontSize: 15, color: palette.green700 },
  empty: { alignItems: "center", gap: 8, paddingTop: 48 },
});
