// components/MyBookings/MyBookingsScreen.tsx
import { palette } from "../../constants/theme";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, ActivityIndicator, ScrollView,
  TouchableOpacity, StatusBar, StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { useRouter, useFocusEffect } from "expo-router";
import { apiFetch } from "../../lib/apiFetch";
import CreatedTab, { EventDoc } from "./Tabs/CreatedTab";
import GoingTab from "./Tabs/GoingTab";
import PastTab from "./Tabs/PastTab";
import HistorySummaryModal from "../profile/HistorySummaryModal";
import { useNotifications } from "../../context/NotificationContext";
import NotificationSheet from "./NotificationSheet";
import Ionicons from "@expo/vector-icons/Ionicons";

const C = {
  bg:          palette.white,
  white:       palette.white,
  card:        palette.white,
  border:      palette.slate200,
  ink:         palette.slate900,
  muted:       palette.slate500,
  accent:      palette.violet600,
  accentLight: palette.violet50,
  red:         palette.red600,
};

type TabKey = "created" | "going" | "past";

function eventStartMs(ev: EventDoc): number {
  if (ev.startsAt) { const t = new Date(ev.startsAt).getTime(); if (Number.isFinite(t)) return t; }
  const date = (ev.date ?? "").trim(); const time = (ev.time ?? "").trim();
  // Using a more robust parser that doesn't force UTC
  if (date && time) { const t = new Date(`${date} ${time}`).getTime(); if (Number.isFinite(t)) return t; }
  if (date) { const t = new Date(date).getTime(); if (Number.isFinite(t)) return t; }
  return Number.POSITIVE_INFINITY;
}

function getEventState(ev: EventDoc): "upcoming" | "ongoing" | "past" {
  const status = String(ev.status || "active").toLowerCase();
  if (status === "ended" || status === "completed" || status === "past") return "past";
  if (status === "live" || status === "ongoing") return "ongoing";
  
  const start = eventStartMs(ev);
  if (!Number.isFinite(start) || start === Number.POSITIVE_INFINITY) return "upcoming";
  
  const now = Date.now();
  const endTs = ev.endsAt ? new Date(ev.endsAt).getTime() : start + (4 * 3600000); // Default 4 hours duration
  
  if (now > endTs) return "past";
  if (now >= start && now <= endTs) return "ongoing";
  
  return "upcoming";
}

