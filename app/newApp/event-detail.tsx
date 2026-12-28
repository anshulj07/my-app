// app/newApp/event-detail.tsx
import { palette } from "../../constants/theme";
import { money } from "../../lib/currency";
import React, { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, ActivityIndicator,
  StyleSheet, Platform, StatusBar, Animated, BackHandler,
  Dimensions, Share, Modal, TextInput, Alert, Linking
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams, useNavigation } from "expo-router";
import { FixSummary, requiredFixes } from "../../components/moderation/FixNote";
import { apiFetch } from "../../lib/apiFetch";
import { openSupport } from "../../lib/support";
import { openReport } from "../../lib/reports";
import JoinEventButton from "../../components/ClickPin/JoinEventButton";
import AttendanceSheet from "../../components/MyBookings/AttendanceSheet";
import ReviewsSection from "../../components/Reviews/ReviewsSection";
import GoingCard from "../../components/Reviews/GoingCard";
import OtpVerifyModal from "../../components/modals/OtpVerifyModal";
import BroadcastModal from "../../components/modals/BroadcastModal";


const { width: SW } = Dimensions.get("window");
const IMG_H = 320;
const PAD = 20;

const C = {
  bg:      palette.green50,
  white:   palette.white,
  accent:  palette.violet600,
  ink:     palette.slate900,
  ink2:    palette.slate700,
  muted:   palette.slate500,
  border:  palette.slate200,
  gold:    palette.amber500,
  green:   palette.green700,
  red:     palette.red600,
};

export type EventDetailParams = { 
    eventId: string; 
    isRecurring?: string;
    title: string; 
    emoji: string; 
    booking?: string; 
    isPast?: string;
    bannerUri?: string;
    date?: string;
    time?: string;
    formattedAddress?: string;
    creatorName?: string;
    creatorAvatar?: string;
    kind?: string;
    priceCents?: string;
    joinPolicy?: string;
    isJoined?: string;
    isPending?: string;
    lat?: string;
    lng?: string;
    maxCapacity?: string;
    eventStr?: string;
    creatorClerkId?: string;
    isVerified?: string;
    endDate?: string;
    endTime?: string;
    bookingWindowDays?: string;
};

// embedded: rendered inside the map drawer instead of as its own route.
type Embedded = { expanded: boolean; onBack: () => void };

export default function EventDetailScreen() {
  const params = useLocalSearchParams<EventDetailParams>();
  return <EventDetail key={params.eventId} params={params} />;
}

