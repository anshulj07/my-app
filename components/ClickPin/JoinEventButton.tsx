// components/ClickPin/JoinEventButton.tsx
// ✅ Updated: New booking UI — Spots selector → Payment → Confirmation

import { palette } from "../../constants/theme";
import { currencyOf, symbolOf } from "../../lib/currency";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert, Pressable, StyleSheet, Text, View, ActivityIndicator,
  Modal, TextInput, ScrollView, Keyboard, TouchableOpacity,
  KeyboardAvoidingView, type TextInputProps,
} from "react-native";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Location from "expo-location";
import { apiFetch } from "../../lib/apiFetch";
import RazorpaySheet, {
  type RazorpayOrderData,
  type RazorpaySuccessPayload,
} from "../Payment/RazorpaySheet";
// import PaymentSuccessModal from "../Payment/PaymentSuccessModal";
import PaymentFailureModal from "../Payment/PaymentFailureModal";

/* ─── tokens ─── */
const C = {
  bg:          palette.white,
  surface:     palette.slate50,
  border:      palette.slate100,
  ink:         palette.slate900,
  ink2:        palette.slate700,
  muted:       palette.slate500,
  hint:        palette.slate400,
  purple:      palette.violet600, 
  purpleSoft:  "rgba(124,58,237,0.08)",
  purpleBorder: "rgba(124,58,237,0.15)",
  purpleDark:  palette.violet600,
  green:       palette.green700,
  amber:       palette.amber500,
  amberSoft:   "rgba(245,158,11,0.10)",
  red:         palette.red600,
  font:        "Figtree_500Medium",
  fontBold:    "Figtree_600SemiBold",
  fontExtraBold: "Figtree_700Bold",
  fontBlack:   "Figtree_700Bold",
};

type EventKind = "free" | "paid" | "event_free" | "event_paid" | "service";
type Screen = "calendar" | "booking" | "payment" | "confirmed";

type Props = {
  countryCode?: string; // where the event is: sets the currency
  eventId:     string;
  kind:        EventKind;
  priceCents?: number | null;
  eventTitle?: string;
  label?:      string;
  eventLocation?: string; 
  onJoined?:   (payload: any) => void;
  disabled?:   boolean;
  joinPolicy?: "open" | "approval";
  creatorClerkId?: string;
  startDate?: string;
  endDate?: string;
  durationHrs?: number;
  customTrigger?: (onPress: () => void) => React.ReactNode;
  autoOpen?: boolean;
  eventLat?: number;
  eventLng?: number;
  isRecurring?: boolean;
  recurringSchedule?: { day: number; startTime: string; endTime: string }[];
  bookingWindowDays?: number;
};