export default function MyBookingsScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const { user } = useUser();
  const onboardingComplete = user?.unsafeMetadata?.onboardingComplete === true;
  const insets = useSafeAreaInsets();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey;

  const [tab, setTab] = useState<TabKey>("created");
  const [allCreated, setAllCreated] = useState<EventDoc[]>([]);
  const [goingEvents, setGoingEvents] = useState<EventDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [admitBusy, setAdmitBusy] = useState<Record<string, boolean>>({});
  
  const { notifications, unreadCount, refresh: refreshNotifs, markAsRead, loading: notifsLoading } = useNotifications();

  const { getToken } = useAuth();
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const [supportUnread, setSupportUnread] = useState(0);
  useFocusEffect(useCallback(() => {
    const check = async () => {
      try {
        const res = await apiFetch(`${API_BASE}/api/support?count=1`, { headers: { Authorization: `Bearer ${await tokenRef.current()}` } });
        if (res.ok) setSupportUnread((await res.json()).unread || 0);
      } catch {}
    };
    check();
    const timer = setInterval(check, 15000); // team replies can arrive while the tab is open
    return () => clearInterval(timer);
  }, [API_BASE]));

  const load = useCallback(async () => {
    console.log("[MyBookingsScreen] load called. API_BASE:", API_BASE, "userId:", userId, "onboardingComplete:", onboardingComplete);
    if (!API_BASE || !userId) {
      console.log("[MyBookingsScreen] load aborted: missing API_BASE or userId");
      return;
    }
    setLoading(true);
    try {
      const headers = { "Content-Type": "application/json", "x-api-key": EVENT_API_KEY || "" };
      console.log("[MyBookingsScreen] Fetching bookings from:", `${API_BASE}/api/bookings/...`);
      const [cRes, gRes] = await Promise.all([
        apiFetch(`${API_BASE}/api/bookings/my-bookings?clerkUserId=${userId}`, { headers }),
        apiFetch(`${API_BASE}/api/bookings/going?clerkUserId=${userId}`, { headers }),
      ]);
      console.log("[MyBookingsScreen] Fetch responses received. my-bookings status:", cRes.status, "going status:", gRes.status);
      
      let cJson = { createdEvents: [] };
      let gJson = { events: [] };

      if (cRes.ok) {
        cJson = await cRes.json();
      } else {
        console.error("[MyBookingsScreen] my-bookings failed:", await cRes.text().catch(() => ""));
      }

      if (gRes.ok) {
        gJson = await gRes.json();
      } else {
        console.error("[MyBookingsScreen] going failed:", await gRes.text().catch(() => ""));
      }
      
      setAllCreated(cJson.createdEvents || []);
      setGoingEvents(gJson.events || []);
    } catch (e) {
      console.error("[MyBookingsScreen] Load error:", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [API_BASE, userId, EVENT_API_KEY]);

  // reload every time the tab is opened, so new and deleted events show up
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const [summaryModal, setSummaryModal] = useState<{ visible: boolean; event: EventDoc | null }>({ visible: false, event: null });

  const onRefresh = () => { setRefreshing(true); load(); refreshNotifs(); };

  const handleEventPress = (ev: EventDoc) => {
    const isPast = getEventState(ev) === "past";
    // Card clicks ALWAYS open the premium detail page
    router.push({
      pathname: "/newApp/event-detail",
      params: { 
        eventId: ev._id, 
        title: ev.title, 
        emoji: ev.emoji,
        isPast: isPast ? "true" : "false",
        bannerUri: ev.bannerUri || (ev as any).bannerImage || (ev as any).banner || "",
        date: ev.date || "",
        time: ev.time || "",
        formattedAddress: ev.location?.formattedAddress || ev.address || "",
        creatorName: (ev as any).creatorName || "",
        creatorAvatar: (ev as any).creatorAvatar || "",
        kind: ev.kind || "event",
        priceCents: String((ev as any).priceCents ?? 0),
        joinPolicy: (ev as any).joinPolicy || "anyone_can_join",
        isRecurring: String((ev as any).isRecurring === true),
        eventStr: JSON.stringify(ev)
      }
    });
  };

  const handleSummaryPress = (ev: EventDoc) => {
    // Specifically open the Summary Modal
    setSummaryModal({ visible: true, event: ev });
  };

  const handleManagePress = (ev: EventDoc) => {
    // For created tab: Manage button opens dashboard
    router.push({
      pathname: "/event-interest/[eventId]",
      params: { eventId: ev._id, kind: ev.kind, title: ev.title, emoji: ev.emoji || "📍" },
    });
  };

  const handleAdmitNotif = async (item: any) => {
    if (!API_BASE || !userId) return;
    const key = `${item.id}-admit`;
    setAdmitBusy(prev => ({ ...prev, [key]: true }));
    try {
      const res = await apiFetch(`${API_BASE}/api/events/admit-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": EVENT_API_KEY || "" },
        body: JSON.stringify({
          eventId: item.eventId,
          creatorClerkId: userId,
          requestClerkUserId: item.userClerkId,
          action: "admit",
        }),
      });
      if (res.ok) {
        refreshNotifs();
        load();
      }
    } catch (e) {
      console.log("Admit error", e);
    } finally {
      setAdmitBusy(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleRejectNotif = async (item: any) => {
    if (!API_BASE || !userId) return;
    const key = `${item.id}-reject`;
    setAdmitBusy(prev => ({ ...prev, [key]: true }));
    try {
      const res = await apiFetch(`${API_BASE}/api/events/admit-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": EVENT_API_KEY || "" },
        body: JSON.stringify({
          eventId: item.eventId,
          creatorClerkId: userId,
          requestClerkUserId: item.userClerkId,
          action: "reject",
        }),
      });
      if (res.ok) {
        refreshNotifs();
      }
    } catch (e) {
      console.log("Reject error", e);
    } finally {
      setAdmitBusy(prev => ({ ...prev, [key]: false }));
    }
  };

  const handlePressNotifEvent = (eventId: string) => {
    router.push({
      pathname: "/newApp/event-detail",
      params: { eventId }
    });
  };

  const handlePressUser = (clerkUserId: string) => {
    router.push({
      pathname: "/profile/[clerkUserId]",
      params: { clerkUserId }
    });
  };

  const sortActiveEvents = (list: EventDoc[]) => {
    return [...list].sort((a, b) => {
      const stateA = getEventState(a);
      const stateB = getEventState(b);
      if (stateA === "ongoing" && stateB !== "ongoing") return -1;
      if (stateA !== "ongoing" && stateB === "ongoing") return 1;
      return eventStartMs(a) - eventStartMs(b);
    });
  };

  const filteredCreated = useMemo(() => {
    let list = allCreated.filter(e => getEventState(e) !== "past");
    return sortActiveEvents(list);
  }, [allCreated]);

  const filteredGoing = useMemo(() => {
    let list = goingEvents.filter(e => getEventState(e) !== "past");
    return sortActiveEvents(list);
  }, [goingEvents]);

  const filteredPast = useMemo(() => {
    let list = [...allCreated, ...goingEvents].filter(e => getEventState(e) === "past");
    return list.sort((a, b) => eventStartMs(b) - eventStartMs(a)); // newest first
  }, [allCreated, goingEvents]);

  const TOP = insets.top + 12;

  return (
    <View style={S.screen}>
      <StatusBar barStyle="dark-content" />
      
      {/* ── HEADER ── */}
      <View style={[S.header, { paddingTop: TOP }]}>
        <View style={{ flex: 1 }}>
          <Text style={S.headerTitle}>My Bookings</Text>
        </View>
        <TouchableOpacity style={[S.iconBtn, { marginRight: 10 }]} onPress={() => router.push("/support-inbox" as any)} accessibilityLabel="Support chats">
          <Ionicons name="headset-outline" size={22} color={C.ink} />
          {supportUnread > 0 && (
            <View style={S.notifBadge}><Text style={S.notifText}>{supportUnread > 9 ? "9+" : supportUnread}</Text></View>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={S.iconBtn} onPress={() => setShowNotifs(true)} accessibilityLabel="Notifications">
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {unreadCount > 0 && (
            <View style={S.notifBadge}><Text style={S.notifText}>{unreadCount > 9 ? "9+" : unreadCount}</Text></View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── TABS ── */}
      <View style={S.tabs}>
        <TabBtn label="Hosting" active={tab === "created"} onPress={() => setTab("created")} count={filteredCreated.length} />
        <TabBtn label="Going" active={tab === "going"} onPress={() => setTab("going")} count={filteredGoing.length} />
        <TabBtn label="Past" active={tab === "past"} onPress={() => setTab("past")} count={filteredPast.length} />
      </View>

      {/* ── CONTENT ── */}
      <View style={{ flex: 1, marginTop: 10, backgroundColor: "transparent", borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
        {loading ? (
          <ActivityIndicator size="large" color={C.accent} style={{ marginTop: 50 }} />
        ) : tab === "created" ? (
          <CreatedTab 
            created={filteredCreated} 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            onPressEvent={handleEventPress} 
            onManageEvent={handleManagePress}
          />
        ) : tab === "going" ? (
          <GoingTab going={filteredGoing} refreshing={refreshing} onRefresh={onRefresh} onPressEvent={handleEventPress} />
        ) : (
          <PastTab 
            past={filteredPast} 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            onPressEvent={handleEventPress} 
            onSummaryEvent={handleSummaryPress}
          />
        )}
      </View>

      <NotificationSheet
        visible={showNotifs}
        onClose={() => setShowNotifs(false)}
        items={notifications}
        loading={notifsLoading}
        onMarkRead={markAsRead}
        admitBusy={admitBusy}
        onAdmit={handleAdmitNotif}
        onReject={handleRejectNotif}
        onPressEvent={handlePressNotifEvent}
        onPressUser={handlePressUser}
      />

      <HistorySummaryModal 
        visible={summaryModal.visible} 
        onClose={() => setSummaryModal({ ...summaryModal, visible: false })} 
        event={summaryModal.event} 
      />
    </View>
  );
}

function TabBtn({ label, active, onPress, count }: { label: string; active: boolean; onPress: () => void; count: number }) {
  return (
    <TouchableOpacity style={[S.tab, active && S.tabOn]} onPress={onPress} accessibilityState={{ selected: active }}>
      <Text style={[S.tabText, active && { color: C.accent }]}>{label}{count > 0 ? `  ${count}` : ""}</Text>
    </TouchableOpacity>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.white },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20 },
  headerTitle: { fontSize: 26, fontFamily: "Figtree_700Bold", color: C.ink, letterSpacing: -0.5 },
  headerSub: { marginTop: 1, fontSize: 13, fontFamily: "Figtree_500Medium", color: C.muted },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: palette.slate100 },
  notifBadge: { position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: C.red },
  notifText: { fontSize: 10, fontFamily: "Figtree_700Bold", color: C.white },
  tabs: { flexDirection: "row", marginTop: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: C.border },
  tab: { flex: 1, height: 44, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  tabOn: { borderBottomColor: C.accent },
  tabText: { fontSize: 15, fontFamily: "Figtree_600SemiBold", color: C.muted },
});