export function EventDetail({ params, embedded }: { params: EventDetailParams; embedded?: Embedded }) {
  const safeInsets = useSafeAreaInsets();
  // Inside the drawer the tab bar already covers the bottom inset, and at half height there is no status bar above.
  const insets = embedded
    ? { ...safeInsets, bottom: 0, top: embedded.expanded ? safeInsets.top : 8 }
    : safeInsets;
  const router = useRouter();
  const navigation = useNavigation();
  const goBack = () => (embedded ? embedded.onBack() : router.back());
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  const { userId } = useAuth();
  const { user } = useUser();

  const [event, setEvent] = useState<any>(() => {
    try { return params.eventStr ? JSON.parse(params.eventStr) : null; } catch { return null; }
  });
  const [reviews, setReviews] = useState<any[]>([]);
  const [hostRating, setHostRating] = useState<{ avg: number; count: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showAttendeesModal, setShowAttendeesModal] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState("");
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const scrollY = useRef(new Animated.Value(0)).current;
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey;

  const loadAll = useCallback(async () => {
    if (!API_BASE || !params.eventId) return;
    try {
      const [eRes, rRes] = await Promise.all([
        apiFetch(`${API_BASE}/api/events/${params.eventId}`, {
          method: "GET", headers: { "x-api-key": EVENT_API_KEY || "" },
        }),
        apiFetch(`${API_BASE}/api/reviews?eventId=${params.eventId}`, {
          method: "GET", headers: { "x-api-key": EVENT_API_KEY || "" },
        })
      ]);
      const eJson = await eRes.json().catch(() => ({}));
      const rJson = await rRes.json().catch(() => ({}));
      setEvent(eJson?.event ?? eJson);
      if (rJson.ok) setReviews(rJson.reviews || []);

      const found = eJson?.event ?? eJson;
      const hostId = found?.creatorClerkId || found?.clerkUserId;
      if (hostId) {
        const hRes = await apiFetch(`${API_BASE}/api/reviews?hostId=${encodeURIComponent(hostId)}`, {
          method: "GET", headers: { "x-api-key": EVENT_API_KEY || "" },
        });
        const hJson = await hRes.json().catch(() => ({}));
        if (hJson.ok) setHostRating({ avg: hJson.avg, count: hJson.count });
      }
    } catch (err) {
      console.log("Load error", err);
    } finally {
      setLoading(false);
    }
  }, [params.eventId, API_BASE, EVENT_API_KEY]);

  useEffect(() => {
    try {
      const parsed = params.eventStr ? JSON.parse(params.eventStr) : null;
      setEvent(parsed);
    } catch {
      setEvent(null);
    }
    setReviews([]);
    setLoading(true);
    
    // let the screen transition start before fetching
    const task = setTimeout(loadAll, 0);
    return () => clearTimeout(task);
  }, [loadAll]);

  // ✅ Android hardware back button — always go exactly one page back
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      // The drawer stays mounted under pushed screens, so only handle back while visible.
      if (!navigation.isFocused()) return false;
      goBackRef.current();
      return true; // prevents default (app exit)
    });
    return () => sub.remove();
  }, [navigation]);

  const submitReview = async () => {
    if (!newComment.trim() || !userId || !event) return;
    setSubmitting(true);
    const hostId = event.clerkUserId || event.creatorClerkId;

    try {
      const res = await apiFetch(`${API_BASE}/api/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": EVENT_API_KEY || "" },
        body: JSON.stringify({
          eventId: params.eventId,
          reviewerId: userId,
          hostId: hostId,
          rating: newRating,
          comment: newComment,
        }),
      });
      if (res.ok) {
        setNewComment("");
        setNewRating(5);
        setShowReviewModal(false);
        loadAll();
      } else {
        const errJson = await res.json().catch(() => ({}));
        Alert.alert("Error", errJson.error || "Failed to submit review");
      }
    } catch (e) {
      Alert.alert("Error", "Error submitting review");
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    const date = ev?.date || params.date || "";
    const time = ev?.time || params.time || "";
    const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
    const t = /^(\d{1,2}):(\d{2})/.exec(time);
    const when = [
      d && new Date(+d[1], +d[2] - 1, +d[3]).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }),
      t && `${+t[1] % 12 || 12}:${t[2]} ${+t[1] < 12 ? "AM" : "PM"}`,
    ].filter(Boolean).join(" · ");
    const link = API_BASE ? `${String(API_BASE).replace(/\/$/, "")}/e/${params.eventId}` : "";
    const message = [
      isHost ? "You're invited to my event!" : "Want to join me for this?",
      "",
      `${ev?.emoji || params.emoji || "🎉"} ${title}`,
      when && `📅 ${when}`,
      address && `📍 ${address}`,
      ev?.meetupPoint && `🤝 Meet at: ${ev.meetupPoint}`,
      `🎟️ ${price === money(0, ev?.location?.countryCode) ? "Free" : price}`,
      link && `\nSee details and join:\n${link}`,
    ].filter((line) => line === "" || !!line).join("\n");
    try {
      await Share.share({ title, message });
    } catch {}
  };

  const openDirections = () => {
    const q = lat && lng ? `${lat},${lng}` : address;
    if (q) Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`);
  };

  const handleEdit = () => {
    router.push({
      pathname: isRecurringEvent ? "/edit-recurring/[eventId]" : "/edit-event/[eventId]",
      params: { eventId: params.eventId }
    } as any);
  };

  // ✅ INSTANT FIX: Use parsed event immediately. Fallback to params if not present.
  const ev = (event?._id === params.eventId || event?.eventId === params.eventId) ? event : null;
  const kind = ev?.kind || params.kind || "event";
  const isRecurringEvent = ev?.isRecurring === true || String(ev?.isRecurring) === "true" || ev?.kind === "recurring" || params.kind === "recurring" || String(params.isRecurring) === "true";


  const title = ev?.title || params.title || "Event";
  const banner = ev?.bannerUri || (ev as any)?.bannerImage || params.bannerUri || "";
  const attendees = ev?.attendees ?? [];
  const address: string = ev?.location?.formattedAddress || params.formattedAddress || "";
  const lat = ev?.location?.lat ?? (params.lat ? Number(params.lat) : undefined);
  const lng = ev?.location?.lng ?? (params.lng ? Number(params.lng) : undefined);
  const price = ev?.kind === "free" || params.kind === "free" ? "Free" : money(ev?.priceCents || Number(params.priceCents || 0), ev?.location?.countryCode);
  const isHost = userId === (ev?.creatorClerkId || ev?.clerkUserId) || (ev == null && !!params.creatorClerkId && userId === params.creatorClerkId);

  // ✅ Fix: Instantly use the current user's profile if they are the host, instead of "Local Host"
  let finalCreatorName = ev?.creatorName || params.creatorName || "Local Host";
  let finalCreatorAvatar = ev?.creatorAvatar || params.creatorAvatar || "https://i.pravatar.cc/100";

  if (isHost && (finalCreatorName === "Local Host" || !finalCreatorName)) {
    finalCreatorName = user?.fullName || user?.firstName || "Local Host";
  }
  if (isHost && (!finalCreatorAvatar || finalCreatorAvatar.includes("pravatar"))) {
    finalCreatorAvatar = user?.imageUrl || "https://i.pravatar.cc/100";
  }

  const joinedInfo = useMemo(() => {
    if (!userId) return null;
    if (ev?.attendees) {
      return (ev.attendees as any[]).find(a => (a.clerkId || a.clerkUserId || a.userId) === userId);
    }
    return params.isJoined === "true" ? { clerkId: userId } : null;
  }, [userId, ev?.attendees, params.isJoined]);

  const isJoined = !!joinedInfo;
  const isPast   = params.isPast === "true" || ev?.status === "completed" || ev?.status === "past";
  
  const pendingInfo = useMemo(() => {
    if (!userId) return null;
    if (ev?.pendingRequests) {
      return (ev.pendingRequests as any[]).find(p => (p.clerkUserId || p.userId) === userId);
    }
    return params.isPending === "true" ? { clerkUserId: userId } : null;
  }, [userId, ev?.pendingRequests, params.isPending]);

  const isPending = !!pendingInfo;
  const startMs = useMemo(() => {
    if (ev?.startsAt) { const t = new Date(ev.startsAt).getTime(); if (Number.isFinite(t)) return t; }
    if (ev?.date || params.date) {
      const date = (ev?.date || params.date || "").trim();
      const time = (ev?.time || params.time || "").trim();
      if (date && time) { const t = new Date(`${date} ${time}`).getTime(); if (Number.isFinite(t)) return t; }
      if (date) { const t = new Date(date).getTime(); if (Number.isFinite(t)) return t; }
    }
    return Number.POSITIVE_INFINITY;
  }, [ev, params.date, params.time]);

  const isLive = useMemo(() => {
    const status = String(ev?.status || "active").toLowerCase();
    if (status === "ended" || status === "completed" || status === "past") return false;
    if (status === "live" || status === "ongoing") return true;
    if (!Number.isFinite(startMs) || startMs === Number.POSITIVE_INFINITY) return false;
    const now = Date.now();
    const endTs = ev?.endsAt ? new Date(ev.endsAt).getTime() : startMs + (4 * 3600000);
    return now >= startMs && now <= endTs;
  }, [ev?.status, ev?.endsAt, startMs]);

  const joinPolicy = ev?.joinPolicy || params.joinPolicy || "anyone_can_join";
  const maxCapacity = ev?.maxCapacity || (params.maxCapacity ? Number(params.maxCapacity) : undefined);
  
  const isFull   = ev?.maxCapacity && attendees.length >= ev.maxCapacity;
  const isButtonDisabled = submitting || (isFull && !isJoined && !isPending) || (isLive && !isJoined && !isPending);

  const showOtp = useMemo(() => {
    if (!isJoined) return false;
    if (isPast) return false;
    const now = Date.now();
    // Show 60 mins before (3600000 ms)
    return now >= (startMs - 3600000);
  }, [isJoined, isPast, startMs]);

  const dateDisplay = useMemo(() => {
    if (isRecurringEvent) {
      if (Array.isArray(ev?.recurringSchedule) && ev.recurringSchedule.length > 0) {
        const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const rDays = ev.recurringSchedule.map((s: any) => days[s.day]).join(", ");
        return `Every ${rDays}`;
      } else if (Array.isArray(ev?.recurringDays) && ev.recurringDays.length > 0) {
        const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const rDays = ev.recurringDays.map((d: any) => days[d]).join(", ");
        return `Every ${rDays}`;
      }
      return "Recurring Event";
    }
    let d1 = ev?.date || params.date || "";
    let d2 = ev?.endDate || params.endDate || "";
    if (ev?.startsAt) {
      d1 = new Date(ev.startsAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    }
    if (ev?.endsAt) {
      d2 = new Date(ev.endsAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    }
    // a one-day event stores the same end date; don't show it twice
    if (d2 === (ev?.date || params.date)) d2 = "";
    if (!d1) return "TBD";
    if (!d2 || d1 === d2) return d1;
    return `${d1} - ${d2}`;
  }, [ev, params]);

  const timeDisplay = useMemo(() => {
    if (isRecurringEvent) {
      if (Array.isArray(ev?.recurringSchedule) && ev.recurringSchedule.length > 0) {
        const first = ev.recurringSchedule[0];
        let t1 = first.startTime || "";
        let t2 = first.endTime || "";
        if (t1) {
          const [h, m] = t1.split(":");
          const d = new Date(); d.setHours(Number(h), Number(m));
          t1 = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        }
        if (t2) {
          const [h, m] = t2.split(":");
          const d = new Date(); d.setHours(Number(h), Number(m));
          t2 = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        }
        if (!t1) return "TBD";
        if (!t2 || t1 === t2) return t1;
        return `${t1} - ${t2}`;
      }
      return "Time varies";
    }
    let t1 = ev?.time || params.time || "";
    let t2 = ev?.endTime || params.endTime || "";
    if (ev?.startsAt) {
      t1 = new Date(ev.startsAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    if (ev?.endsAt) {
      t2 = new Date(ev.endsAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    if (!t1) return "TBD";
    if (!t2 || t1 === t2) return t1;
    return `${t1} - ${t2}`;
  }, [ev, params]);
  const handleLeave = async () => {
    const titleText = isPending ? "Cancel Join Request" : "Leave Event";
    const msgText = isPending 
      ? "Are you sure you want to cancel your registration request?" 
      : "Are you sure you want to cancel your registration?";

    Alert.alert(
      titleText,
      msgText,
      [
        { text: "No", style: "cancel" },
        { 
          text: "Yes, Cancel", 
          style: "destructive",
          onPress: async () => {
            setSubmitting(true);
            try {
              const res = await apiFetch(`${API_BASE}/api/events/leave`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-api-key": EVENT_API_KEY || "" },
                body: JSON.stringify({
                  eventId: params.eventId,
                  clerkUserId: userId
                }),
              });
              if (res.ok) {
                Alert.alert("Cancelled", isPending ? "Your request has been cancelled." : "You have left the event.");
                loadAll();
              } else {
                const json = await res.json().catch(() => ({}));
                Alert.alert("Error", json.error || "Failed to cancel");
              }
            } catch {
              Alert.alert("Error", "Something went wrong");
            } finally {
              setSubmitting(false);
            }
          }
        }
      ]
    );
  };

  // Header Animation
  const headerOpacity = scrollY.interpolate({
    inputRange: [IMG_H - 100, IMG_H - 50],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  const handleMessageHost = () => {
    if (isHost) return;
    if (!isJoined) {
      Alert.alert("Join to Message", "You must join this event/service to message the host.");
      return;
    }
    if (isPast) {
      Alert.alert("Chat Closed", "This event has ended and chatting is no longer available.");
      return;
    }
    
    router.push({
      pathname: "/newApp/chat/[userId]" as any,
      params: { 
        userId: ev?.creatorClerkId || ev?.clerkUserId, 
        name: ev?.creatorName || "Host", 
        avatarUrl: ev?.creatorAvatar 
      },
    });
  };

  // Removed full-screen white loading spinner early-return block to enable instant 0ms preloading!

  return (
    <View style={S.screen}>
      {(!embedded || embedded.expanded) && (
        <StatusBar barStyle="light-content" />
      )}
      
      {/* STICKY HEADER */}
      <Animated.View style={[S.stickyHeader, { height: insets.top + 55, opacity: headerOpacity }]}>
        <View style={[S.stickyInner, { paddingTop: insets.top }]}>
          <TouchableOpacity onPress={goBack} style={S.navIconBtn}>
            <Ionicons name="chevron-back" size={24} color={C.ink} />
          </TouchableOpacity>
          <Text style={S.stickyTitle} numberOfLines={1}>{title}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <TouchableOpacity onPress={handleShare} style={S.navIconBtn}>
              <Ionicons name="share-social-outline" size={22} color={C.ink} />
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
      >
        
        {/* HERO BANNER */}
        <View style={[S.bannerContainer, embedded && !embedded.expanded && { height: 170 }]}>
          {banner ? (
            <Image source={{ uri: banner }} style={S.banner} contentFit="cover" transition={300} placeholder={{ blurhash: "L6PZfSi_.AyE_3t7t7R**0o#DgR4" }} />
          ) : (
            <View style={[S.banner, { backgroundColor: palette.slate200, justifyContent: "center", alignItems: "center" }]}>
              <Text style={{ fontSize: 80 }}>{ev?.emoji || "📍"}</Text>
            </View>
          )}
          <LinearGradient colors={["rgba(15,23,42,0.35)", "transparent", "rgba(15,23,42,0.25)"]} style={StyleSheet.absoluteFill} pointerEvents="none" />
          
          <TouchableOpacity 
            style={[S.circleBtn, { position: "absolute", left: PAD, top: insets.top + 10 }]} 
            onPress={goBack}
          >
            <Ionicons name="arrow-back" size={20} color={C.ink} />
          </TouchableOpacity>

          <View style={{ position: "absolute", right: PAD, top: insets.top + 10 }}>
            <TouchableOpacity style={S.circleBtn} onPress={handleShare}>
              <Ionicons name="share-social-outline" size={20} color={C.ink} />
            </TouchableOpacity>
          </View>
        </View>

        {/* CONTENT */}
        <View style={S.body}>
          <View style={S.tagRow}>
            <View style={S.categoryTag}>
              <Text style={S.categoryText}>{kind.toUpperCase()}</Text>
            </View>
            <View style={S.policyTag}>
              <Ionicons name={joinPolicy === "approval" ? "shield-checkmark-outline" : "globe-outline"} size={13} color={palette.slate700} />
              <Text style={S.policyTagText}>{joinPolicy === "approval" ? "Approval required" : "Anyone can join"}</Text>
            </View>
            {isLive && (
              <View style={S.liveTag}>
                <View style={S.liveDot} />
                <Text style={S.liveText}>LIVE</Text>
              </View>
            )}
          </View>

          <Text style={S.mainTitle}>{title}</Text>
          {isHost && <FixSummary fixes={requiredFixes(ev)} onFix={handleEdit} />}

          {/* HOST */}
          <View style={S.hostRow}>
            <TouchableOpacity
              style={S.hostTap}
              activeOpacity={0.7}
              onPress={() => {
                const hostId = ev?.creatorClerkId || ev?.clerkUserId || params.creatorClerkId;
                if (hostId) router.push({ pathname: "/profile/[clerkUserId]", params: { clerkUserId: hostId } } as any);
              }}
            >
              <Image source={{ uri: finalCreatorAvatar }} style={S.hostImg} contentFit="cover" transition={200} />
              <View style={{ flex: 1 }}>
                <Text style={S.hostSub}>Hosted by</Text>
                <View style={S.row}>
                  <Text style={S.hostName} numberOfLines={1}>
                    {finalCreatorName === "Local Host" && !isHost ? "Host" : finalCreatorName}
                  </Text>
                  {(ev?.isVerified || params.isVerified === "true") && (
                    <Ionicons name="checkmark-circle" size={16} color={palette.violet600} style={{ marginLeft: 4 }} />
                  )}
                </View>
                {!!hostRating && (
                  <View style={S.ratingBadge}>
                    <Ionicons name={hostRating.count ? "star" : "star-outline"} size={13} color={C.gold} />
                    <Text style={S.ratingText}>
                      {hostRating.count ? `${hostRating.avg.toFixed(1)} (${hostRating.count})` : "No ratings yet"}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
            {!isHost && (
              <TouchableOpacity style={S.messageBtn} onPress={handleMessageHost} accessibilityLabel="Message host">
                <Ionicons name="chatbubble-ellipses-outline" size={16} color={C.accent} />
                <Text style={S.messageBtnText}>Message</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* WHEN / WHERE */}
          <View style={S.infoCard}>
            <View style={S.infoRow}>
              <View style={S.infoIcon}><Ionicons name="calendar" size={20} color={C.accent} /></View>
              <View style={{ flex: 1 }}>
                <Text style={S.infoTitle}>{dateDisplay}</Text>
                <Text style={S.infoSub}>{timeDisplay}</Text>
              </View>
            </View>
            <View style={S.infoLine} />
            <View style={S.infoRow}>
              <View style={S.infoIcon}><Ionicons name="location" size={20} color={C.accent} /></View>
              <View style={{ flex: 1 }}>
                <Text style={S.infoTitle} numberOfLines={1}>{address.split(",")[0] || "Location not set"}</Text>
                <Text style={S.infoSub} numberOfLines={2}>{address.split(",").slice(1).join(",").trim()}</Text>
              </View>
              <TouchableOpacity style={S.directionsBtn} onPress={openDirections} accessibilityLabel="Directions">
                <Ionicons name="navigate" size={18} color={palette.white} />
              </TouchableOpacity>
            </View>
          </View>

          {/* JOINED OTP */}
          {isJoined && !isPast && (
            <View style={[S.otpCard, !showOtp && { borderStyle: "solid", borderColor: C.border }]}>
              <View style={S.row}>
                <Ionicons name="ticket" size={20} color={showOtp ? C.accent : C.muted} />
                <Text style={[S.otpLabel, !showOtp && { color: C.muted }]}>Check-in OTP</Text>
              </View>
              {showOtp ? (
                <>
                  <Text style={S.otpValue}>{joinedInfo?.checkInOtp || (ev as any)?.myCheckInOtp || "----"}</Text>
                  <Text style={S.otpSub}>Show this to the host at the entrance</Text>
                </>
              ) : (
                <Text style={[S.otpSub, { marginTop: 8, textAlign: "center" }]}>
                  Unlocks 60 minutes before the event starts
                </Text>
              )}
            </View>
          )}

          {/* ATTENDEES */}
          <GoingCard attendees={attendees} capacity={maxCapacity || ev?.capacity} onPress={() => setShowAttendeesModal(true)} />

          {/* ABOUT */}
          {!!ev?.description && (
            <>
              <Text style={S.sectionTitle}>About</Text>
              <Text style={S.aboutText}>{ev.description}</Text>
            </>
          )}

          {/* MAP */}
          {!!ev?.meetupPoint && (
            <>
              <Text style={S.sectionTitle}>Meetup point</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: palette.violet50, borderWidth: 1, borderColor: palette.violet200 }}>
                <Ionicons name="flag" size={20} color={palette.violet600} />
                <Text style={{ flex: 1, fontFamily: "Figtree_600SemiBold", fontSize: 14.5, color: palette.slate900 }}>{ev.meetupPoint}</Text>
              </View>
            </>
          )}
          {!!lat && !!lng && (
            <>
              <Text style={S.sectionTitle}>Location</Text>
              <TouchableOpacity style={S.squareMap} activeOpacity={0.9} onPress={openDirections}>
                <Image
                  source={{ uri: `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=14&size=600x340&scale=2&markers=color:purple%7C${lat},${lng}&key=${(Constants.expoConfig?.extra as any)?.googleMapsKey}` }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={300}
                />
              </TouchableOpacity>
            </>
          )}

          {/* One-time events show only the host's rating; recurring ones keep their own reviews too */}
          {isRecurringEvent && (
            <ReviewsSection reviews={reviews} loading={loading} onWrite={isHost ? undefined : () => setShowReviewModal(true)} />
          )}

          {/* REPORT: any guest, joined or not */}
          {!isHost && (
            <TouchableOpacity
              accessibilityRole="button"
              style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, marginTop: 16 }}
              onPress={() => openReport({ category: "event", eventId: String(ev?._id || params.eventId), subject: title })}
            >
              <Ionicons name="flag-outline" size={17} color={palette.red600} />
              <Text style={{ fontFamily: "Figtree_600SemiBold", fontSize: 13.5, color: palette.red600 }}>Report event or host</Text>
            </TouchableOpacity>
          )}

          {/* HELP: for the host and for people who have joined */}
          {(isHost || isJoined) && (
            <TouchableOpacity
              accessibilityRole="button"
              style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, padding: 14, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 }}
              onPress={() => openSupport(`Hi, I need help with ${isHost ? "an event I am hosting" : "my booking"}.\nEvent: ${title}`, String(ev?._id || params.eventId), isHost ? "hosting" : isPast ? "past" : "going")}
            >
              <Ionicons name="headset-outline" size={22} color={palette.violet600} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Figtree_700Bold", fontSize: 14.5, color: palette.slate900 }}>Need help?</Text>
                <Text style={{ fontFamily: "Figtree_500Medium", fontSize: 12.5, color: palette.slate500 }}>Chat with our support team</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.slate400} />
            </TouchableOpacity>
          )}
        </View>

      </Animated.ScrollView>

      {/* STICKY FOOTER */}
      <View style={[S.footer, { paddingBottom: insets.bottom + 10 }]}>
        {isPast ? (
          // ── PAST EVENT VIEW ──
          !isHost && isJoined ? (
            <>
              <View>
                <Text style={S.footerLabel}>Experience</Text>
                <Text style={[S.footerPrice, { color: C.gold }]}>Completed</Text>
              </View>
              <TouchableOpacity style={S.reserveBtn} onPress={() => setShowReviewModal(true)}>
                <Ionicons name="star-outline" size={20} color={palette.white} />
                <Text style={S.reserveText}>{isRecurringEvent ? "Rate & Review" : "Rate host"}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="checkmark-done-circle" size={24} color={C.muted} />
                <Text style={{ fontSize: 16, fontFamily: "Figtree_600SemiBold", color: C.muted }}>This event has ended</Text>
              </View>
            </View>
          )
        ) : !isHost ? (
          // ── ACTIVE EVENT (GUEST) ──
          <>
            <View>
              {isJoined ? (
                <>
                  <Text style={S.footerLabel}>Status</Text>
                  <Text style={[S.footerPrice, { color: C.green, fontSize: 16 }]}>Joined ✓</Text>
                </>
              ) : isPending ? (
                <>
                  <Text style={S.footerLabel}>Status</Text>
                  <Text style={[S.footerPrice, { color: C.gold, fontSize: 16 }]}>Pending Approval</Text>
                </>
              ) : (
                <>
                  {kind === "free" || price === "Free" || price === money(0, ev?.location?.countryCode) ? (
                    <>
                      <Text style={S.footerLabel}>Price</Text>
                      <Text style={S.footerPrice}>Free</Text>
                    </>
                  ) : (
                    <>
                      <Text style={S.footerLabel}>Starts From</Text>
                      <Text style={S.footerPrice}>{price} <Text style={S.perPerson}>/ person</Text></Text>
                    </>
                  )}
                </>
              )}
            </View>
            <JoinEventButton
               eventId={params.eventId}
               kind={kind as any}
               priceCents={ev?.priceCents || Number(params.priceCents || 0)}
               eventTitle={title}
               countryCode={ev?.location?.countryCode}
               eventLocation={ev?.location?.formattedAddress || params.formattedAddress}
               creatorClerkId={ev?.creatorClerkId || ev?.clerkUserId}
               startDate={ev?.startsAt || ev?.date || params.date}
               durationHrs={ev?.durationHours || 1}
               autoOpen={params.booking === "true"}
               eventLat={ev?.location?.lat || (params.lat ? Number(params.lat) : undefined)}
               eventLng={ev?.location?.lng || (params.lng ? Number(params.lng) : undefined)}
               isRecurring={ev?.isRecurring === true || String(ev?.isRecurring) === "true" || ev?.kind === "recurring" || params.kind === "recurring"}
               recurringSchedule={ev?.recurringSchedule}
               bookingWindowDays={ev?.bookingWindowDays !== undefined ? ev.bookingWindowDays : (params.bookingWindowDays ? Number(params.bookingWindowDays) : undefined)}
               onJoined={() => loadAll()}
               joinPolicy={joinPolicy}
               disabled={isButtonDisabled}
               customTrigger={(onPress) => (
                 <TouchableOpacity 
                   style={[
                     S.reserveBtn, 
                     (isJoined || isPending) && { backgroundColor: C.red },
                     (isFull && !isJoined && !isPending) && { backgroundColor: palette.slate400 },
                     (isLive && !isJoined && !isPending) && { backgroundColor: palette.red600 }
                   ]} 
                   onPress={(isJoined || isPending) ? () => { handleLeave(); } : () => { onPress(); }}
                   disabled={isButtonDisabled}
                 >
                   {submitting || (loading && !ev) ? (
                     <ActivityIndicator color={palette.white} />
                   ) : (
                     <>
                       <Text style={S.reserveText}>
                         {isJoined ? "Cancel Booking" : (isPending ? "Cancel Request" : (isLive ? "Event Live" : (isFull ? "Event Full" : "Join Now")))}
                       </Text>
                       {!isJoined && !isPending && !isFull && !isLive && <Ionicons name="arrow-forward" size={18} color={palette.white} />}
                       {!isJoined && (isFull || isLive) && !isPending && <Ionicons name="lock-closed" size={18} color={palette.white} />}
                       {(isJoined || isPending) && <Ionicons name="close-circle" size={18} color={palette.white} />}
                     </>
                   )}
                 </TouchableOpacity>
               )}
             />
          </>
        ) : (
          // ── ACTIVE EVENT (HOST) ──
          <View style={S.hostActionsRow}>
            <TouchableOpacity style={S.editBtn} onPress={handleEdit}>
              <Ionicons name="create-outline" size={20} color={C.ink} />
              <Text style={S.editBtnText}>{isRecurringEvent ? "Edit Recurring" : "Edit Event"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.verifyBtn} onPress={() => setShowOtpModal(true)}>
              <Ionicons name="scan-outline" size={20} color={palette.white} />
              <Text style={S.verifyBtnText}>Verify OTP</Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.broadcastBtn} onPress={() => setShowBroadcastModal(true)}>
              <Ionicons name="megaphone-outline" size={20} color={palette.white} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <OtpVerifyModal
        visible={showOtpModal}
        onClose={() => setShowOtpModal(false)}
        eventId={params.eventId}
        eventTitle={event?.title}
        onSuccess={loadAll}
      />

      {/* BROADCAST MODAL */}
      <BroadcastModal
        visible={showBroadcastModal}
        onClose={() => setShowBroadcastModal(false)}
        eventId={params.eventId}
        hostClerkUserId={ev?.creatorClerkId || ev?.clerkUserId || userId || ""}
      />

      {/* REVIEW MODAL */}
      <Modal visible={showReviewModal} transparent animationType="slide">
        <View style={S.modalOverlay}>
          <View style={S.modalContent}>
            <View style={S.modalHeader}>
              <Text style={S.modalTitle}>{isRecurringEvent ? "Write a Review" : "Rate the host"}</Text>
              <TouchableOpacity onPress={() => setShowReviewModal(false)}>
                <Ionicons name="close" size={24} color={C.ink} />
              </TouchableOpacity>
            </View>

            <Text style={S.modalLabel}>How was your experience?</Text>
            <View style={S.starPicker}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setNewRating(s)}>
                  <Ionicons name={s <= newRating ? "star" : "star-outline"} size={36} color={C.gold} />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={S.modalLabel}>Share your thoughts</Text>
            <TextInput
              style={S.modalInput}
              placeholder="Tell us what you liked..."
              multiline
              numberOfLines={4}
              value={newComment}
              onChangeText={setNewComment}
            />

            <TouchableOpacity 
              style={[S.submitReviewBtn, (!newComment.trim() || submitting) && { opacity: 0.5 }]} 
              onPress={submitReview}
              disabled={!newComment.trim() || submitting}
            >
              {submitting ? <ActivityIndicator color={palette.white} /> : <Text style={S.submitReviewText}>Submit Review</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ATTENDEES MODAL */}
      <AttendanceSheet 
        visible={showAttendeesModal}
        onClose={() => setShowAttendeesModal(false)}
        attendees={attendees}
        hostView={isHost}
      />
    </View>

  );
}

const S = StyleSheet.create({
  body: {
    backgroundColor: palette.white, marginTop: -28, paddingHorizontal: PAD, paddingTop: 22,
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
  },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  categoryTag: { backgroundColor: palette.violet600, paddingHorizontal: 12, height: 28, borderRadius: 999, justifyContent: "center" },
  categoryText: { color: palette.white, fontSize: 12, fontFamily: "Figtree_700Bold", letterSpacing: 0.6 },
  policyTag: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 28, borderRadius: 999, backgroundColor: palette.slate100 },
  policyTagText: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.slate700 },
  liveTag: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 28, borderRadius: 999, backgroundColor: palette.red100 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  liveText: { fontSize: 12, fontFamily: "Figtree_700Bold", color: C.red },
  mainTitle: { fontSize: 28, lineHeight: 34, fontFamily: "Figtree_700Bold", color: C.ink, marginTop: 12 },

  hostRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 },
  hostTap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  hostImg: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.slate100 },
  hostSub: { fontSize: 12, fontFamily: "Figtree_500Medium", color: C.muted },
  hostName: { flexShrink: 1, fontSize: 16, fontFamily: "Figtree_700Bold", color: C.ink },
  messageBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 14, backgroundColor: palette.violet50 },
  messageBtnText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.accent },

  infoCard: { marginTop: 20, borderRadius: 20, borderWidth: 1, borderColor: palette.slate200, paddingHorizontal: 14 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  infoLine: { height: 1, backgroundColor: palette.slate100 },
  infoIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  infoTitle: { fontSize: 15, fontFamily: "Figtree_700Bold", color: C.ink },
  infoSub: { fontSize: 13, fontFamily: "Figtree_500Medium", color: C.muted, marginTop: 2 },
  directionsBtn: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" },


  sectionTitle: { fontSize: 18, fontFamily: "Figtree_700Bold", color: C.ink, marginTop: 28, marginBottom: 10 },
  aboutText: { fontSize: 15, color: C.ink2, lineHeight: 23, fontFamily: "Figtree_400Regular" },
  squareMap: { height: 180, borderRadius: 20, overflow: "hidden", backgroundColor: palette.slate100 },
  reviewCard: { backgroundColor: C.white, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: C.border, marginTop: 12 },
  screen: { flex: 1, backgroundColor: palette.white },
  stickyHeader: {
    position: "absolute", top: 0, left: 0, right: 0,
    backgroundColor: palette.white, zIndex: 100,
    borderBottomWidth: 1, borderBottomColor: palette.slate100,
    shadowColor: palette.black, shadowOpacity: 0.05, shadowRadius: 10, elevation: 5,
  },
  stickyInner: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 15 },
  stickyTitle: { fontSize: 16, fontFamily: "Figtree_600SemiBold", color: C.ink, flex: 1, textAlign: "center" },
  navIconBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "center" },

  bannerContainer: { width: SW, height: IMG_H },
  banner: { width: "100%", height: "100%" },
  bannerOverlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.12)" },
  
  circleBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.9)",
    justifyContent: "center", alignItems: "center",
    shadowColor: palette.black, shadowOpacity: 0.1, shadowRadius: 5, elevation: 3,
    zIndex: 10
  },

  floatingCard: {
    backgroundColor: palette.white, marginTop: -40, marginHorizontal: PAD, borderRadius: 24, padding: 20,
    shadowColor: palette.black, shadowOpacity: 0.08, shadowRadius: 20, elevation: 10,
  },
  ratingBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  ratingText: { fontFamily: "Figtree_600SemiBold", color: C.ink },
  statText: { fontSize: 13, fontFamily: "Figtree_500Medium", color: C.ink2, marginLeft: 6 },
  capacityContainer: {
     marginTop: 15,
     paddingTop: 15,
     borderTopWidth: 1,
     borderTopColor: palette.slate100,
     width: "100%",
   },
   capacityLabel: {
     fontSize: 12,
     fontFamily: "Figtree_600SemiBold",
     color: C.muted,
   },
   capacityValue: {
     fontSize: 13,
     fontFamily: "Figtree_700Bold",
     color: C.ink,
   },
   capacityWarning: {
     fontSize: 11,
     fontFamily: "Figtree_600SemiBold",
     color: C.red,
     marginTop: 6,
   },

  section: { paddingHorizontal: PAD, marginTop: 30 },
  row: { flexDirection: "row", alignItems: "center" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },

  highlightItem: { flexDirection: "row", alignItems: "center", gap: 15, marginBottom: 15 },
  iconBox: { width: 44, height: 44, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  highlightLabel: { fontSize: 14, fontFamily: "Figtree_500Medium", color: C.ink },
  highlightVal: { fontSize: 12, color: C.muted, fontFamily: "Figtree_500Medium" },

  seeAll: { color: C.accent, fontSize: 13, fontFamily: "Figtree_500Medium" },
  attendeeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarStack: { flexDirection: "row", alignItems: "center" },
  avatarWrap: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: palette.white, overflow: "hidden" },
  avatar: { width: "100%", height: "100%" },
  extraAvatar: { backgroundColor: C.accent, justifyContent: "center", alignItems: "center" },
  extraText: { color: palette.white, fontSize: 10, fontFamily: "Figtree_600SemiBold" },
  goingCountText: { fontSize: 12, color: C.muted, fontFamily: "Figtree_500Medium" },

  hostCard: {
    flexDirection: "row", alignItems: "center", gap: 15,
    backgroundColor: palette.slate50, marginHorizontal: PAD, marginTop: 25,
    padding: 15, borderRadius: 20, borderWidth: 1, borderColor: palette.slate100,
  },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 15 },
  gridItem: { width: (SW - PAD * 2 - 15) / 2, backgroundColor: palette.slate50, padding: 15, borderRadius: 20, alignItems: "center" },
  gridIconBox: { width: 48, height: 48, borderRadius: 15, backgroundColor: palette.white, justifyContent: "center", alignItems: "center", marginBottom: 10 },
  gridLabel: { fontSize: 14, fontFamily: "Figtree_500Medium", color: C.ink },
  gridSub: { fontSize: 10, color: C.muted, fontFamily: "Figtree_500Medium", marginTop: 2 },

  readMore: { color: C.accent, fontFamily: "Figtree_600SemiBold", fontSize: 12, marginTop: 5 },

  directions: { color: C.accent, fontSize: 11, fontFamily: "Figtree_600SemiBold" },
  locText: { fontSize: 13, color: C.muted, fontFamily: "Figtree_500Medium", marginLeft: 6, marginBottom: 12 },

  // Joined OTP Card
  otpCard: {
    backgroundColor: C.accent + "08",
    padding: 20,
    borderRadius: 24,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.accent + "44",
    alignItems: "center",
  },
  otpLabel: { fontSize: 14, fontFamily: "Figtree_600SemiBold", color: C.accent, marginLeft: 8 },
  otpValue: { fontSize: 40, fontFamily: "Figtree_700Bold", color: C.ink, letterSpacing: 10, marginVertical: 8 },
  otpSub: { fontSize: 11, color: C.muted, fontFamily: "Figtree_500Medium" },

  // Reviews
  reviewAvatar: { width: 36, height: 36, borderRadius: 18 },
  reviewName: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.ink },
  reviewTime: { fontSize: 10, color: C.muted, fontFamily: "Figtree_400Regular" },
  reviewComment: { fontSize: 12, color: C.ink2, fontStyle: "italic", marginTop: 10, lineHeight: 18, fontFamily: "Figtree_400Regular" },
  
  reviewStats: { fontSize: 12, color: C.muted, fontFamily: "Figtree_500Medium", marginTop: -10, marginBottom: 15 },
  writeBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.accent + "11", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  writeBtnText: { color: C.accent, fontSize: 12, fontFamily: "Figtree_600SemiBold" },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: palette.white, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, paddingBottom: 40 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 25 },
  modalTitle: { fontSize: 20, fontFamily: "Figtree_600SemiBold", color: C.ink },
  modalLabel: { fontSize: 14, fontFamily: "Figtree_500Medium", color: C.ink, marginBottom: 10, marginTop: 10 },
  starPicker: { flexDirection: "row", gap: 10, marginBottom: 20 },
  modalInput: { backgroundColor: palette.slate50, borderRadius: 16, padding: 15, fontSize: 14, color: C.ink, minHeight: 120, textAlignVertical: "top", borderWidth: 1, borderColor: C.border, fontFamily: "Figtree_400Regular" },
  submitReviewBtn: { backgroundColor: C.accent, borderRadius: 16, padding: 18, alignItems: "center", marginTop: 25, shadowColor: C.accent, shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 },
  submitReviewText: { color: palette.white, fontSize: 16, fontFamily: "Figtree_600SemiBold" },

  // Attendees Modal
  attendeeItem: { flexDirection: "row", alignItems: "center", gap: 15, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  attendeeAvatar: { width: 44, height: 44, borderRadius: 22 },
  attendeeName: { fontSize: 15, fontFamily: "Figtree_600SemiBold", color: C.ink },
  attendeeSub: { fontSize: 11, color: C.muted, fontFamily: "Figtree_400Regular", marginTop: 2 },

  footer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: palette.white, borderTopWidth: 1, borderTopColor: palette.slate100,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: PAD, paddingTop: 15,
  },
  footerLabel: { fontSize: 11, fontFamily: "Figtree_500Medium", color: C.muted },
  footerPrice: { fontSize: 20, fontFamily: "Figtree_600SemiBold", color: C.ink },
  perPerson: { fontSize: 12, color: C.muted, fontFamily: "Figtree_400Regular" },
  reserveBtn: { 
    backgroundColor: C.accent, 
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 25, paddingVertical: 15, borderRadius: 18,
    shadowColor: C.accent, shadowOpacity: 0.25, shadowRadius: 10, elevation: 6,
    flex: 1, marginLeft: 20, justifyContent: "center"
  },
  reserveText: { color: palette.white, fontSize: 16, fontFamily: "Figtree_600SemiBold" },

  hostActionsRow: { flexDirection: "row", gap: 12, flex: 1 },
  editBtn: { 
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: palette.slate100, paddingVertical: 15, borderRadius: 18,
    borderWidth: 1, borderColor: palette.slate200
  },
  editBtnText: { color: C.ink, fontSize: 15, fontFamily: "Figtree_600SemiBold" },
  verifyBtn: { 
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: C.accent, paddingVertical: 15, borderRadius: 18,
    shadowColor: C.accent, shadowOpacity: 0.25, shadowRadius: 10, elevation: 6,
  },
  verifyBtnText: { color: palette.white, fontSize: 15, fontFamily: "Figtree_600SemiBold" },
  broadcastBtn: {
    backgroundColor: C.gold,
    width: 50, height: 50, borderRadius: 18,
    alignItems: "center", justifyContent: "center",
    shadowColor: C.gold, shadowOpacity: 0.25, shadowRadius: 10, elevation: 6,
  },

  otpInput: { 
    backgroundColor: palette.slate50, borderRadius: 16, padding: 20, 
    fontSize: 32, fontFamily: "Figtree_700Bold", textAlign: "center", 
    letterSpacing: 15, color: C.ink, marginVertical: 20,
    borderWidth: 1, borderColor: C.border
  },
});