// Summary of a finished event. Hosts see turnout and sales, guests see their visit.
import React, { useEffect, useState } from "react";
import { money } from "../../lib/currency";
import { Modal, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { useAuth } from "@clerk/clerk-expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiFetch } from "../../lib/apiFetch";
import { palette } from "../../constants/theme";
import AttendanceSheet from "../MyBookings/AttendanceSheet";
import ReviewsSection from "../Reviews/ReviewsSection";

export interface SummaryEventData {
  _id: string;
  title: string;
  emoji?: string;
  kind?: string;
  priceCents?: number | null;
  attendees?: any[];
  location?: { formattedAddress?: string; city?: string };
  bannerUri?: string;
  bannerImage?: string;
  date?: string;
  time?: string;
  creatorClerkId?: string;
  creatorName?: string;
}

interface HistorySummaryModalProps {
  visible: boolean;
  onClose: () => void;
  event: SummaryEventData | null;
}

function Stat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }) {
  return (
    <View style={S.stat}>
      <View style={S.statIcon}><Ionicons name={icon} size={18} color={palette.violet600} /></View>
      <Text style={S.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={S.statLabel}>{label}</Text>
    </View>
  );
}

export default function HistorySummaryModal({ visible, onClose, event: e }: HistorySummaryModalProps) {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<any[]>([]);
  const [showAttendance, setShowAttendance] = useState(false);

  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  useEffect(() => {
    if (!visible || !e || !API_BASE) return;
    let cancelled = false;
    setReviews([]);
    setLoading(true);
    (async () => {
      try {
        const res = await apiFetch(`${API_BASE}/api/reviews?eventId=${e._id}`, {
          headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined,
        });
        const json = await res.json();
        if (!cancelled && json.ok && json.reviews) setReviews(json.reviews);
      } catch (err) {
        console.error("Failed to fetch reviews:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [visible, e?._id]);

  if (!e) return null;

  const isHost = !!userId && e.creatorClerkId === userId;
  const attendees = Array.isArray(e.attendees) ? e.attendees : [];
  const total = attendees.length;
  const checkedIn = attendees.filter((a: any) => a.checkedIn).length;
  const turnout = total ? Math.round((checkedIn / total) * 100) : 0;
  const rupees = (e.priceCents || 0) / 100;
  const sales = Math.round(rupees * total);
  const avg = reviews.length ? (reviews.reduce((n, r) => n + (r.rating || 0), 0) / reviews.length).toFixed(1) : "–";
  const mine = attendees.find((a: any) => a.clerkId === userId);
  const banner = e.bannerUri || e.bannerImage || "";
  const d = e.date ? new Date(`${e.date.slice(0, 10)}T00:00:00`) : null;
  const when = d && !Number.isNaN(d.getTime())
    ? [d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" }), e.time].filter(Boolean).join(" · ")
    : "";

  const share = async () => {
    try {
      await Share.share({
        title: e.title,
        message: `${e.title}${when ? ` (${when})` : ""}: ${total} joined${reviews.length ? `, rated ${avg}/5` : ""}.`,
      });
    } catch {}
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={S.screen}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
          <View style={S.hero}>
            {banner
              ? <Image source={{ uri: banner }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              : <Text style={{ fontSize: 80 }}>{e.emoji || "📍"}</Text>}
            <LinearGradient colors={["rgba(15,23,42,0.4)", "transparent", "rgba(15,23,42,0.9)"]} style={StyleSheet.absoluteFill} />
            <View style={S.heroText}>
              <View style={S.badge}>
                <Ionicons name="checkmark-circle" size={13} color={palette.white} />
                <Text style={S.badgeText}>Completed</Text>
              </View>
              <Text style={S.title} numberOfLines={2}>{e.title}</Text>
              {!!when && <Text style={S.heroMeta}>{when}</Text>}
              <Text style={S.heroMeta} numberOfLines={1}>{e.location?.formattedAddress || e.location?.city || ""}</Text>
            </View>
          </View>

          <View style={S.body}>
            <View style={S.stats}>
              <Stat icon="people" value={String(total)} label="Joined" />
              <Stat icon="star" value={avg} label={`${reviews.length} review${reviews.length === 1 ? "" : "s"}`} />
              {isHost
                ? <Stat icon="wallet" value={rupees ? money(sales * 100, (e as any).location?.countryCode) : "Free"} label={rupees ? "Ticket sales" : "Entry"} />
                : <Stat icon="ticket" value={rupees ? money(e.priceCents, (e as any).location?.countryCode) : "Free"} label="Ticket" />}
            </View>

            {isHost ? (
              <View style={S.card}>
                <View style={S.between}>
                  <Text style={S.cardTitle}>Turnout</Text>
                  <Text style={S.percent}>{turnout}%</Text>
                </View>
                <View style={S.barBg}><View style={[S.barFill, { width: `${turnout}%` }]} /></View>
                <Text style={S.sub}>{checkedIn} of {total} guests checked in</Text>
              </View>
            ) : (
              <View style={[S.card, S.visit]}>
                <View style={S.statIcon}><Ionicons name={mine?.checkedIn ? "checkmark-done" : "ticket-outline"} size={20} color={palette.violet600} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={S.cardTitle}>{mine?.checkedIn ? "You attended" : "You booked this event"}</Text>
                  <Text style={S.sub}>
                    {[e.creatorName && `Hosted by ${e.creatorName}`, mine?.checkedIn ? "Checked in" : "No check-in recorded"].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </View>
            )}

            {total > 0 && (
              <TouchableOpacity style={[S.card, S.between]} activeOpacity={0.85} onPress={() => setShowAttendance(true)}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  {attendees.filter((a: any) => a.imageUrl).slice(0, 5).map((a: any, i: number) => (
                    <Image key={a.clerkId || i} source={{ uri: a.imageUrl }} style={[S.face, i > 0 && { marginLeft: -10 }]} />
                  ))}
                  {total > 5 && <Text style={[S.sub, { marginTop: 0, marginLeft: 8 }]}>+{total - 5}</Text>}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={S.link}>Guest list</Text>
                  <Ionicons name="chevron-forward" size={16} color={palette.violet600} />
                </View>
              </TouchableOpacity>
            )}

            <ReviewsSection reviews={reviews} loading={loading} />
          </View>
        </ScrollView>

        <View style={[S.topBar, { top: insets.top + 8 }]}>
          <TouchableOpacity style={S.round} onPress={onClose} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={22} color={palette.slate900} />
          </TouchableOpacity>
          <TouchableOpacity style={S.round} onPress={share} accessibilityLabel="Share">
            <Ionicons name="share-social-outline" size={20} color={palette.slate900} />
          </TouchableOpacity>
        </View>
      </View>

      <AttendanceSheet visible={showAttendance} onClose={() => setShowAttendance(false)} attendees={attendees} hostView={isHost} onOpenProfile={onClose} />
    </Modal>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white },
  hero: { height: 300, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet200 },
  heroText: { position: "absolute", left: 20, right: 20, bottom: 44 },
  badge: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", height: 26, paddingHorizontal: 10, borderRadius: 999, backgroundColor: palette.violet600 },
  badgeText: { fontSize: 12, fontFamily: "Figtree_700Bold", color: palette.white },
  title: { marginTop: 8, fontSize: 26, lineHeight: 31, fontFamily: "Figtree_700Bold", color: palette.white },
  heroMeta: { marginTop: 3, fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate200 },
  body: { marginTop: -24, paddingHorizontal: 20, paddingTop: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: palette.white },
  stats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: palette.slate200 },
  statIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  statValue: { marginTop: 10, fontSize: 22, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  statLabel: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  card: { marginTop: 12, padding: 16, borderRadius: 18, backgroundColor: palette.slate50 },
  visit: { flexDirection: "row", alignItems: "center", gap: 12 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontSize: 15, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  percent: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  barBg: { height: 8, marginTop: 10, borderRadius: 4, overflow: "hidden", backgroundColor: palette.slate200 },
  barFill: { height: "100%", borderRadius: 4, backgroundColor: palette.violet600 },
  sub: { marginTop: 6, fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  face: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: palette.white, backgroundColor: palette.violet100 },
  link: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  topBar: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.92)" },
});
