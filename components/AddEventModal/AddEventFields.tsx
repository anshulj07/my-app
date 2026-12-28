// components/AddEventModal/AddEventFields.tsx
import { lastEventDate } from "../../lib/eventLimits";
import { symbolOf } from "../../lib/currency";
import { palette } from "../../constants/theme";
import React, { useRef, useMemo, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ActivityIndicator,
  Platform, ScrollView, Pressable, Modal, StyleSheet, Switch,
  Image, Alert, Keyboard,
} from "react-native";
import { WebView } from "react-native-webview";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as ImagePicker from "expo-image-picker";
import Constants from "expo-constants";
import { CropModal } from "./CropModal";

const API_BASE_RAW = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

import type { Suggestion, ListingKind } from "./types";

const VIOLET = palette.violet600;
const INK = palette.slate900;
const MUTED = palette.slate500;
const HINT = palette.slate400;

const TOTAL_STEPS = 5;
const STEP_NAMES = ["Type", "Basics", "When & where", "Details", "Review"];
const QUICK_PRICES = ["99", "199", "299", "499", "999", "1499"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WINDOWS = [
  { label: "Same day", value: 0 }, { label: "1 day", value: 1 }, { label: "3 days", value: 3 },
  { label: "1 week", value: 7 }, { label: "2 weeks", value: 14 }, { label: "1 month", value: 30 },
];

function isoToSafeDate(iso: string) {
  if (!iso) return new Date();
  return new Date(`${iso}T12:00:00`);
}
function timeToDate(time24: string) {
  const d = new Date();
  if (!time24) return d;
  const [hh, mm] = time24.split(":").map((x) => parseInt(x, 10));
  if (Number.isFinite(hh)) d.setHours(hh);
  if (Number.isFinite(mm)) d.setMinutes(mm);
  d.setSeconds(0); d.setMilliseconds(0);
  return d;
}
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function toLocalISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
const toTime24 = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
function fmtDate(iso: string) {
  if (!iso) return "Not set";
  return isoToSafeDate(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function fmtTime(t: string) {
  if (!t) return "";
  const [hh, mm] = t.split(":").map(Number);
  const ampm = hh >= 12 ? "PM" : "AM";
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
}
function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

type Props = {
  country?: string; // of the chosen place: sets the price currency
  userLoc?: { lat: number; lng: number } | null;
  isVerified?: boolean;
  otherCountry?: boolean;
  coord?: { lat: number; lng: number } | null;
  emoji: string; title: string; kind: ListingKind; onClose: () => void;
  setTitle: (v: string) => void; setKind: (k: ListingKind) => void;
  priceText: string; setPriceText: (v: string) => void; priceCents: number | null;
  showDetails: boolean; setShowDetails: (v: boolean) => void;
  description: string; setDescription: (v: string) => void;
  meetupPoint: string; setMeetupPoint: (v: string) => void;
  limitEnabled: boolean; setLimitEnabled: (v: boolean) => void;
  capacityText: string; setCapacityText: (v: string) => void; capacityOk: boolean;
  slots?: string[]; setSlots?: (v: string[]) => void;
  slotDuration?: string; setSlotDuration?: (v: string) => void;
  showWhen: boolean; setShowWhen: (v: boolean) => void;
  dateISO: string; setDateISO: (v: string) => void;
  time24: string; setTime24: (v: string) => void;
  endDateISO: string; setEndDateISO: (v: string) => void;
  endTime24: string; setEndTime24: (v: string) => void;
  recurringSchedule?: {day: number; startTime: string; endTime: string}[];
  setRecurringSchedule?: (v: {day: number; startTime: string; endTime: string}[]) => void;
  dateLabel: string; timeLabel: string;
  endDateLabel: string; endTimeLabel: string;
  dateOpen: boolean; setDateOpen: (v: boolean) => void;
  timeOpen: boolean; setTimeOpen: (v: boolean) => void;
  endDateOpen: boolean; setEndDateOpen: (v: boolean) => void;
  endTimeOpen: boolean; setEndTimeOpen: (v: boolean) => void;
  query: string; setQuery: (v: string) => void;
  suggestions: Suggestion[]; loadingSug: boolean;
  onPickSuggestion: (s: Suggestion) => void; clearQuery: () => void;
  selectedAddress: string; locLoading: boolean;
  googleKey?: string;
  mapRef: React.RefObject<WebView>;
  mapHtml: string; onMapMessage: (e: any) => void;
  err: string | null; submitting: boolean; canCreate: boolean;
  onCancel: () => void; onCreate: () => void;
  joinPolicy: "open" | "approval"; setJoinPolicy: (v: "open" | "approval") => void;
  isServiceMode?: boolean;
  bannerUri: string | null;
  setBannerUri: React.Dispatch<React.SetStateAction<string | null>>;
  onUseCurrentLocation?: () => void;
  gpsDenied?: boolean;
  onRetryGps?: () => void;
  backRef?: React.MutableRefObject<(() => void) | null>;
  height: number;
  // ✅ Recurring-specific
  bookingWindowDays?: number;
  setBookingWindowDays?: (v: number) => void;
  dailyCapacityText?: string;
  setDailyCapacityText?: (v: string) => void;
};

export function BannerImageSection({
  bannerUri, setBannerUri, hasError,
}: {
  bannerUri: string | null;
  setBannerUri: (v: string | null) => void;
  hasError?: boolean;
}) {
  const [rawImage, setRawImage] = useState<{ uri: string; w: number; h: number } | null>(null);
  const [uploading, setUploading] = useState(false);

  const pickImage = async (source: "gallery" | "camera") => {
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync({ quality: 1, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false });

    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setRawImage({ uri: asset.uri, w: asset.width, h: asset.height });
  };

  const handleCropConfirm = async (croppedUri: string, base64: string) => {
    setRawImage(null);
    console.log("[BannerUpload] crop confirmed, base64 length:", base64.length, "uri:", croppedUri);

    if (!base64) {
      Alert.alert("Error", "No image data received from crop.");
      return;
    }
    if (!API_BASE_RAW) {
      Alert.alert("Error", "API base URL not configured.");
      return;
    }

    setUploading(true);
    try {
      const endpoint = `${API_BASE_RAW.replace(/\/$/, "")}/api/events/upload-banner`;
      console.log("[BannerUpload] posting to:", endpoint);

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
        },
        body: JSON.stringify({ imageBase64: base64, mimeType: "image/jpeg" }),
      });

      const json = await res.json().catch(() => ({}));
      console.log("[BannerUpload] response status:", res.status, "body:", JSON.stringify(json));

      if (!res.ok || !json.url) throw new Error(json.error || `Server returned ${res.status}`);
      console.log("[BannerUpload] success, url:", json.url);
      setBannerUri(json.url);
    } catch (e: any) {
      console.error("[BannerUpload] error:", e?.message ?? e);
      Alert.alert("Upload Failed", e.message || "Failed to upload banner.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      {uploading ? (
        <View style={[S.cover, S.coverEmpty]}>
          <ActivityIndicator size="large" color={VIOLET} />
          <Text style={S.coverTitle}>Uploading…</Text>
        </View>
      ) : bannerUri ? (
        <View style={S.cover}>
          <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <View style={S.coverActions}>
            <Pressable style={S.coverBtn} onPress={() => pickImage("gallery")}>
              <Ionicons name="image-outline" size={14} color={palette.white} />
              <Text style={S.coverBtnText}>Change</Text>
            </Pressable>
            <Pressable style={S.coverBtn} onPress={() => setBannerUri(null)} accessibilityLabel="Remove photo">
              <Ionicons name="trash-outline" size={14} color={palette.white} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <Pressable style={[S.cover, S.coverEmpty, hasError && S.fieldError]} onPress={() => pickImage("gallery")}>
            <View style={S.coverIcon}><Ionicons name="image-outline" size={26} color={VIOLET} /></View>
            <Text style={S.coverTitle}>Add a cover photo</Text>
            <Text style={S.hint}>You can crop and zoom before uploading</Text>
          </Pressable>
          <Pressable style={S.linkRow} onPress={() => pickImage("camera")}>
            <Ionicons name="camera-outline" size={16} color={VIOLET} />
            <Text style={S.link}>Take a photo instead</Text>
          </Pressable>
        </View>
      )}
      {rawImage && (
        <CropModal
          visible
          uri={rawImage.uri}
          imgW={rawImage.w}
          imgH={rawImage.h}
          onConfirm={handleCropConfirm}
          onCancel={() => setRawImage(null)}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────
//  SMALL BUILDING BLOCKS
// ─────────────────────────────────────────────
function Label({ children, right }: { children: React.ReactNode; right?: string }) {
  return (
    <View style={S.labelRow}>
      <Text style={S.label}>{children}</Text>
      {!!right && <Text style={S.hint}>{right}</Text>}
    </View>
  );
}

// Text field with icon, label inside the box, violet focus ring and a clear button.
function Input({ icon, prefix, label, error, big, right, onClear, ...props }: React.ComponentProps<typeof TextInput> & {
  icon: React.ComponentProps<typeof Ionicons>["name"]; prefix?: string; label: string; error?: boolean; big?: boolean;
  right?: string; onClear?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const tall = !!props.multiline && !big;
  return (
    <Pressable onPress={() => ref.current?.focus()} style={[S.field, tall && S.fieldTall, focused && S.fieldFocus, error && S.fieldError]}>
      <View style={[S.fieldIcon, focused && { backgroundColor: VIOLET }]}>
        {prefix ? <Text style={[S.rupee, focused && { color: palette.white }]}>{prefix}</Text>
          : <Ionicons name={icon} size={18} color={focused ? palette.white : VIOLET} />}
      </View>
      <View style={{ flex: 1 }}>
        <View style={S.fieldTop}>
          <Text style={[S.fieldLabel, focused && { color: VIOLET }, error && { color: palette.red600 }]}>{label}</Text>
          {!!right && <Text style={S.hint}>{right}</Text>}
        </View>
        <TextInput
          {...props}
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={palette.slate300}
          selectionColor={VIOLET}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[S.fieldInput, big && S.fieldInputBig, tall && S.fieldInputTall]}
        />
      </View>
      {!!onClear && !!props.value && (
        <Pressable hitSlop={12} onPress={onClear} accessibilityLabel={`Clear ${label}`}>
          <Ionicons name="close-circle" size={20} color={palette.slate300} />
        </Pressable>
      )}
    </Pressable>
  );
}

function FieldError({ text }: { text?: string | null }) {
  if (!text) return null;
  return (
    <View style={S.errorRow} accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={14} color={palette.red600} />
      <Text style={S.errorText}>{text}</Text>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[S.chip, active && S.chipActive]} accessibilityState={{ selected: active }}>
      <Text style={[S.chipText, active && S.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Choice({ icon, title, sub, active, onPress }: {
  icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; sub: string; active: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[S.choice, active && S.choiceActive]} accessibilityRole="radio" accessibilityState={{ selected: active }}>
      <View style={[S.choiceIcon, active && { backgroundColor: VIOLET }]}>
        <Ionicons name={icon} size={20} color={active ? palette.white : MUTED} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={S.choiceTitle}>{title}</Text>
        <Text style={S.choiceSub}>{sub}</Text>
      </View>
      <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={20} color={active ? VIOLET : palette.slate300} />
    </Pressable>
  );
}

function PickRow({ icon, label, value, placeholder, onPress, error }: {
  icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; value: string; placeholder: string; onPress: () => void; error?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[S.pickRow, error && S.fieldError]}>
      <View style={S.rowIcon}><Ionicons name={icon} size={18} color={VIOLET} /></View>
      <View style={{ flex: 1 }}>
        <Text style={S.rowLabel}>{label}</Text>
        <Text style={[S.rowValue, !value && { color: HINT }]}>{value || placeholder}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={HINT} />
    </Pressable>
  );
}

function ReviewRow({ icon, label, value, onEdit }: {
  icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; value: string; onEdit: () => void;
}) {
  return (
    <Pressable onPress={onEdit} style={S.reviewRow} accessibilityLabel={`Edit ${label}`}>
      <View style={S.rowIcon}><Ionicons name={icon} size={18} color={VIOLET} /></View>
      <View style={{ flex: 1 }}>
        <Text style={S.rowLabel}>{label}</Text>
        <Text style={S.reviewValue}>{value}</Text>
      </View>
      <Ionicons name="pencil" size={15} color={HINT} />
    </Pressable>
  );
}

type PickerTarget =
  | { kind: "date" } | { kind: "start" } | { kind: "end" }
  | { kind: "sched"; day: number; field: "startTime" | "endTime" };

// ─────────────────────────────────────────────
//  MAIN COMPONENT
// ─────────────────────────────────────────────
export default function AddEventFields(props: Props & { isRecurringFlow?: boolean }) {
  const {
    userLoc, isVerified, otherCountry, country, coord, emoji, title, kind, onClose, setTitle, setKind,
    priceText, setPriceText, priceCents, description, setDescription, meetupPoint, setMeetupPoint,
    limitEnabled, setLimitEnabled, capacityText, setCapacityText,
    showWhen, setShowWhen, dateISO, setDateISO, time24, setTime24, endTime24, setEndTime24,
    recurringSchedule = [], setRecurringSchedule = () => {},
    query, setQuery, suggestions, loadingSug, onPickSuggestion, clearQuery,
    selectedAddress, locLoading, googleKey, mapRef, mapHtml, onMapMessage,
    err, submitting, onCreate, joinPolicy, setJoinPolicy, bannerUri, setBannerUri,
    isRecurringFlow, bookingWindowDays = 1, setBookingWindowDays = () => {},
    dailyCapacityText = "", setDailyCapacityText = () => {},
    onUseCurrentLocation, gpsDenied, onRetryGps, backRef, height,
  } = props;

  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [kbHeight, setKbHeight] = useState(0);
  const [showDailyLimit, setShowDailyLimit] = useState(!!dailyCapacityText);

  React.useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const subShow = Keyboard.addListener(showEvent, (e) => setKbHeight(e.endCoordinates.height));
    const subHide = Keyboard.addListener(hideEvent, () => setKbHeight(0));
    return () => { subShow.remove(); subHide.remove(); };
  }, []);

  const clearError = (key: string) => { if (errors[key]) setErrors(e => ({ ...e, [key]: "" })); };
  const goTo = (n: number) => { Keyboard.dismiss(); setErrors({}); setStep(n); };
  const goBack = () => goTo(Math.max(step - 1, 1));

  // Android hardware back walks the steps.
  if (backRef) backRef.current = step > 1 ? goBack : onClose;

  const tooFarKm = !isVerified && userLoc && coord ? getDistanceKm(userLoc.lat, userLoc.lng, coord.lat, coord.lng) : 0;

  const handleNext = () => {
    const next: Record<string, string> = {};
    if (step === 2) {
      if (!title.trim()) next.title = "Title is required";
      if (!bannerUri) next.banner = "Cover photo is required";
    }
    if (step === 3) {
      if (!isRecurringFlow) {
        if (!dateISO) next.date = "Date is required";
        else if (dateISO < toLocalISODate(new Date())) next.date = "This date has passed. Pick a new one.";
        if (!time24) next.time = "Start time is required";
        else if (dateISO === toLocalISODate(new Date()) && timeToDate(time24).getTime() < Date.now()) next.time = "Pick a time later than now";
        if (time24 && endTime24 && endTime24 <= time24) next.end = "End time must be after the start time";
      } else if (recurringSchedule.length === 0) {
        next.schedule = "Select at least one day";
      } else if (recurringSchedule.some(s => s.endTime <= s.startTime)) {
        next.schedule = "Each day must end after it starts";
      }
      if (!selectedAddress || !coord) next.location = "Location is required";
      else if (tooFarKm > 100) next.location = "This place is too far for an unverified account";
      else if (otherCountry) next.location = "Choose a place inside your own country";
      if (!meetupPoint.trim()) next.meetupPoint = "Add a meetup point so people can find you";
    }
    if (step === 4) {
      if (kind === "event_paid" && (!priceText.trim() || parseInt(priceText) <= 0)) next.price = "Valid price is required";
      if (limitEnabled && (!capacityText.trim() || parseInt(capacityText) <= 0)) next.capacity = "Valid capacity is required";
      if (!description.trim()) next.description = "Description is required";
    }
    if (Object.values(next).some(Boolean)) { setErrors(next); return; }
    goTo(Math.min(step + 1, TOTAL_STEPS));
  };

  // ── Native / iOS pickers ──
  const sched = picker?.kind === "sched" ? recurringSchedule.find(s => s.day === picker.day) : undefined;
  const pickerValue = !picker ? new Date()
    : picker.kind === "date" ? isoToSafeDate(dateISO)
    : picker.kind === "start" ? timeToDate(time24)
    : picker.kind === "end" ? timeToDate(endTime24 || time24)
    : timeToDate(sched?.[picker.field] || "09:00");

  const applyPick = (d: Date) => {
    if (!picker) return;
    if (picker.kind === "date") setDateISO(toLocalISODate(d));
    else if (picker.kind === "start") setTime24(toTime24(d));
    else if (picker.kind === "end") setEndTime24(toTime24(d));
    else setRecurringSchedule(recurringSchedule.map(s => (s.day === picker.day ? { ...s, [picker.field]: toTime24(d) } : s)));
  };

  const pickerElement = picker && (
    <DateTimePicker
      value={pickerValue}
      mode={picker.kind === "date" ? "date" : "time"}
      display={Platform.OS === "ios" ? (picker.kind === "date" ? "inline" : "spinner") : "default"}
      themeVariant="light"
      minimumDate={picker.kind === "date" ? startOfToday() : undefined}
      maximumDate={picker.kind === "date" ? lastEventDate() : undefined}
      onChange={(event, d) => {
        if (Platform.OS !== "ios") setPicker(null);
        if (event.type !== "dismissed" && d) applyPick(d);
      }}
    />
  );

  const isPaid = kind === "event_paid";
  const timeRange = time24 ? `${fmtTime(time24)}${endTime24 ? ` – ${fmtTime(endTime24)}` : ""}` : "Time not set";

  let heading = "";
  let sub = "";
  let content: React.ReactNode = null;

  if (step === 1) {
    heading = isRecurringFlow ? "New recurring event" : "New event";
    sub = "Will people need a ticket to join?";
    content = (
      <View style={{ gap: 12 }}>
        <Choice icon="people" title="Free" sub="Anyone can join without paying. Good for meetups and hangouts." active={!isPaid} onPress={() => setKind("event_free")} />
        <Choice icon="ticket" title="Paid" sub="You set a ticket price per person." active={isPaid} onPress={() => setKind("event_paid")} />
      </View>
    );
  } else if (step === 2) {
    heading = "Name and cover";
    sub = "This is what people see first on the map.";
    content = (
      <>
        <Input icon="sparkles-outline" label="Event title" big value={title} error={!!errors.title}
          onChangeText={(t) => { setTitle(t); clearError("title"); }} onClear={() => setTitle("")}
          placeholder="Saturday coffee meetup" returnKeyType="done" submitBehavior="blurAndSubmit" multiline />
        <FieldError text={errors.title} />
        {!!title.trim() && (
          <View style={S.note}>
            <Text style={{ fontSize: 18 }}>{emoji}</Text>
            <Text style={S.noteText}>This icon will mark your event on the map.</Text>
          </View>
        )}

        <Label right="Required">Cover photo</Label>
        <BannerImageSection
          bannerUri={bannerUri}
          setBannerUri={(v) => { setBannerUri(v); clearError("banner"); }}
          hasError={!!errors.banner}
        />
        <FieldError text={errors.banner} />
      </>
    );
  } else if (step === 3) {
    heading = "When and where?";
    sub = isRecurringFlow ? "Set the weekly hours and the meeting place." : "Set the date, time and meeting place.";
    const when = !isRecurringFlow ? (
      <>
        <Label>Date</Label>
        <PickRow icon="calendar-outline" label="Event date" value={dateISO ? fmtDate(dateISO) : ""} placeholder="Open calendar"
          error={!!errors.date} onPress={() => { clearError("date"); setPicker({ kind: "date" }); }} />
        <FieldError text={errors.date} />

        <Label>Start time</Label>
        <PickRow icon="time-outline" label="Starts at" value={fmtTime(time24)} placeholder="Choose start time"
          error={!!errors.time} onPress={() => { clearError("time"); setPicker({ kind: "start" }); }} />
        <FieldError text={errors.time} />

        <View style={S.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={S.choiceTitle}>Add an end time</Text>
            <Text style={S.choiceSub}>Helps guests plan their day</Text>
          </View>
          <Switch
            value={showWhen || !!endTime24}
            onValueChange={(v) => { setShowWhen(v); if (!v) { setEndTime24(""); clearError("end"); } }}
            trackColor={{ false: palette.slate200, true: palette.violet300 }}
            thumbColor={showWhen || endTime24 ? VIOLET : palette.white}
          />
        </View>
        {(showWhen || !!endTime24) && (
          <PickRow icon="flag-outline" label="Ends at" value={fmtTime(endTime24)} placeholder="Choose end time"
            error={!!errors.end} onPress={() => { clearError("end"); setPicker({ kind: "end" }); }} />
        )}
        <FieldError text={errors.end} />
      </>
    ) : (
      <>
        <View style={{ gap: 8 }}>
          {DAYS.map((name, i) => {
            const day = recurringSchedule.find(s => s.day === i);
            return (
              <View key={name} style={[S.dayRow, day && S.dayRowActive]}>
                <Switch
                  value={!!day}
                  accessibilityLabel={name}
                  onValueChange={(on) => {
                    clearError("schedule");
                    setRecurringSchedule(on
                      ? [...recurringSchedule, { day: i, startTime: "09:00", endTime: "17:00" }].sort((a, b) => a.day - b.day)
                      : recurringSchedule.filter(s => s.day !== i));
                  }}
                  trackColor={{ false: palette.slate200, true: palette.violet300 }}
                  thumbColor={day ? VIOLET : palette.white}
                />
                <Text style={[S.dayName, !day && { color: MUTED }]}>{name.slice(0, 3)}</Text>
                {day ? (
                  <View style={S.dayTimes}>
                    <Pressable style={S.timeBox} onPress={() => setPicker({ kind: "sched", day: i, field: "startTime" })}>
                      <Text style={S.timeBoxText}>{fmtTime(day.startTime)}</Text>
                    </Pressable>
                    <Text style={S.hint}>–</Text>
                    <Pressable style={S.timeBox} onPress={() => setPicker({ kind: "sched", day: i, field: "endTime" })}>
                      <Text style={S.timeBoxText}>{fmtTime(day.endTime)}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={[S.hint, { flex: 1, textAlign: "right" }]}>Closed</Text>
                )}
              </View>
            );
          })}
        </View>
        <FieldError text={errors.schedule} />

        <Label>Bookings per day</Label>
        <View style={S.chipWrap}>
          <Chip label="Unlimited" active={!showDailyLimit} onPress={() => { setShowDailyLimit(false); setDailyCapacityText(""); }} />
          <Chip label="Set a limit" active={showDailyLimit} onPress={() => { setShowDailyLimit(true); if (!dailyCapacityText) setDailyCapacityText("10"); }} />
        </View>
        {showDailyLimit && (
          <Input icon="people-outline" label="Max people per day" value={dailyCapacityText} keyboardType="number-pad"
            onChangeText={(t) => setDailyCapacityText(t.replace(/[^\d]/g, ""))} placeholder="10" />
        )}

        <Label>How far ahead can people book?</Label>
        <View style={S.chipWrap}>
          {WINDOWS.map(o => <Chip key={o.value} label={o.label} active={bookingWindowDays === o.value} onPress={() => setBookingWindowDays(o.value)} />)}
        </View>
      </>
    );
    const where = (
      <>
        <Input icon="search" label="Search address or venue" value={query} error={!!errors.location}
          onChangeText={(t) => { setQuery(t); clearError("location"); }} onClear={clearQuery}
          placeholder="Café, park, street…" returnKeyType="search" />

        {(loadingSug || suggestions.length > 0) && (
          <View style={S.dropdown}>
            {loadingSug ? (
              <View style={S.dropdownRow}><ActivityIndicator color={VIOLET} size="small" /><Text style={S.hint}>Searching…</Text></View>
            ) : (
              suggestions.map(s => (
                <Pressable key={s.id} onPress={() => { clearError("location"); onPickSuggestion(s); }} style={S.dropdownRow}>
                  <Ionicons name="location-outline" size={18} color={VIOLET} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={S.dropdownMain}>{s.main}</Text>
                    {!!s.secondary && <Text numberOfLines={1} style={S.hint}>{s.secondary}</Text>}
                  </View>
                </Pressable>
              ))
            )}
          </View>
        )}

        <View style={S.mapCard}>
          <View style={S.mapBox}>
            {!googleKey ? (
              <View style={S.center}><Text style={S.hint}>Google Maps key missing (extra.googleMapsKey)</Text></View>
            ) : mapHtml ? (
              <>
                <WebView<{}> ref={mapRef} style={{ flex: 1 }} originWhitelist={["*"]} javaScriptEnabled domStorageEnabled
                  source={{ html: mapHtml, baseUrl: "https://localhost" }} onMessage={onMapMessage} />
                <Pressable style={S.gpsBtn} accessibilityLabel="Use my current location"
                  onPress={() => { clearError("location"); Keyboard.dismiss(); if (onUseCurrentLocation) onUseCurrentLocation(); else onRetryGps?.(); }}>
                  <Ionicons name="locate" size={22} color={VIOLET} />
                </Pressable>
              </>
            ) : gpsDenied ? (
              <View style={S.center}>
                <Ionicons name="location-outline" size={34} color={VIOLET} />
                <Text style={S.mapTitle}>Location is off</Text>
                <Text style={S.mapText}>Turn on GPS to see the map, or search for the place above.</Text>
                <Pressable style={S.mapBtn} onPress={onRetryGps}><Text style={S.mapBtnText}>Turn on location</Text></Pressable>
              </View>
            ) : (
              <View style={S.center}>
                <ActivityIndicator color={VIOLET} />
                <Text style={S.mapTitle}>Finding your location…</Text>
              </View>
            )}
          </View>

          <View style={S.addrRow}>
            <View style={[S.addrIcon, !!selectedAddress && !locLoading && { backgroundColor: palette.green50 }]}>
              {locLoading ? <ActivityIndicator color={VIOLET} size="small" />
                : <Ionicons name={selectedAddress ? "checkmark" : "location-outline"} size={20} color={selectedAddress ? palette.green700 : VIOLET} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={S.addrTitle} numberOfLines={1}>
                {locLoading ? "Finding the address…" : selectedAddress ? selectedAddress.split(",")[0] : "No place selected"}
              </Text>
              <Text style={S.addrSub} numberOfLines={2}>
                {!locLoading && selectedAddress ? selectedAddress.split(",").slice(1).join(",").trim() || "Dropped pin" : "Search or tap the map"}
              </Text>
            </View>
          </View>
        </View>
        {otherCountry && <FieldError text="You can create events only inside your own country." />}
        {tooFarKm > 100 && (
          <FieldError text={`Unverified accounts can create events within 100 km only. This place is ${tooFarKm.toFixed(0)} km away. Verify your identity to host anywhere.`} />
        )}
        <FieldError text={errors.location} />
        <FieldError text={err} />

        <Label right="Required">Where exactly should people meet?</Label>
        <Input icon="flag-outline" label="Meetup point / landmark" value={meetupPoint} maxLength={200} error={!!errors.meetupPoint}
          onChangeText={(t) => { setMeetupPoint(t); clearError("meetupPoint"); }} onClear={() => setMeetupPoint("")}
          placeholder="Main gate, near the clock tower" />
        <View style={S.chipWrap}>
          {["Main gate", "Reception", "Parking area", "Near metro exit"].map(m => (
            <Chip key={m} label={m} active={meetupPoint === m} onPress={() => { setMeetupPoint(m); clearError("meetupPoint"); }} />
          ))}
        </View>
        <FieldError text={errors.meetupPoint} />
      </>
    );
    content = (
      <>
        {when}
        <Label>Location</Label>
        {where}
      </>
    );
  } else if (step === 4) {
    heading = isPaid ? "Price and details" : "Details and access";
    sub = "Tell people what to expect and who can join.";
    content = (
      <>
        {isPaid && (
          <>
            <Input icon="pricetag-outline" prefix={symbolOf(country)} label="Ticket price per person" big value={priceText} error={!!errors.price}
              onChangeText={(t) => { setPriceText(t); clearError("price"); }} onClear={() => setPriceText("")}
              placeholder="299" keyboardType="number-pad" />
            <View style={S.chipWrap}>
              {QUICK_PRICES.map(p => <Chip key={p} label={`${symbolOf(country)}${p}`} active={priceText === p} onPress={() => { setPriceText(p); clearError("price"); }} />)}
            </View>
            <FieldError text={errors.price || (priceText.length > 0 && priceCents === null ? "Enter a price greater than 0" : "")} />
          </>
        )}

        {!isPaid && !isRecurringFlow && (
          <>
            <Label>Guest limit</Label>
            <View style={S.chipWrap}>
              <Chip label="Unlimited" active={!limitEnabled} onPress={() => { setLimitEnabled(false); clearError("capacity"); }} />
              <Chip label="Set a limit" active={limitEnabled} onPress={() => setLimitEnabled(true)} />
            </View>
            {limitEnabled && (
              <Input icon="people-outline" label="Max people" value={capacityText} error={!!errors.capacity}
                onChangeText={(t) => { setCapacityText(t); clearError("capacity"); }} placeholder="20" keyboardType="number-pad" />
            )}
            <FieldError text={errors.capacity} />
          </>
        )}

        <View style={{ marginTop: 20 }}>
          <Input icon="document-text-outline" label="Description" right={`${description.length}/2000`} maxLength={2000}
            value={description} error={!!errors.description} multiline textAlignVertical="top"
            onChangeText={(t) => { setDescription(t); clearError("description"); }}
            placeholder="Agenda, what to bring, any rules" />
        </View>
        <FieldError text={errors.description} />

        <Label>Who can join?</Label>
        <View style={{ gap: 10 }}>
          <Choice icon="globe-outline" title="Anyone" sub="People join instantly" active={joinPolicy === "open"} onPress={() => setJoinPolicy("open")} />
          <Choice icon="shield-checkmark-outline" title="Approval required" sub="You accept each request" active={joinPolicy === "approval"} onPress={() => setJoinPolicy("approval")} />
        </View>
      </>
    );
  } else {
    heading = "Review and publish";
    sub = "Tap any row to change it.";
    content = (
      <>
        <Pressable onPress={() => goTo(2)} style={S.reviewCover} accessibilityLabel="Edit title and cover">
          {!!bannerUri && <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
          <View style={S.reviewEmoji}><Text style={{ fontSize: 20 }}>{emoji}</Text></View>
        </Pressable>
        <View style={S.tagRow}>
          <View style={S.tagSolid}><Text style={S.tagSolidText}>{isPaid ? "PAID" : "FREE"}</Text></View>
          {isRecurringFlow && <View style={S.tag}><Text style={S.tagText}>Recurring</Text></View>}
        </View>
        <Text style={S.reviewTitle}>{title || "Untitled event"}</Text>

        <View style={S.reviewCard}>
          {isRecurringFlow ? (
            <>
              <ReviewRow icon="repeat-outline" label="Repeats"
                value={recurringSchedule.map(s => `${DAYS[s.day].slice(0, 3)}  ${fmtTime(s.startTime)} – ${fmtTime(s.endTime)}`).join("\n") || "No days selected"}
                onEdit={() => goTo(3)} />
              <ReviewRow icon="hourglass-outline" label="Booking"
                value={`${bookingWindowDays === 0 ? "Same day only" : `Up to ${bookingWindowDays} day${bookingWindowDays > 1 ? "s" : ""} ahead`} · ${dailyCapacityText ? `${dailyCapacityText} per day` : "Unlimited"}`}
                onEdit={() => goTo(3)} />
            </>
          ) : (
            <ReviewRow icon="calendar-outline" label="Date and time" value={`${fmtDate(dateISO)}\n${timeRange}`} onEdit={() => goTo(3)} />
          )}
          <ReviewRow icon="location-outline" label="Location" value={selectedAddress || "Not set"} onEdit={() => goTo(3)} />
          <ReviewRow icon="flag-outline" label="Meetup point" value={meetupPoint || "Not set"} onEdit={() => goTo(3)} />
          <ReviewRow icon="pricetag-outline" label="Price" value={isPaid ? `${symbolOf(country)}${priceText} per person` : "Free"} onEdit={() => goTo(isPaid ? 4 : 1)} />
          <ReviewRow icon={joinPolicy === "open" ? "globe-outline" : "shield-checkmark-outline"} label="Access"
            value={`${joinPolicy === "open" ? "Anyone can join" : "Approval required"}${!isPaid && !isRecurringFlow ? ` · ${limitEnabled && capacityText ? `${capacityText} spots` : "No guest limit"}` : ""}`}
            onEdit={() => goTo(4)} />
          <ReviewRow icon="document-text-outline" label="Description" value={description || "Not added"} onEdit={() => goTo(4)} />
        </View>
        <FieldError text={err} />
      </>
    );
  }

  const last = step === TOTAL_STEPS;

  return (
    <View style={{ height }}>
      <View style={S.header}>
        <View style={S.headerRow}>
          {step > 1 ? (
            <Pressable onPress={goBack} hitSlop={10} style={S.roundBtn} accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={20} color={INK} />
            </Pressable>
          ) : <View style={S.roundSpace} />}
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={S.stepName}>{STEP_NAMES[step - 1]}</Text>
            <Text style={S.stepCount}>Step {step} of {TOTAL_STEPS}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={S.roundBtn} accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={INK} />
          </Pressable>
        </View>
        <View style={S.track}><View style={[S.fill, { width: `${(step / TOTAL_STEPS) * 100}%` }]} /></View>
      </View>

      <ScrollView key={step} style={{ flex: 1 }} contentContainerStyle={S.body} nestedScrollEnabled
        showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="always">
        <Text style={S.heading}>{heading}</Text>
        <Text style={S.sub}>{sub}</Text>
        {content}
      </ScrollView>

      <View style={[S.footer, { paddingBottom: kbHeight ? kbHeight + 12 : 28 }]}>
        <Pressable
          style={({ pressed }) => [S.primary, (pressed || submitting) && { opacity: 0.8 }]}
          onPress={last ? onCreate : handleNext}
          disabled={submitting}
          accessibilityRole="button"
        >
          {submitting ? <ActivityIndicator color={palette.white} /> : (
            <>
              <Text style={S.primaryText}>{last ? "Publish event" : "Continue"}</Text>
              <Ionicons name={last ? "rocket-outline" : "arrow-forward"} size={18} color={palette.white} />
            </>
          )}
        </Pressable>
      </View>

      {Platform.OS === "ios" ? (
        <Modal transparent visible={!!picker} animationType="slide" onRequestClose={() => setPicker(null)}>
          <Pressable style={S.overlay} onPress={() => setPicker(null)}>
            <Pressable style={S.pickerCard} onPress={() => {}}>
              {pickerElement}
              <Pressable style={S.primary} onPress={() => { if (picker) applyPick(pickerValue); setPicker(null); }}>
                <Text style={S.primaryText}>Done</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      ) : pickerElement}
    </View>
  );
}

// ─────────────────────────────────────────────
//  STYLES
// ─────────────────────────────────────────────
const F = { m: "Figtree_500Medium", s: "Figtree_500Medium", b: "Figtree_600SemiBold", x: "Figtree_700Bold" };

const S = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 6, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  headerRow: { flexDirection: "row", alignItems: "center", paddingBottom: 12 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.slate100, alignItems: "center", justifyContent: "center" },
  roundSpace: { width: 40, height: 40 },
  stepName: { fontFamily: F.x, fontSize: 15, color: INK },
  stepCount: { fontFamily: F.m, fontSize: 12, color: MUTED, marginTop: 1 },
  track: { height: 3, backgroundColor: palette.slate100, marginHorizontal: -20 },
  fill: { height: 3, backgroundColor: VIOLET, borderTopRightRadius: 3, borderBottomRightRadius: 3 },

  body: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 28 },
  heading: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 26, color: INK, letterSpacing: -0.6 },
  sub: { fontFamily: F.m, fontSize: 14, color: MUTED, marginTop: 4, marginBottom: 20, lineHeight: 20 },

  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 20, marginBottom: 10 },
  label: { fontFamily: F.b, fontSize: 14, color: INK },
  hint: { fontFamily: F.m, fontSize: 12, color: MUTED },

  rupee: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 20, color: VIOLET },
  field: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, minHeight: 66, borderRadius: 20, borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.white },
  fieldTall: { alignItems: "flex-start" },
  fieldFocus: { borderColor: VIOLET, backgroundColor: palette.white, shadowColor: VIOLET, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  fieldIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  fieldTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  fieldLabel: { fontFamily: F.b, fontSize: 11.5, color: MUTED, letterSpacing: 0.2 },
  fieldInput: { fontFamily: F.b, fontSize: 15.5, color: INK, padding: 0, marginTop: 3 },
  fieldInputBig: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 20 },
  fieldInputTall: { fontFamily: F.m, fontSize: 15, lineHeight: 22, minHeight: 120 },
  fieldError: { borderColor: palette.red600 },
  errorRow: { flexDirection: "row", gap: 6, marginTop: 8, alignItems: "flex-start" },
  errorText: { flex: 1, fontFamily: F.s, fontSize: 12.5, color: palette.red600, lineHeight: 18 },

  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 10 },
  chip: { paddingHorizontal: 15, minHeight: 40, justifyContent: "center", borderRadius: 999, borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.white },
  chipActive: { backgroundColor: VIOLET, borderColor: VIOLET },
  chipText: { fontFamily: F.b, fontSize: 13, color: palette.slate700 },
  chipTextActive: { color: palette.white },

  choice: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 18, borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.white },
  choiceActive: { borderColor: VIOLET, backgroundColor: palette.violet50 },
  choiceIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: palette.slate100, alignItems: "center", justifyContent: "center" },
  choiceTitle: { fontFamily: F.x, fontSize: 15, color: INK },
  choiceSub: { fontFamily: F.m, fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 18 },

  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: palette.slate200 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontFamily: F.m, fontSize: 12, color: MUTED },
  rowValue: { fontFamily: F.b, fontSize: 15, color: INK, marginTop: 1 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, marginBottom: 12 },

  dayRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: palette.slate200 },
  dayRowActive: { borderColor: palette.violet200, backgroundColor: palette.violet50 },
  dayName: { width: 34, fontFamily: F.x, fontSize: 14, color: INK },
  dayTimes: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  timeBox: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, alignItems: "center" },
  timeBoxText: { fontFamily: F.b, fontSize: 12.5, color: INK },

  cover: { width: "100%", aspectRatio: 16 / 10, borderRadius: 18, overflow: "hidden" },
  coverEmpty: { alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: palette.violet50, borderWidth: 1.5, borderStyle: "dashed", borderColor: palette.violet300 },
  coverIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: palette.white, alignItems: "center", justifyContent: "center" },
  coverTitle: { fontFamily: F.x, fontSize: 15, color: palette.violet700 },
  coverActions: { position: "absolute", right: 10, bottom: 10, flexDirection: "row", gap: 8 },
  coverBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18, backgroundColor: "rgba(15,23,42,0.65)" },
  coverBtnText: { fontFamily: F.b, fontSize: 12.5, color: palette.white },

  linkRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44 },
  link: { fontFamily: F.b, fontSize: 13.5, color: VIOLET },
  note: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: palette.slate50 },
  noteText: { flex: 1, fontFamily: F.m, fontSize: 12.5, color: MUTED },

  dropdown: { marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: palette.slate200, backgroundColor: palette.white, overflow: "hidden" },
  dropdownRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  dropdownMain: { fontFamily: F.b, fontSize: 14, color: INK },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 8 },
  mapCard: { marginTop: 14, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.violet100, shadowColor: palette.violet900, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  mapBox: { height: 300, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: "hidden", backgroundColor: palette.slate100 },
  gpsBtn: { position: "absolute", left: 12, bottom: 12, width: 46, height: 46, borderRadius: 23, backgroundColor: palette.white, alignItems: "center", justifyContent: "center", elevation: 5, shadowColor: palette.black, shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  mapTitle: { fontFamily: F.x, fontSize: 15, color: INK },
  mapText: { fontFamily: F.m, fontSize: 13, color: MUTED, textAlign: "center", lineHeight: 18 },
  mapBtn: { marginTop: 4, height: 42, paddingHorizontal: 18, borderRadius: 14, backgroundColor: VIOLET, justifyContent: "center" },
  mapBtnText: { fontFamily: F.x, fontSize: 13.5, color: palette.white },
  addrRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  addrIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  addrTitle: { fontFamily: F.x, fontSize: 15, color: INK },
  addrSub: { fontFamily: F.m, fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 17 },

  reviewCover: { width: "100%", aspectRatio: 16 / 9, borderRadius: 18, overflow: "hidden", backgroundColor: palette.slate100 },
  reviewEmoji: { position: "absolute", left: 12, bottom: 12, width: 42, height: 42, borderRadius: 21, backgroundColor: palette.white, alignItems: "center", justifyContent: "center" },
  tagRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  tagSolid: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: VIOLET },
  tagSolidText: { fontFamily: F.x, fontSize: 11, color: palette.white, letterSpacing: 0.5 },
  tag: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: palette.slate100 },
  tagText: { fontFamily: F.b, fontSize: 11.5, color: palette.slate700 },
  reviewTitle: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 24, color: INK, letterSpacing: -0.5, marginTop: 8, marginBottom: 14 },
  reviewCard: { borderRadius: 18, borderWidth: 1, borderColor: palette.slate200, paddingHorizontal: 12 },
  reviewRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  reviewValue: { fontFamily: F.b, fontSize: 14, color: INK, marginTop: 1, lineHeight: 20 },

  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: palette.slate100, backgroundColor: palette.white },
  primary: { height: 54, borderRadius: 16, backgroundColor: VIOLET, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  primaryText: { fontFamily: F.x, fontSize: 16, color: palette.white },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.5)" },
  pickerCard: { backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
});
