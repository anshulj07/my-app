// components/EditRecurringModal/EditRecurring.tsx
// Dedicated modal for editing recurring activities with Pause/Resume support.
// Pausing sets status="paused" on the backend → frontend can filter out paused pins.

import { palette } from "../../constants/theme";
import React, { useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, Pressable, Modal, Platform, ActivityIndicator,
  Alert, Dimensions, Image
} from "react-native";
import { Modalize } from "react-native-modalize";
import Constants from "expo-constants";
import { useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import { apiFetch } from "../../lib/apiFetch";

// ─── Design tokens ──────────────────────────────────────────────────────────
const C = {
  bg: palette.white,
  card: palette.slate50,
  border: palette.slate200,
  ink: palette.slate900,
  ink2: palette.slate700,
  muted: palette.slate500,
  hint: palette.slate400,
  inputBg: palette.slate100,
  inputBorder: palette.slate200,
  green: palette.green700,
  greenBg: palette.green50,
  greenBorder: palette.green400,
  greenText: palette.green700,
  purple: palette.violet600,
  purpleBg: palette.violet50,
  purpleText: palette.violet600,
  amber: palette.amber500,
  amberBg: palette.amber50,
  orange: palette.red600,
  orangeBg: palette.amber50,
  orangeText: palette.red600,
  red: palette.red600,
  redBg: palette.red50,
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ─── Types ──────────────────────────────────────────────────────────────────
import { FixNote, FixSummary, requiredFixes } from "../moderation/FixNote";
import { BannerImageSection } from "../AddEventModal/AddEventFields";
import { Field, Chip, Button, Group, Row, ErrorText, S as UI, F } from "../profile/SettingsUI";
import { Switch } from "react-native";

export type RecurringEvent = {
  _id: string;
  title?: string;
  description?: string;
  kind?: string;
  /** "active" | "paused" | "cancelled" */
  status?: string;
  recurringSchedule?: { day: number; startTime: string; endTime: string }[];
  bookingWindowDays?: number;
  dailyCapacity?: number | null;
  joinPolicy?: string;
  creatorClerkId?: string;
  bannerUri?: string;
  location?: {
    lat?: number | null;
    lng?: number | null;
    formattedAddress?: string;
    address?: string;
    city?: string;
    countryCode?: string;
  };
};

// ─── Helpers ────────────────────────────────────────────────────────────────
function timeToDate(time24: string) {
  const d = new Date();
  if (!time24) return d;
  const [hh, mm] = time24.split(":").map(Number);
  if (Number.isFinite(hh)) d.setHours(hh);
  if (Number.isFinite(mm)) d.setMinutes(mm);
  d.setSeconds(0); d.setMilliseconds(0);
  return d;
}

function fmtTime(t: string) {
  if (!t) return "";
  const [hh, mm] = t.split(":").map(Number);
  if (!Number.isFinite(hh)) return t;
  const ampm = hh >= 12 ? "PM" : "AM";
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
}

// ─── Main component ──────────────────────────────────────────────────────────
export default function EditRecurringModal({
  visible,
  event,
  onClose,
  onUpdated,
  onDeleted,
  onPauseToggled,
}: {
  visible: boolean;
  event: RecurringEvent | null;
  onClose: () => void;
  onUpdated?: (updated: any) => void;
  onDeleted?: (_id: string) => void;
  /** Fired after a successful pause/resume so the parent can hide/show map pins */
  onPauseToggled?: (_id: string, status: "active" | "paused") => void;
}) {
  const { userId } = useAuth();
  const sheetRef = useRef<Modalize>(null);
  const H = Dimensions.get("window").height;
  const TOP_GAP = 40;

  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const API_KEY  = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  // ── Form state ─────────────────────────────────────────────────────────
  const [title,            setTitle]            = useState("");
  const [description,      setDescription]      = useState("");
  const [bannerUri,        setBannerUri]        = useState("");
  const [meetupPoint,      setMeetupPoint]      = useState("");
  const [recurringSchedule, setRecurringSchedule] = useState<{ day: number; startTime: string; endTime: string }[]>([]);
  const [bookingWindow,    setBookingWindow]    = useState<number>(1);
  const [dailyCapText,     setDailyCapText]     = useState("");
  const [joinPolicy,       setJoinPolicy]       = useState<"open" | "approval">("open");
  const [status,           setStatus]           = useState<"active" | "paused">("active");

  const [schedDayObj, setSchedDayObj] = useState<{ day: number; field: "start" | "end" } | null>(null);

  const [saving,   setSaving]   = useState(false);
  const [pausing,  setPausing]  = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err,      setErr]      = useState<string | null>(null);

  const isPaused  = status === "paused";
  const isCreator = !!event?.creatorClerkId && !!userId && event.creatorClerkId === userId;
  const busy      = saving || pausing || deleting;
  const canSave   = !!event?._id && !!title.trim() && isCreator && !busy;

  // ── Open / close ───────────────────────────────────────────────────────
  useEffect(() => {
    if (visible) sheetRef.current?.open();
    else         sheetRef.current?.close();
  }, [visible]);

  // ── Prefill from event prop ────────────────────────────────────────────
  useEffect(() => {
    if (!visible || !event) return;
    setTitle(event.title ?? "");
    setDescription(event.description ?? "");
    setMeetupPoint((event as any).meetupPoint || "");
    setBannerUri(event.bannerUri || (event as any).bannerImage || "");
    setRecurringSchedule(event.recurringSchedule ?? []);
    setBookingWindow(event.bookingWindowDays ?? 1);
    setDailyCapText(event.dailyCapacity ? String(event.dailyCapacity) : "");
    setJoinPolicy((event.joinPolicy as "open" | "approval") ?? "open");
    setStatus((event.status as "active" | "paused") ?? "active");
    setErr(null);
    setSaving(false);
    setPausing(false);
    setDeleting(false);
  }, [visible, event]);

  // ── API helpers ────────────────────────────────────────────────────────
  const headers = {
    "Content-Type": "application/json",
    ...(API_KEY ? { "x-api-key": API_KEY } : {}),
  };

  async function patchEvent(updates: Record<string, any>) {
    if (!event?._id || !API_BASE || !userId) throw new Error("Missing required info.");
    const res = await apiFetch(`${API_BASE}/api/events/update-event`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        _id: event._id,
        eventId: event._id,
        creatorClerkId: userId,
        updates,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || json?.message || "Request failed");
    return json;
  }

  // ── Pause / Resume ─────────────────────────────────────────────────────
  const handlePauseToggle = () => {
    if (!isCreator || busy) return;
    const nextStatus: "active" | "paused" = isPaused ? "active" : "paused";

    Alert.alert(
      isPaused ? "Resume Activity?" : "Pause Activity?",
      isPaused
        ? "Your activity will reappear on the map and people can book again."
        : "Your activity will be hidden from the map temporarily. Existing bookings are NOT affected.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: isPaused ? "Resume" : "Pause",
          style: isPaused ? "default" : "destructive",
          onPress: async () => {
            setPausing(true);
            setErr(null);
            try {
              await patchEvent({ status: nextStatus });
              setStatus(nextStatus);
              onPauseToggled?.(event!._id, nextStatus);
            } catch (e: any) {
              setErr(e?.message || "Failed to update status.");
            } finally {
              setPausing(false);
            }
          },
        },
      ]
    );
  };

  // ── Save edits ─────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!canSave) return;
    if (recurringSchedule.length === 0) { setErr("Enable at least one day in the schedule."); return; }

    setSaving(true);
    setErr(null);
    try {
      const cap = dailyCapText.trim() ? (parseInt(dailyCapText, 10) || null) : null;
      const json = await patchEvent({
        title:            title.trim(),
        description:      description.trim(),
        bannerUri,
        meetupPoint:      meetupPoint.trim(),
        recurringSchedule,
        recurringDays:    recurringSchedule.map(s => s.day), // fallback
        bookingWindowDays: bookingWindow,
        dailyCapacity:    cap,
        joinPolicy,
      });
      onUpdated?.(json?.event ?? json);
      sheetRef.current?.close();
    } catch (e: any) {
      setErr(e?.message || "Something went wrong.");
      setSaving(false);
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────
  const handleDelete = () => {
    if (!isCreator || busy || !event?._id) return;
    Alert.alert(
      "Delete Event?",
      "This will permanently remove the recurring event and all its pins. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Forever",
          style: "destructive",
          onPress: async () => {
            if (!API_BASE || !userId) return;
            setDeleting(true);
            setErr(null);
            try {
              const res = await apiFetch(`${API_BASE}/api/events/delete-event`, {
                method: "POST",
                headers,
                body: JSON.stringify({
                  _id: event._id, eventId: event._id, creatorClerkId: userId,
                }),
              });
              const json = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(json?.error || "Failed to delete");
              onDeleted?.(event._id);
              sheetRef.current?.close();
            } catch (e: any) {
              setErr(e?.message || "Failed to delete.");
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const hardClose = () => { setErr(null); setSaving(false); setPausing(false); setDeleting(false); onClose(); };

  const isPausedText = isPaused ? "Paused and hidden from the map" : "Live on the map";

  return (
    <Modalize
      ref={sheetRef}
      withReactModal
      onClosed={hardClose}
      modalHeight={H - TOP_GAP}
      modalTopOffset={TOP_GAP}
      modalStyle={L.modal}
      withHandle={false}
      overlayStyle={{ backgroundColor: "rgba(15,23,42,0.55)" }}
      scrollViewProps={{ keyboardShouldPersistTaps: "handled", showsVerticalScrollIndicator: false, scrollEnabled: false }}
      panGestureEnabled={false}
      closeOnOverlayTap={false}
      reactModalProps={{
        presentationStyle: "overFullScreen",
        statusBarTranslucent: true,
        animationType: "slide",
        onRequestClose: () => sheetRef.current?.close(),
      }}
    >
      <View style={{ height: H - TOP_GAP }}>
        <View style={L.header}>
          <Pressable onPress={() => sheetRef.current?.close()} style={L.round} accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={palette.slate900} />
          </Pressable>
          <Text style={UI.title}>Edit recurring event</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={L.body} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {isCreator && (
            <Group>
              <Row icon={isPaused ? "play-circle-outline" : "pause-circle-outline"}
                label={pausing ? "Updating…" : isPaused ? "Resume event" : "Pause event"}
                hint={`${isPausedText}. Existing bookings are kept.`}
                onPress={busy ? undefined : handlePauseToggle} last />
            </Group>
          )}

          <Text style={UI.fieldLabel}>Cover photo</Text>
          <View style={{ marginBottom: 16 }}>
            <FixSummary fixes={requiredFixes(event)} />
            <BannerImageSection bannerUri={bannerUri || null} setBannerUri={(v) => { setBannerUri(v ?? ""); setErr(null); }} />
          </View>
          <Field label="Event name" value={title} onChangeText={(t) => { setTitle(t); setErr(null); }} placeholder="e.g. Morning yoga" />
          <FixNote fixes={requiredFixes(event)} field="title" />
          <Field label="Description" value={description} onChangeText={(t) => { setDescription(t); setErr(null); }} placeholder="What happens, what to bring, rules" multiline />
          <FixNote fixes={requiredFixes(event)} field="description" />

          <Field label="Meetup point / landmark" value={meetupPoint} onChangeText={setMeetupPoint} placeholder="e.g. Main gate, next to the clock tower" />

          <Text style={UI.fieldLabel}>Weekly schedule</Text>
          <View style={{ gap: 8, marginBottom: 20 }}>
            {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((dayName, i) => {
              const day = recurringSchedule.find((d) => d.day === i);
              return (
                <View key={dayName} style={[L.day, day && L.dayOn]}>
                  <Switch value={!!day} accessibilityLabel={dayName}
                    onValueChange={(on) => {
                      setErr(null);
                      setRecurringSchedule(on
                        ? [...recurringSchedule, { day: i, startTime: "09:00", endTime: "17:00" }].sort((x, y) => x.day - y.day)
                        : recurringSchedule.filter((d) => d.day !== i));
                    }}
                    trackColor={{ false: palette.slate200, true: palette.violet300 }}
                    thumbColor={day ? palette.violet600 : palette.white} />
                  <Text style={[L.dayName, !day && { color: palette.slate500 }]}>{dayName.slice(0, 3)}</Text>
                  {day ? (
                    <View style={L.times}>
                      <Pressable style={L.time} onPress={() => setSchedDayObj({ day: i, field: "start" })}><Text style={L.timeText}>{fmtTime(day.startTime)}</Text></Pressable>
                      <Text style={UI.hint}>–</Text>
                      <Pressable style={L.time} onPress={() => setSchedDayObj({ day: i, field: "end" })}><Text style={L.timeText}>{fmtTime(day.endTime)}</Text></Pressable>
                    </View>
                  ) : <Text style={[UI.hint, { flex: 1, textAlign: "right" }]}>Closed</Text>}
                </View>
              );
            })}
          </View>

          <Text style={UI.fieldLabel}>How far ahead can people book?</Text>
          <View style={[UI.chipWrap, { marginBottom: 20 }]}>
            {[{ label: "Same day", v: 0 }, { label: "1 day", v: 1 }, { label: "3 days", v: 3 }, { label: "1 week", v: 7 }, { label: "2 weeks", v: 14 }, { label: "1 month", v: 30 }]
              .map((o) => <Chip key={o.v} label={o.label} active={bookingWindow === o.v} onPress={() => setBookingWindow(o.v)} />)}
          </View>

          <Field label="Bookings per day" value={dailyCapText} onChangeText={(t) => setDailyCapText(t.replace(/[^\d]/g, ""))} placeholder="Unlimited" keyboardType="number-pad" note="Leave empty for no limit." />

          <Text style={UI.fieldLabel}>Who can join?</Text>
          <View style={[UI.chipWrap, { marginBottom: 20 }]}>
            <Chip label="Anyone" active={joinPolicy === "open"} onPress={() => setJoinPolicy("open")} />
            <Chip label="Approval required" active={joinPolicy === "approval"} onPress={() => setJoinPolicy("approval")} />
          </View>

          {!!(event?.location?.formattedAddress || event?.location?.address) && (
            <Group>
              <Row icon="location-outline" label="Location" hint={event.location?.formattedAddress || event.location?.address} last />
            </Group>
          )}

          {isCreator ? (
            <Group>
              <Row icon="trash-outline" label={deleting ? "Deleting…" : "Delete event"} danger last onPress={busy ? undefined : handleDelete} />
            </Group>
          ) : <Text style={UI.hint}>Only the creator can edit this event.</Text>}
        </ScrollView>

        <View style={L.footer}>
          <ErrorText text={err} />
          <Button label="Save changes" onPress={handleSave} busy={saving} disabled={!canSave} />
        </View>
      </View>

      {!!schedDayObj && (
        <DateTimePicker
          value={timeToDate(recurringSchedule.find((d) => d.day === schedDayObj.day)?.[schedDayObj.field === "start" ? "startTime" : "endTime"] || "09:00")}
          mode="time"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(e, d) => {
            setSchedDayObj(null);
            if (e.type === "dismissed" || !d) return;
            const val = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
            setRecurringSchedule(recurringSchedule.map((x) => (x.day === schedDayObj.day ? { ...x, [schedDayObj.field === "start" ? "startTime" : "endTime"]: val } : x)));
          }}
        />
      )}
    </Modalize>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  modal: {
    backgroundColor: C.bg,
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    shadowColor: palette.black, shadowOpacity: 0.13, shadowRadius: 22, elevation: 12,
  },
  handle: {
    width: 40, height: 4, borderRadius: 99,
    backgroundColor: palette.slate300, alignSelf: "center", marginTop: 10,
  },

  // ── Header
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  headerIcon: {
    width: 46, height: 46, borderRadius: 15,
    backgroundColor: C.greenBg, borderWidth: 1.5, borderColor: C.greenBorder,
    alignItems: "center", justifyContent: "center",
  },
  headerIconPaused: { backgroundColor: palette.amber50, borderColor: palette.amber400 },
  headerTitle: { fontSize: 17, fontFamily: "Figtree_700Bold", color: C.ink, letterSpacing: -0.3 },
  statusPill: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99,
    marginTop: 4, alignSelf: "flex-start", borderWidth: 1,
  },
  statusPillLive:   { backgroundColor: C.greenBg,  borderColor: C.greenBorder },
  statusPillPaused: { backgroundColor: palette.amber50,   borderColor: palette.amber400 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusDotLive:   { backgroundColor: C.green },
  statusDotPaused: { backgroundColor: C.orange },
  statusTxt: { fontSize: 11, fontFamily: "Figtree_600SemiBold" },
  statusTxtLive:   { color: C.greenText },
  statusTxtPaused: { color: C.orangeText },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: palette.slate100, borderWidth: 1, borderColor: C.border,
    alignItems: "center", justifyContent: "center",
  },

  // ── Pause banner
  pauseBanner: {
    flexDirection: "row", alignItems: "center", gap: 12,
    marginHorizontal: 16, marginTop: 14, marginBottom: 2,
    paddingHorizontal: 14, paddingVertical: 14, borderRadius: 18, borderWidth: 1.5,
  },
  pauseBannerPause:  { backgroundColor: palette.amber50, borderColor: palette.amber400 },
  pauseBannerResume: { backgroundColor: C.greenBg,  borderColor: C.greenBorder },
  pauseIconWrap: {
    width: 44, height: 44, borderRadius: 14,
    alignItems: "center", justifyContent: "center",
  },
  pauseIconWrapPause:  { backgroundColor: palette.amber200 },
  pauseIconWrapResume: { backgroundColor: palette.green200 },
  pauseBannerTitle: { fontSize: 15, fontFamily: "Figtree_700Bold" },
  pauseBannerSub:   { fontSize: 12, color: C.muted, fontFamily: "Figtree_500Medium", marginTop: 2, lineHeight: 17 },

  // ── Body
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 },
  label: {
    fontSize: 11, fontFamily: "Figtree_700Bold", color: C.muted,
    textTransform: "uppercase", letterSpacing: 1.2,
    marginTop: 20, marginBottom: 8, paddingHorizontal: 2,
  },
  bannerZone: {
    height: 160, borderRadius: 16, overflow: "hidden",
    borderWidth: 2, borderStyle: "dashed", borderColor: C.purple + "55",
    backgroundColor: C.purpleBg, alignItems: "center", justifyContent: "center",
    position: "relative",
  },
  bannerZoneHasImage: { flex: 1, width: "100%", height: "100%", borderRadius: 14, overflow: "hidden", borderStyle: "solid", borderColor: C.purple + "88", borderWidth: 2 },
  bannerImg: { width: "100%", height: "100%", resizeMode: "cover" },
  bannerPlaceholder: { alignItems: "center", justifyContent: "center", gap: 10 },
  bannerPlaceholderIcon: {
    width: 52, height: 52, borderRadius: 16,
    backgroundColor: C.purple + "18", borderWidth: 2, borderColor: C.purple + "33",
    alignItems: "center", justifyContent: "center",
  },
  bannerPlaceholderTitle: { fontSize: 13, fontFamily: "Figtree_700Bold", color: C.purpleText },
  bannerOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(15,23,42,0.3)", alignItems: "center", justifyContent: "center",
  },
  editCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: palette.white,
    alignItems: "center", justifyContent: "center",
    shadowColor: palette.black, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4,
  },
  card: {
    backgroundColor: palette.slate50, borderRadius: 16,
    borderWidth: 1.5, borderColor: C.border, padding: 14, gap: 8,
  },
  cardSub: { fontSize: 12, color: C.muted, fontFamily: "Figtree_500Medium" },

  inputRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: C.inputBg, borderWidth: 1.5, borderColor: C.inputBorder,
    borderRadius: 14, paddingHorizontal: 14,
  },
  textInput: { flex: 1, fontSize: 14, fontFamily: "Figtree_500Medium", color: C.ink, paddingVertical: 13 },
  descShell: {
    backgroundColor: C.inputBg, borderWidth: 1.5, borderColor: C.inputBorder,
    borderRadius: 14, padding: 14, minHeight: 90,
  },
  descInput: { fontSize: 14, fontFamily: "Figtree_500Medium", color: C.ink, minHeight: 80, lineHeight: 22 },

  // Days
  daysRow: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  dayBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 12,
    backgroundColor: C.inputBg, borderWidth: 1.5, borderColor: C.inputBorder,
    alignItems: "center",
  },
  dayBtnOn: { backgroundColor: C.greenBg, borderColor: C.green },
  dayTxt:   { fontSize: 11, fontFamily: "Figtree_600SemiBold", color: C.hint },
  dayTxtOn: { color: C.greenText },
  dayHint:  { fontSize: 11, color: C.muted, fontFamily: "Figtree_500Medium", textAlign: "center" },

  // Time
  timeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  timeTile: {
    flex: 1, backgroundColor: C.inputBg, borderWidth: 1.5, borderColor: C.inputBorder,
    borderRadius: 14, padding: 14, alignItems: "flex-start", gap: 5,
  },
  timeBadge: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  tileLbl:   { fontSize: 9, fontFamily: "Figtree_700Bold", color: C.hint, textTransform: "uppercase", letterSpacing: 0.8 },
  tileVal:   { fontSize: 14, fontFamily: "Figtree_700Bold", color: C.ink },
  tileValMuted: { color: C.hint, fontFamily: "Figtree_500Medium" },
  timeSep:   { alignItems: "center" },
  timeSepTxt:{ fontSize: 16, color: C.muted, fontFamily: "Figtree_600SemiBold" },

  // Chips
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99,
    borderWidth: 1.5, borderColor: C.inputBorder, backgroundColor: C.inputBg,
  },
  chipOn:  { borderColor: palette.violet700, backgroundColor: palette.violet100 },
  chipTxt: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: C.muted },
  chipTxtOn: { color: palette.violet700 },
  infoRow: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: palette.slate100, borderRadius: 10, padding: 10,
  },
  infoTxt: { fontSize: 12, color: palette.violet900, fontFamily: "Figtree_500Medium", flex: 1 },

  // Capacity
  setPill: {
    paddingVertical: 4, paddingHorizontal: 10, borderRadius: 99,
    backgroundColor: C.greenBg, borderWidth: 1, borderColor: C.greenBorder,
  },
  setPillTxt: { fontSize: 11, fontFamily: "Figtree_700Bold", color: C.greenText },

  // Access
  accessRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    padding: 12, borderRadius: 12, borderWidth: 1.5,
    borderColor: C.inputBorder, backgroundColor: C.inputBg, marginBottom: 8,
  },
  accessRowOn: { borderColor: C.green, backgroundColor: C.greenBg },
  radio: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 2,
    borderColor: C.hint, alignItems: "center", justifyContent: "center",
  },
  radioOn:  { borderColor: C.green, backgroundColor: C.green },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.white },
  accessTitle: { fontSize: 14, fontFamily: "Figtree_700Bold", color: C.ink },
  accessSub:   { fontSize: 12, color: C.muted, fontFamily: "Figtree_500Medium", marginTop: 2 },

  // Location
  locRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  locTxt: { flex: 1, fontSize: 13, color: C.muted, fontFamily: "Figtree_500Medium" },
  fixedBadge: {
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
    backgroundColor: palette.slate100, borderWidth: 1, borderColor: C.border,
  },
  fixedTxt: { fontSize: 10, fontFamily: "Figtree_600SemiBold", color: C.muted },

  // Error
  errBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    marginTop: 12, padding: 12, borderRadius: 12,
    backgroundColor: palette.red50, borderWidth: 1, borderColor: palette.red200,
  },
  errTxt: { flex: 1, fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.red },

  // Actions
  actions: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: C.border,
  },
  deleteBtn: {
    width: 48, height: 48, borderRadius: 14,
    backgroundColor: palette.red50, borderWidth: 1.5, borderColor: palette.red200,
    alignItems: "center", justifyContent: "center",
  },
  cancelBtn: {
    paddingVertical: 14, paddingHorizontal: 18, borderRadius: 14,
    backgroundColor: palette.slate100, borderWidth: 1.5, borderColor: C.border,
  },
  cancelTxt: { fontSize: 14, fontFamily: "Figtree_700Bold", color: C.muted },
  saveBtn: {
    flex: 1, paddingVertical: 14, borderRadius: 14,
    backgroundColor: C.green,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    shadowColor: C.green, shadowOpacity: 0.28, shadowRadius: 10, elevation: 4,
  },
  saveTxt: { fontSize: 14, fontFamily: "Figtree_700Bold", color: palette.white },
  notOwner: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginTop: 16, padding: 14, borderRadius: 14,
    backgroundColor: C.card, borderWidth: 1, borderColor: C.border,
  },
  notOwnerTxt: { fontSize: 14, color: C.muted, fontFamily: "Figtree_500Medium" },

  // Picker modals
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.52)", justifyContent: "flex-end" },
  pickerCard: {
    backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, paddingBottom: 42,
  },
  pickerTitle:   { fontSize: 17, fontFamily: "Figtree_700Bold", color: C.ink, textAlign: "center", marginBottom: 16 },
  pickerDone: {
    marginTop: 16, paddingVertical: 14, borderRadius: 99,
    backgroundColor: C.purple, alignItems: "center",
  },
  pickerDoneTxt: { fontSize: 15, fontFamily: "Figtree_700Bold", color: palette.white },
});

const L = StyleSheet.create({
  modal: { borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: palette.slate50, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: palette.slate200 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, alignItems: "center", justifyContent: "center" },
  body: { padding: 16, paddingBottom: 32 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, borderTopWidth: 1, borderTopColor: palette.slate200, backgroundColor: palette.white },
  day: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.white },
  dayOn: { borderColor: palette.violet200, backgroundColor: palette.violet50 },
  dayName: { width: 34, fontFamily: F.x, fontSize: 14, color: palette.slate900 },
  times: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  time: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, alignItems: "center" },
  timeText: { fontFamily: F.b, fontSize: 12.5, color: palette.slate900 },
});