export default function JoinEventButton({
  eventId,
  kind,
  priceCents = null,
  eventTitle = "Event",
  label = "Join event",
  eventLocation = "-", 
  onJoined,
  disabled,
  joinPolicy = "open",
  creatorClerkId,
  startDate,
  endDate,
  durationHrs = 1,
  customTrigger,
  autoOpen = false,
  eventLat,
  eventLng,
  countryCode,
  isRecurring,
  recurringSchedule,
  bookingWindowDays,
}: Props) {
  const router    = useRouter();
  const { userId } = useAuth();
  const { user }  = useUser();

  const API_BASE      = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const headers = useMemo(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (EVENT_API_KEY) h["x-api-key"] = EVENT_API_KEY;
    return h;
  }, [EVENT_API_KEY]);

  const isPaid = kind === "paid" || kind === "event_paid" || kind === "service";
  const pricePerSpot = priceCents ? priceCents / 100 : 0;
  const cur = symbolOf(countryCode);
  const platformFeeFixed = currencyOf(countryCode) === "INR" ? 10 : 0; // flat fee, set for rupees only

  /* ── state ── */
  const [loading, setLoading]               = useState(false);
  const [joined,  setJoined]                = useState(false);
  const [pendingRequest, setPendingRequest] = useState(false);
  const [showModal, setShowModal]           = useState(false);
  const [screen, setScreen]                 = useState<Screen>("booking");

  // Spots / Duration
  const [spots, setSpots] = useState(1);
  const [duration, setDuration] = useState(durationHrs);

  useEffect(() => {
    if (durationHrs !== duration) setDuration(durationHrs);
  }, [durationHrs]);

  // Confirmation data
  const [confirmOtp,       setConfirmOtp]       = useState<string | null>(null);
  const [confirmPaymentId, setConfirmPaymentId] = useState<string | null>(null);

  // Form fields
  const [name,    setName]    = useState("");
  const [phone,   setPhone]   = useState("");
  const [message, setMessage] = useState("");

  // Razorpay (kept for actual payment processing)
  const [razorpayVisible,   setRazorpayVisible]   = useState(false);
  const [razorpayOrderData, setRazorpayOrderData] = useState<RazorpayOrderData | null>(null);
  const [failureModalVisible, setFailureModalVisible] = useState(false);
  const [failureErrorMsg,     setFailureErrorMsg]     = useState<string | null>(null);
  const [failureDetails,      setFailureDetails]      = useState<string | null>(null);

  // Booking result tracking
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);

  // Slots
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [bookedSlots,   setBookedSlots]   = useState<any[]>([]);

  // Date selection
  const [selectedDate, setSelectedDate] = useState<string>(startDate || new Date().toISOString().split("T")[0]);

  // Generate next 14 days
  const availableDates = useMemo(() => {
    const dates = [];
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      dates.push(d.toISOString().split("T")[0]);
    }
    return dates;
  }, []);

  // Totals
  const subtotal   = pricePerSpot * (kind === "service" ? duration : spots);
  const totalPaise = (subtotal + platformFeeFixed) * 100;

  const quantity = kind === "service" ? duration : spots;
  const [nameError, setNameError] = useState(false);
  const whenText = (() => {
    const day = selectedDate || startDate;
    const d = day ? new Date(day) : null;
    if (!d || Number.isNaN(d.getTime())) return "";
    const text = d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    return selectedSlot ? `${text} · ${selectedSlot}` : text;
  })();

  // Helpers
  const t12 = (t24: string) => {
    if (!t24) return "";
    try {
      const [h, m] = t24.split(":").map(Number);
      if (isNaN(h) || isNaN(m)) return t24;
      const suffix = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 || 12;
      return `${h12}:${m.toString().padStart(2, '0')} ${suffix}`;
    } catch { return t24; }
  };

  const startMs = useMemo(() => {
    const date = (startDate ?? "").trim();
    const time = (selectedSlot ?? "").trim();
    if (date && time) { const t = new Date(`${date} ${time}`).getTime(); if (Number.isFinite(t)) return t; }
    if (date) { const t = new Date(date).getTime(); if (Number.isFinite(t)) return t; }
    return Number.POSITIVE_INFINITY;
  }, [startDate, selectedSlot]);

  const showOtp = useMemo(() => {
    const now = Date.now();
    return now >= (startMs - 3600000);
  }, [startMs]);

  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  /* ── auto-fill name ── */
  useEffect(() => {
    if (showModal && user) {
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
      if (fullName) setName(fullName);
    }
  }, [showModal, user]);

  /* ── open sheet ── */
  const onPress = async () => {
    // With a customTrigger the parent owns join/cancel state, so ours can be stale after a cancel.
    if (disabled || loading || (!customTrigger && (joined || pendingRequest))) return;
    if (!userId) {
      Alert.alert("Sign in required", "Please sign in to continue.");
      router.push("/sign-in" as any);
      return;
    }
    setScreen(isRecurring ? "calendar" : "booking");
    setSpots(1);
    setDuration(durationHrs);
    setSelectedSlot(null);
    setSelectedDate(isRecurring ? "" : (startDate || new Date().toISOString().split("T")[0]));
    setShowModal(true);

    // Fetch booked slots if service
    if (kind === "service" && API_BASE && eventId) {
      fetchBookedSlots(selectedDate);
    }
  };

  const fetchBookedSlots = async (date: string) => {
    if (!API_BASE || !eventId) return;
    try {
      const r = await apiFetch(`${API_BASE}/api/bookings/service-bookings?eventId=${eventId}&date=${date}`, {
        headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined,
      });
      const j = await r.json().catch(() => null);
      if (r.ok) setBookedSlots(Array.isArray(j?.bookings) ? j.bookings : []);
    } catch {}
  };

  /* ── auto-open ── */
  useEffect(() => {
    if (autoOpen && !showModal && !joined && !pendingRequest && !loading) {
      onPress();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, joined, pendingRequest, loading]);

  /* ── check already joined ── */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!API_BASE || !userId || !eventId) return;
        const url = `${API_BASE}/api/events/is-joined?eventId=${encodeURIComponent(eventId)}&clerkUserId=${encodeURIComponent(userId)}`;
        const res = await apiFetch(url, {
          headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined,
        });
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok) {
          setJoined(!!json?.joined);
          setPendingRequest(!!json?.pending);
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [API_BASE, EVENT_API_KEY, userId, eventId]);

  useEffect(() => {
    if (showModal && kind === "service" && selectedDate) {
      fetchBookedSlots(selectedDate);
    }
  }, [selectedDate]);


  /* ── Confirm Booking → go to payment or free join ── */
  const handleConfirmBooking = async () => {
    if (isPaid) {
      setScreen("payment");
    } else {
      await doFreeJoin();
    }
  };

  /* ── Free join ── */
  const doFreeJoin = async () => {
    if (!name.trim()) { Alert.alert("Name required", "Please enter your name to join."); return; }
    Keyboard.dismiss();

    // ── Distance Check for Free Events ──
    const isFree = kind === "free" || kind === "event_free";
    if (isFree && eventLat != null && eventLng != null) {
      setLoading(true);
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Location Required", "Please allow location access to join free events.");
          setLoading(false);
          return;
        }
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const dist = getDistance(loc.coords.latitude, loc.coords.longitude, eventLat, eventLng);
        
        if (dist > 50) {
          Alert.alert(
            "You are too far! 📍",
            `This event is ${dist.toFixed(0)}km away. Free events are restricted to users within 50km to ensure local community engagement.`,
            [{ text: "Understood" }]
          );
          setLoading(false);
          return;
        }
      } catch (err) {
        console.log("[JoinEventButton] distance check error:", err);
      }
    }

    setLoading(true);
    try {
      const email    = user?.primaryEmailAddress?.emailAddress || "";
      const imageUrl = user?.imageUrl || "";

      if (joinPolicy === "approval") {
        const res = await apiFetch(`${API_BASE}/api/events/join-request`, {
          method: "POST", headers,
          body: JSON.stringify({ eventId, clerkUserId: userId, name: name.trim(), email, phone: phone.trim(), message: message.trim(), imageUrl }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) { Alert.alert("Couldn't send request", json?.error || "Please try again"); return; }
        setPendingRequest(true);
        setShowModal(false);
        Alert.alert("Request Sent! 📬", "The host will review your request.", [{ text: "Got it!" }]);
        return;
      }

      const res = await apiFetch(`${API_BASE}/api/events/join`, {
        method: "POST", headers,
        body: JSON.stringify({ eventId, clerkUserId: userId, name: name.trim(), email, phone: phone.trim(), message: message.trim(), imageUrl }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        Alert.alert("Couldn't join", json?.message || json?.error || "Please try again");
        return;
      }
      setJoined(true);
      setConfirmOtp(json?.checkInOtp || null);
      setScreen("confirmed");
      onJoined?.(json);
    } catch {
      Alert.alert("Network error", "Please check your connection and try again.");
    } finally { setLoading(false); }
  };

  /* ── Paid: Pay button ── */
  const handlePay = async () => {
    if (!API_BASE || !userId || !creatorClerkId) return;
    if (!priceCents || priceCents <= 0) {
      Alert.alert("Price Error", "Event price not set.");
      return;
    }
    setLoading(true);
    try {
      // Step 1: Create booking record + Razorpay order
      const res = await apiFetch(`${API_BASE}/api/bookings/create`, {
        method: "POST", headers,
        body: JSON.stringify({ 
          bookerId:    userId,
          hostId:      creatorClerkId,
          eventId:     eventId,
          type:        kind.includes("service") ? "service" : "event",
          startDate:   selectedDate,
          endDate:     selectedDate,
          pricePerDay: totalPaise, // backend expects the final amount for the order
          bookerName:  name.trim(),
          bookerEmail: user?.primaryEmailAddress?.emailAddress || "",
          bookerPhone: phone.trim(),
          bookerImageUrl: user?.imageUrl || "",
          notes:       message.trim(),
          startTime:   selectedSlot || null,
          duration:    kind === "service" ? duration : null,
        }),
      });

      const json = await res.json().catch(() => null);
      
      // ✅ Check for specific errors with better messages
      if (!res.ok) {
        const errMsg = json?.error || "Could not initiate booking.";
        if (res.status === 500 && (errMsg.includes("not configured") || errMsg.includes("Payment gateway"))) {
          Alert.alert(
            "Payment Not Available", 
            "Payment gateway is not configured on the server. Please contact support.",
            [{ text: "OK" }]
          );
        } else if (res.status === 409) {
          Alert.alert("Already Booked", errMsg);
        } else {
          Alert.alert("Booking Error", errMsg);
        }
        return;
      }

      if (!json?.payment?.orderId) {
        Alert.alert("Payment Error", json?.error || "Payment order could not be created. Please try again.");
        return;
      }

      setActiveBookingId(json.bookingId);
      setRazorpayOrderData({
        orderId:     json.payment.orderId,
        amount:      json.payment.amount,
        currency:    json.payment.currency,
        keyId:       json.payment.keyId,
        eventTitle,
        description: `Join ${eventTitle}`,
      });
      setRazorpayVisible(true);
    } catch (e: any) {
      Alert.alert("Network Error", "Please check your connection and try again.");
    } finally { setLoading(false); }
  };

  /* ── Razorpay success ── */
  const handlePaymentSuccess = async (payload: RazorpaySuccessPayload) => {
    setRazorpayVisible(false);
    setLoading(true);
    try {
      // Step 2: Verify payment on backend
      const verifyRes = await apiFetch(`${API_BASE}/api/bookings/verify-payment`, {
        method: "POST", headers,
        body: JSON.stringify({ 
          ...payload, 
          bookingId: activeBookingId 
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || !verifyJson?.ok) {
        Alert.alert("Verification Failed", verifyJson?.error || "Payment could not be verified.");
        return;
      }

      setJoined(true);
      setConfirmOtp(verifyJson?.checkInOtp || null);
      setConfirmPaymentId(payload.razorpay_payment_id);
      setScreen("confirmed");
      onJoined?.(verifyJson);

      // ✅ Auto-close modal after 3 seconds so user returns to the event/map
      setTimeout(() => {
        setShowModal(false);
      }, 3000);
    } catch {
      Alert.alert("Error", "Something went wrong during verification. Contact support.");
    } finally { setLoading(false); }
  };

  /* ── Leave / Cancel Request ── */
  const handleLeave = async () => {
    if (!API_BASE || !userId || !eventId) return;
    const actionTxt = pendingRequest ? "cancel your request" : "leave this event";
    
    Alert.alert(
      "Are you sure?",
      `Do you really want to ${actionTxt}?`,
      [
        { text: "No", style: "cancel" },
        { 
          text: "Yes, Cancel", 
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              const res = await apiFetch(`${API_BASE}/api/events/leave`, {
                method: "POST", headers,
                body: JSON.stringify({ eventId, clerkUserId: userId }),
              });
              const json = await res.json().catch(() => null);
              if (!res.ok) {
                Alert.alert("Error", json?.error || "Failed to process request");
                return;
              }
              setJoined(false);
              setPendingRequest(false);
              Alert.alert("Success", pendingRequest ? "Request cancelled." : "You have left the event.");
            } catch {
              Alert.alert("Network Error", "Please check your connection.");
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  /* ── button state ── */
  const buttonLabel =
    pendingRequest     ? "Waiting for Approval" :
    joined             ? "You're In ✓" :
    kind === "service" ? "Book Now" :
    isPaid && priceCents ? `Pay ${cur}${pricePerSpot.toFixed(0)} & Join` :
    joinPolicy === "approval" ? "Request to Join" :
    label;

  const isDisabledBtn = disabled || loading || joined || pendingRequest;

  /* ═══════════════════════════════════
     RENDER
  ═══════════════════════════════════ */
  return (
    <>
      {/* ── MAIN CTA BUTTON ── */}
      {customTrigger ? (
        customTrigger(() => { onPress(); })
      ) : (
        <Pressable
          onPress={onPress}
          disabled={isDisabledBtn}
          style={({ pressed }) => [
            B.cta,
            joined        && B.ctaJoined,
            pendingRequest && B.ctaPending,
            isDisabledBtn  && B.ctaDisabled,
            pressed && !isDisabledBtn && B.ctaPressed,
          ]}
        >
          {loading
            ? <ActivityIndicator color={palette.white} />
            : <>
                <Ionicons
                  name={
                    pendingRequest ? "time-outline" :
                    joined         ? "checkmark-circle" :
                    isPaid         ? "card-outline" :
                    "people-outline"
                  }
                  size={18} color={palette.white}
                />
                <Text style={B.ctaText}>{buttonLabel}</Text>
              </>
          }
        </Pressable>
      )}

      {/* ── CANCEL / LEAVE BUTTON (Only if no customTrigger) ── */}
      {!customTrigger && (joined || pendingRequest) && (
        <TouchableOpacity 
          onPress={handleLeave}
          disabled={loading}
          style={[B.cancelCta, loading && { opacity: 0.5 }]}
          activeOpacity={0.7}
        >
          {loading ? (
            <ActivityIndicator color={palette.red600} size="small" />
          ) : (
            <Text style={B.cancelCtaText}>
              {pendingRequest ? "Cancel My Join Request" : "Leave this Event"}
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* ═══════════════════════════════════
          BOOKING MODAL
      ═══════════════════════════════════ */}
      <Modal
        visible={showModal} transparent animationType="slide" statusBarTranslucent
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardAvoidingView style={M.backdrop} behavior="padding">
          <View style={M.sheet}>

            {/* ── Header ── */}
            <View style={M.grabber} />
            <View style={M.header}>
              {screen === "payment" || (screen === "booking" && isRecurring) ? (
                <Pressable hitSlop={8} style={M.headerBtn} accessibilityLabel="Back"
                  onPress={() => setScreen(screen === "payment" ? "booking" : "calendar")}>
                  <Ionicons name="arrow-back" size={20} color={C.ink} />
                </Pressable>
              ) : <View style={M.headerSpacer} />}
              <Text style={M.headerTitle}>
                {screen === "calendar" ? "Choose a date" :
                 screen === "booking" ? (joinPolicy === "approval" && !isPaid ? "Request to join" : "Book your spot") :
                 screen === "payment" ? "Review & pay" : "You're in"}
              </Text>
              <Pressable hitSlop={8} onPress={() => setShowModal(false)} style={M.headerBtn} accessibilityLabel="Close">
                <Ionicons name="close" size={20} color={C.ink} />
              </Pressable>
            </View>

            {isPaid && screen !== "calendar" && (
              <View style={M.steps}>
                {["Details", "Payment", "Ticket"].map((label, i) => {
                  const done = i <= (screen === "booking" ? 0 : screen === "payment" ? 1 : 2);
                  return (
                    <View key={label} style={{ flex: 1 }}>
                      <View style={[M.stepBar, done && { backgroundColor: C.purple }]} />
                      <Text style={[M.stepText, done && { color: C.purple }]}>{label}</Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* ═══ SCREEN: CALENDAR (Recurring Activities) ═══ */}
            {screen === "calendar" && isRecurring && (
              <>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={M.body}>
                  <Text style={M.hint}>
                    This activity runs on specific days.
                    {Number(bookingWindowDays) > 0 && ` You can book up to ${bookingWindowDays} day${Number(bookingWindowDays) === 1 ? "" : "s"} ahead.`}
                  </Text>
                  <View style={M.dateGrid}>
                    {availableDates.map(dateStr => {
                      const d = new Date(dateStr);
                      // Allowed by the recurring schedule and inside the advance booking window
                      const isAllowedDay = !recurringSchedule || recurringSchedule.length === 0 || recurringSchedule.some(s => s.day === d.getDay());
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      const daysDiff = Math.round((d.getTime() - today.getTime()) / 86400000);
                      const isWithinWindow = Number(bookingWindowDays) > 0 ? daysDiff <= Number(bookingWindowDays) : true;
                      const active = selectedDate === dateStr;
                      if (!(isAllowedDay && isWithinWindow) && !active) return null;
                      return <DateTile key={dateStr} date={d} active={active} onPress={() => setSelectedDate(dateStr)} />;
                    })}
                  </View>
                </ScrollView>
                <View style={M.footer}>
                  <TouchableOpacity style={[M.cta, !selectedDate && M.ctaOff]} disabled={!selectedDate} onPress={() => setScreen("booking")}>
                    <Text style={M.ctaText}>Continue</Text>
                    <Ionicons name="arrow-forward" size={18} color={palette.white} />
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ═══ SCREEN: BOOKING ═══ */}
            {screen === "booking" && (
              <>
                <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={M.body}>
                  <EventSummary title={eventTitle} when={whenText} where={eventLocation} />

                  {kind === "service" && (
                    <>
                      <Text style={M.sectionTitle}>Date</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                        {availableDates.map(dateStr => (
                          <DateTile key={dateStr} date={new Date(dateStr)} active={selectedDate === dateStr}
                            onPress={() => { setSelectedDate(dateStr); setSelectedSlot(null); }} />
                        ))}
                      </ScrollView>

                      <Text style={M.sectionTitle}>Start time</Text>
                      <View style={M.dateGrid}>
                        {SERVICE_SLOTS.map(s => {
                          const [sh, sm] = s.split(":").map(Number);
                          const slotStart = sh + sm / 60;
                          // Disabled when the start time falls inside an existing booking
                          const isBooked = bookedSlots.some(b => {
                            const [bh, bm] = (b.startTime || "00:00").split(":").map(Number);
                            const bStart = bh + bm / 60;
                            return slotStart >= bStart && slotStart < bStart + (b.duration || 1);
                          });
                          const active = selectedSlot === s;
                          return (
                            <TouchableOpacity key={s} disabled={isBooked} onPress={() => setSelectedSlot(s)}
                              style={[M.slot, active && M.selected, isBooked && { opacity: 0.4 }]}>
                              <Text style={[M.slotText, active && { color: palette.white }]}>{isBooked ? "Booked" : t12(s)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </>
                  )}

                  {isPaid && (
                    <>
                      <Text style={M.sectionTitle}>{kind === "service" ? "Duration" : "Tickets"}</Text>
                      <View style={M.card}>
                        <View style={M.row}>
                          <View style={{ flex: 1 }}>
                            <Text style={M.strong}>{kind === "service" ? "Hours" : "General entry"}</Text>
                            <Text style={M.sub}>{cur}{pricePerSpot.toFixed(0)} {kind === "service" ? "per hour" : "per person"}</Text>
                          </View>
                          <TouchableOpacity
                            style={[M.counterBtn, quantity <= 1 && { opacity: 0.35 }]} disabled={quantity <= 1}
                            onPress={() => kind === "service" ? setDuration(d => Math.max(1, d - 1)) : setSpots(s => Math.max(1, s - 1))}
                            accessibilityLabel="Decrease"
                          >
                            <Ionicons name="remove" size={20} color={C.purple} />
                          </TouchableOpacity>
                          <Text style={M.counterValue}>{quantity}</Text>
                          <TouchableOpacity
                            style={M.counterBtn} accessibilityLabel="Increase"
                            onPress={() => kind === "service" ? setDuration(d => d + 1) : setSpots(s => s + 1)}
                          >
                            <Ionicons name="add" size={20} color={C.purple} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </>
                  )}

                  <Text style={M.sectionTitle}>Your details</Text>
                  <Field icon="person-outline" label="Full name" value={name} onChangeText={setName}
                    autoCapitalize="words" error={nameError && !name.trim() ? "Enter your name to continue" : undefined} />
                  {!!user?.primaryEmailAddress?.emailAddress && (
                    <Field icon="mail-outline" label="Email" value={user.primaryEmailAddress.emailAddress} editable={false} />
                  )}
                  <Field icon="call-outline" label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                  <Field icon="chatbubble-ellipses-outline" label="Message to host (optional)" value={message}
                    onChangeText={setMessage} multiline maxLength={300} />

                  {isPaid && <PriceSummary quantity={quantity} unit={kind === "service" ? "Hour" : "Ticket"} subtotal={subtotal} fee={platformFeeFixed} cur={cur} />}

                  <View style={M.policy}>
                    <Ionicons name="shield-checkmark-outline" size={20} color={C.purple} />
                    <Text style={[M.sub, { flex: 1, marginTop: 0 }]}>
                      Free cancellation up to 24 hours before the event. No refund after that.
                    </Text>
                  </View>
                </ScrollView>

                <View style={[M.footer, M.footerRow]}>
                  <View>
                    <Text style={M.sub}>Total</Text>
                    <Text style={M.total}>{isPaid ? `${cur}${(subtotal + platformFeeFixed).toFixed(0)}` : "Free"}</Text>
                  </View>
                  <TouchableOpacity
                    style={[M.cta, { flex: 1 }, (loading || (kind === "service" && !selectedSlot)) && M.ctaOff]}
                    disabled={loading || (kind === "service" && !selectedSlot)}
                    onPress={() => { if (!name.trim()) { setNameError(true); return; } handleConfirmBooking(); }}
                  >
                    {loading ? <ActivityIndicator color={palette.white} /> : (
                      <>
                        <Text style={M.ctaText}>
                          {isPaid ? "Continue" : joinPolicy === "approval" ? "Send request" : "Confirm booking"}
                        </Text>
                        <Ionicons name="arrow-forward" size={18} color={palette.white} />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ═══ SCREEN: PAYMENT ═══ */}
            {screen === "payment" && (
              <>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={M.body}>
                  <EventSummary title={eventTitle} when={whenText} where={eventLocation} />
                  <Text style={M.sectionTitle}>Booked by</Text>
                  <View style={M.card}>
                    <Text style={M.strong}>{name}</Text>
                    <Text style={M.sub}>{[user?.primaryEmailAddress?.emailAddress, phone.trim()].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <PriceSummary quantity={quantity} unit={kind === "service" ? "Hour" : "Ticket"} subtotal={subtotal} fee={platformFeeFixed} cur={cur} />
                  <View style={M.policy}>
                    <Ionicons name="lock-closed-outline" size={20} color={C.purple} />
                    <Text style={[M.sub, { flex: 1, marginTop: 0 }]}>
                      Secure payment by Razorpay. Choose UPI, card, netbanking or wallet on the next screen.
                    </Text>
                  </View>
                </ScrollView>
                <View style={M.footer}>
                  <TouchableOpacity style={[M.cta, loading && M.ctaOff]} disabled={loading} onPress={handlePay}>
                    {loading ? <ActivityIndicator color={palette.white} /> : (
                      <>
                        <Ionicons name="lock-closed" size={16} color={palette.white} />
                        <Text style={M.ctaText}>Pay {cur}{(subtotal + platformFeeFixed).toFixed(0)}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ═══ SCREEN: CONFIRMED ═══ */}
            {screen === "confirmed" && (
              <>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={M.body}>
                  <View style={M.successCircle}>
                    <Ionicons name="checkmark" size={40} color={palette.white} />
                  </View>
                  <Text style={M.successTitle}>Booking confirmed</Text>
                  <Text style={M.successSub}>Your ticket is saved in My Bookings.</Text>

                  <View style={M.ticket}>
                    <Text style={M.ticketName}>{eventTitle}</Text>
                    {!!whenText && <Text style={M.sub}>{whenText}</Text>}
                    <View style={M.ticketLine} />
                    <View style={M.ticketGrid}>
                      {[
                        ["Attendee", name || "You"],
                        [kind === "service" ? "Duration" : "Tickets", kind === "service" ? `${duration} hours` : `${spots} × General`],
                        ["Venue", eventLocation || "-"],
                        ["Paid", isPaid ? `${cur}${(subtotal + platformFeeFixed).toFixed(0)}` : "Free"],
                      ].map(([label, value]) => (
                        <View key={label} style={{ width: "47%" }}>
                          <Text style={M.ticketLabel}>{label}</Text>
                          <Text style={M.strong} numberOfLines={2}>{value}</Text>
                        </View>
                      ))}
                    </View>
                    <View style={M.ticketLine} />
                    <Text style={M.ticketLabel}>Check-in OTP</Text>
                    {showOtp && confirmOtp
                      ? <Text style={M.otp}>{confirmOtp}</Text>
                      : <Text style={M.sub}>Unlocks 60 minutes before the event starts</Text>}
                  </View>
                </ScrollView>
                <View style={M.footer}>
                  <TouchableOpacity style={M.cta} onPress={() => setShowModal(false)}>
                    <Text style={M.ctaText}>Done</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Razorpay (actual payment processor) ── */}
      {razorpayOrderData && (
        <RazorpaySheet
          visible={razorpayVisible}
          orderData={razorpayOrderData}
          userInfo={{
            name:  name.trim() || [user?.firstName, user?.lastName].filter(Boolean).join(" "),
            email: user?.primaryEmailAddress?.emailAddress || "",
            phone: phone.trim(),
          }}
          onSuccess={handlePaymentSuccess}
          onDismiss={() => { setRazorpayVisible(false); setRazorpayOrderData(null); }}
          onFailed={(err, extra) => {
            setRazorpayVisible(false); setRazorpayOrderData(null);
            setFailureErrorMsg(err || "Payment could not be processed.");
            setFailureDetails(typeof extra === 'string' ? extra : JSON.stringify(extra) || null);
            console.error("Razorpay Failure:", err, extra);
            setFailureModalVisible(true);
          }}
        />
      )}

      {/* ── Failure Modal ── */}
      <PaymentFailureModal
        visible={failureModalVisible}
        errorMsg={failureErrorMsg ?? undefined}
        details={failureDetails ?? undefined}
        eventTitle={eventTitle || "Payment"}
        onClose={() => setFailureModalVisible(false)}
        onRetry={() => {
          setFailureModalVisible(false);
          // short delay before retrying
          setTimeout(() => handlePay(), 400);
        }}
      />
    </>
  );
}

/* ─────────────────────────────────────────────
   STYLES
───────────────────────────────────────────── */

// Main CTA button
const B = StyleSheet.create({
  cta: {
    height: 54, borderRadius: 16,
    backgroundColor: C.purple,
    alignItems: "center", justifyContent: "center",
    flexDirection: "row", gap: 8,
    shadowColor: C.purple, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 6,
  },
  ctaJoined:   { backgroundColor: "rgba(124,58,237,0.7)" },
  ctaPending:  { backgroundColor: C.amber },
  ctaDisabled: { opacity: 0.50 },
  ctaPressed:  { transform: [{ scale: 0.98 }], opacity: 0.94 },
  ctaText:     { color: palette.white, fontFamily: C.fontBold, fontSize: 15 },
  cancelCta: {
    marginTop: 12,
    height: 48, borderRadius: 14,
    borderWidth: 1.5, borderColor: "rgba(220,38,38,0.3)",
    backgroundColor: "rgba(220,38,38,0.05)",
    alignItems: "center", justifyContent: "center",
  },
  cancelCtaText: { color: palette.red600, fontFamily: C.fontBold, fontSize: 14 },
});

/* ─── booking sheet pieces ─── */
const SERVICE_SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"];

function EventSummary({ title, when, where }: { title: string; when: string; where?: string }) {
  return (
    <View style={M.summary}>
      <Text style={M.ticketName} numberOfLines={2}>{title}</Text>
      {!!when && (
        <View style={M.metaRow}>
          <Ionicons name="calendar-outline" size={15} color={C.purple} />
          <Text style={M.metaText}>{when}</Text>
        </View>
      )}
      {!!where && where !== "-" && (
        <View style={M.metaRow}>
          <Ionicons name="location-outline" size={15} color={C.purple} />
          <Text style={M.metaText} numberOfLines={1}>{where}</Text>
        </View>
      )}
    </View>
  );
}

function DateTile({ date, active, onPress }: { date: Date; active: boolean; onPress: () => void }) {
  const light = active && { color: palette.white };
  return (
    <TouchableOpacity style={[M.dateTile, active && M.selected]} onPress={onPress}>
      <Text style={[M.dateSmall, light]}>{date.toLocaleDateString("en-US", { weekday: "short" })}</Text>
      <Text style={[M.dateBig, light]}>{date.getDate()}</Text>
      <Text style={[M.dateSmall, light]}>{date.toLocaleDateString("en-US", { month: "short" })}</Text>
    </TouchableOpacity>
  );
}

function Field({ icon, label, error, multiline, editable = true, ...input }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; error?: string;
} & TextInputProps) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={M.fieldLabel}>{label}</Text>
      <View style={[M.field, multiline && M.fieldTall, !editable && { backgroundColor: C.surface }, !!error && { borderColor: C.red }]}>
        <Ionicons name={icon} size={18} color={C.muted} />
        <TextInput {...input} multiline={multiline} editable={editable}
          style={[M.fieldInput, multiline && { textAlignVertical: "top" }, !editable && { color: C.muted }]} />
        {!editable && <Ionicons name="lock-closed" size={14} color={C.hint} />}
      </View>
      {!!error && <Text style={M.error}>{error}</Text>}
    </View>
  );
}

function PriceSummary({ quantity, unit, subtotal, fee, cur }: { quantity: number; unit: string; subtotal: number; fee: number; cur: string }) {
  return (
    <>
      <Text style={M.sectionTitle}>Price details</Text>
      <View style={M.card}>
        <View style={M.priceRow}>
          <Text style={M.priceLabel}>{quantity} × {unit}</Text>
          <Text style={M.priceValue}>{cur}{subtotal.toFixed(0)}</Text>
        </View>
        <View style={M.priceRow}>
          <Text style={M.priceLabel}>Platform fee</Text>
          <Text style={M.priceValue}>{cur}{fee}</Text>
        </View>
        <View style={M.ticketLine} />
        <View style={M.priceRow}>
          <Text style={M.strong}>Total</Text>
          <Text style={[M.strong, { color: C.purple, fontSize: 18 }]}>{cur}{(subtotal + fee).toFixed(0)}</Text>
        </View>
      </View>
    </>
  );
}

// Modal
const M = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "flex-end" },
  sheet: { maxHeight: "92%", backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: palette.slate300 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 },
  headerBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: palette.slate100 },
  headerSpacer: { width: 40 },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 18, fontFamily: C.fontExtraBold, color: C.ink },
  steps: { flexDirection: "row", gap: 6, paddingHorizontal: 20, paddingBottom: 6 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: palette.slate200 },
  stepText: { marginTop: 4, fontSize: 11, fontFamily: C.fontBold, color: C.hint },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },
  summary: { padding: 16, borderRadius: 20, backgroundColor: palette.violet50 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  metaText: { flex: 1, fontSize: 13, fontFamily: C.font, color: C.ink2 },
  sectionTitle: { marginTop: 20, marginBottom: 10, fontSize: 16, fontFamily: C.fontExtraBold, color: C.ink },
  card: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: palette.slate200 },
  row: { flexDirection: "row", alignItems: "center" },
  strong: { fontSize: 15, fontFamily: C.fontExtraBold, color: C.ink },
  sub: { marginTop: 2, fontSize: 13, lineHeight: 19, fontFamily: C.font, color: C.muted },
  hint: { marginBottom: 14, fontSize: 14, lineHeight: 20, fontFamily: C.font, color: C.muted },
  counterBtn: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  counterValue: { minWidth: 40, textAlign: "center", fontSize: 18, fontFamily: C.fontExtraBold, color: C.ink },
  fieldLabel: { marginBottom: 6, fontSize: 13, fontFamily: C.fontBold, color: C.ink2 },
  field: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: palette.slate200 },
  fieldTall: { alignItems: "flex-start", minHeight: 92, paddingTop: 14 },
  fieldInput: { flex: 1, padding: 0, fontSize: 15, fontFamily: C.font, color: C.ink },
  error: { marginTop: 4, fontSize: 12, fontFamily: C.fontBold, color: C.red },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  priceLabel: { fontSize: 14, fontFamily: C.font, color: C.muted },
  priceValue: { fontSize: 14, fontFamily: C.fontBold, color: C.ink2 },
  policy: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: palette.slate50 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, borderTopWidth: 1, borderTopColor: palette.slate100, backgroundColor: C.bg },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  total: { fontSize: 22, fontFamily: C.fontExtraBold, color: C.ink },
  cta: { flexDirection: "row", gap: 8, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: C.purple },
  ctaOff: { opacity: 0.5 },
  ctaText: { fontSize: 16, fontFamily: C.fontExtraBold, color: palette.white },
  dateGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dateTile: { width: 64, paddingVertical: 10, borderRadius: 16, alignItems: "center", borderWidth: 1.5, borderColor: palette.slate200 },
  dateSmall: { fontSize: 11, fontFamily: C.fontBold, color: C.muted },
  dateBig: { fontSize: 20, fontFamily: C.fontExtraBold, color: C.ink },
  selected: { backgroundColor: C.purple, borderColor: C.purple },
  slot: { minWidth: "22%", paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, alignItems: "center", borderWidth: 1.5, borderColor: palette.slate200 },
  slotText: { fontSize: 13, fontFamily: C.fontBold, color: C.ink2 },
  successCircle: { alignSelf: "center", width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", marginTop: 8, backgroundColor: C.green },
  successTitle: { marginTop: 14, textAlign: "center", fontSize: 24, fontFamily: C.fontExtraBold, color: C.ink },
  successSub: { marginTop: 4, marginBottom: 18, textAlign: "center", fontSize: 13, fontFamily: C.font, color: C.muted },
  ticket: { padding: 18, borderRadius: 22, borderWidth: 1.5, borderColor: palette.violet200 },
  ticketName: { fontSize: 18, fontFamily: C.fontExtraBold, color: C.ink },
  ticketLine: { marginVertical: 14, borderTopWidth: 1, borderStyle: "dashed", borderColor: palette.slate300 },
  ticketGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  ticketLabel: { marginBottom: 3, fontSize: 11, fontFamily: C.fontBold, color: C.hint, textTransform: "uppercase" },
  otp: { fontSize: 34, fontFamily: C.fontExtraBold, letterSpacing: 8, color: C.purple },
});
