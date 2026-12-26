// components/Filter/FilterSheet.tsx
// Explore filters: price, distance and date. Categories live in the chip row on the screen itself.
import React, { useEffect, useMemo, useState } from "react";
import { Modal, PanResponder, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "../../constants/theme";

export type PriceKey = "any" | "free" | "u500" | "mid" | "high";
export type FilterData = {
  price: PriceKey;
  distance: number | null; // km
  from: string | null; // YYYY-MM-DD
  to: string | null;
};

const EMPTY: FilterData = { price: "any", distance: null, from: null, to: null };

const PRICES: { key: PriceKey; label: string }[] = [
  { key: "any", label: "Any price" },
  { key: "free", label: "Free" },
  { key: "u500", label: "Under ₹500" },
  { key: "mid", label: "₹500 – ₹1000" },
  { key: "high", label: "Above ₹1000" },
];
const DISTANCES = [null, 5, 10, 25, 50];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const pretty = (s: string) => `${Number(s.slice(8, 10))} ${MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3)}`;

function datePresets() {
  const day = new Date().getDay(); // 0 = Sunday
  const saturday = day === 0 ? 0 : 6 - day;
  return [
    { label: "Any time", from: null, to: null },
    { label: "Today", from: iso(plus(0)), to: iso(plus(0)) },
    { label: "Tomorrow", from: iso(plus(1)), to: iso(plus(1)) },
    { label: "This weekend", from: iso(plus(saturday)), to: iso(plus(day === 0 ? 0 : saturday + 1)) },
    { label: "Next 7 days", from: iso(plus(0)), to: iso(plus(7)) },
  ];
}

export function countActive(f: FilterData | null) {
  if (!f) return 0;
  return Number(f.price !== "any") + Number(f.distance !== null) + Number(!!f.from);
}

export function matchesFilters(
  e: { kind?: string; priceCents?: number; distanceKm?: number; date?: string },
  f: FilterData,
) {
  const rupees = e.kind === "paid" ? (e.priceCents || 0) / 100 : 0;
  if (f.price === "free" && rupees > 0) return false;
  if (f.price === "u500" && (rupees === 0 || rupees >= 500)) return false;
  if (f.price === "mid" && (rupees < 500 || rupees > 1000)) return false;
  if (f.price === "high" && rupees <= 1000) return false;
  if (f.distance !== null && (e.distanceKm === undefined || e.distanceKm > f.distance)) return false;
  if (f.from) {
    const d = (e.date || "").slice(0, 10);
    if (!d || d < f.from || d > (f.to || f.from)) return false;
  }
  return true;
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[S.chip, on && S.chipOn]} onPress={onPress} accessibilityState={{ selected: on }}>
      <Text style={[S.chipTxt, on && S.chipTxtOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Calendar({ from, to, onPick }: { from: string | null; to: string | null; onPick: (d: string) => void }) {
  const today = iso(new Date());
  const [view, setView] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const year = view.getFullYear();
  const month = view.getMonth();
  const cells: (number | null)[] = [
    ...Array(view.getDay()).fill(null),
    ...Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const atFirstMonth = iso(view) <= today;
  const move = (n: number) => setView(new Date(year, month + n, 1));

  return (
    <View style={S.calendar}>
      <View style={S.calNav}>
        <TouchableOpacity style={[S.arrow, atFirstMonth && { opacity: 0.3 }]} disabled={atFirstMonth} onPress={() => move(-1)} accessibilityLabel="Previous month">
          <Ionicons name="chevron-back" size={18} color={palette.slate900} />
        </TouchableOpacity>
        <Text style={S.month}>{MONTHS[month]} {year}</Text>
        <TouchableOpacity style={S.arrow} onPress={() => move(1)} accessibilityLabel="Next month">
          <Ionicons name="chevron-forward" size={18} color={palette.slate900} />
        </TouchableOpacity>
      </View>
      <View style={S.grid}>
        {WEEK.map((d, i) => <Text key={`h${i}`} style={S.weekday}>{d}</Text>)}
        {cells.map((day, i) => {
          if (!day) return <View key={i} style={S.cell} />;
          const d = iso(new Date(year, month, day));
          const past = d < today;
          const edge = d === from || d === to;
          const inside = !!from && !!to && d > from && d < to;
          return (
            <TouchableOpacity key={i} style={[S.cell, inside && S.cellRange]} disabled={past} onPress={() => onPick(d)}>
              <View style={[S.day, edge && S.dayOn]}>
                <Text style={[S.dayTxt, past && { color: palette.slate300 }, edge && { color: palette.white }]}>{day}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function FilterSheet({ visible, onClose, initialFilters, onApply, countFor }: {
  visible: boolean;
  onClose: () => void;
  initialFilters?: FilterData | null;
  onApply: (data: FilterData | null) => void;
  /** Number of events that the draft filters would leave. */
  countFor: (draft: FilterData) => number;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<FilterData>(EMPTY);
  const [showCalendar, setShowCalendar] = useState(false);
  const presets = datePresets();
  const preset = presets.find((p) => p.from === draft.from && p.to === draft.to);
  const set = (patch: Partial<FilterData>) => setDraft((d) => ({ ...d, ...patch }));

  useEffect(() => {
    if (!visible) return;
    const f = initialFilters || EMPTY;
    setDraft(f);
    setShowCalendar(!!f.from && !datePresets().some((p) => p.from === f.from && p.to === f.to));
  }, [visible]);

  // Swipe the header down to close.
  const drag = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 8,
    onPanResponderRelease: (_, g) => { if (g.dy > 60) onClose(); },
  }), [onClose]);

  // First tap picks the start day, second tap picks the end day.
  const pickDay = (d: string) => {
    if (!draft.from || draft.from !== draft.to || d < draft.from) set({ from: d, to: d });
    else set({ to: d });
  };

  const count = visible ? countFor(draft) : 0;
  const active = countActive(draft);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={S.root}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} accessibilityLabel="Close filters" />
        <View style={S.sheet}>
          <View {...drag.panHandlers}>
            <View style={S.grabber} />
            <View style={S.header}>
              <Text style={S.title}>Filters{active ? ` (${active})` : ""}</Text>
              <TouchableOpacity style={S.close} onPress={onClose} accessibilityLabel="Close">
                <Ionicons name="close" size={20} color={palette.slate900} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={S.body} showsVerticalScrollIndicator={false}>
            <Text style={S.label}>Price</Text>
            <View style={S.wrap}>
              {PRICES.map((p) => <Chip key={p.key} label={p.label} on={draft.price === p.key} onPress={() => set({ price: p.key })} />)}
            </View>

            <Text style={S.label}>Distance</Text>
            <View style={S.wrap}>
              {DISTANCES.map((km) => (
                <Chip key={String(km)} label={km ? `${km} km` : "Anywhere"} on={draft.distance === km} onPress={() => set({ distance: km })} />
              ))}
            </View>

            <Text style={S.label}>When</Text>
            <View style={S.wrap}>
              {presets.map((p) => (
                <Chip key={p.label} label={p.label} on={!showCalendar && preset?.label === p.label}
                  onPress={() => { setShowCalendar(false); set({ from: p.from, to: p.to }); }} />
              ))}
              <Chip
                label={showCalendar && draft.from ? (draft.from === draft.to ? pretty(draft.from) : `${pretty(draft.from)} – ${pretty(draft.to!)}`) : "Pick dates"}
                on={showCalendar}
                onPress={() => { setShowCalendar(true); set({ from: null, to: null }); }}
              />
            </View>
            {showCalendar && <Calendar from={draft.from} to={draft.to} onPick={pickDay} />}
          </ScrollView>

          <View style={[S.footer, { paddingBottom: insets.bottom + 14 }]}>
            <TouchableOpacity style={[S.reset, !active && { opacity: 0.4 }]} disabled={!active} onPress={() => { setDraft(EMPTY); setShowCalendar(false); }}>
              <Text style={S.resetTxt}>Reset</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[S.apply, !count && { backgroundColor: palette.slate300 }]}
              disabled={!count}
              onPress={() => { onApply(active ? draft : null); onClose(); }}
            >
              <Text style={S.applyTxt}>{count ? `Show ${count} event${count === 1 ? "" : "s"}` : "No events match"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)" },
  sheet: { maxHeight: "88%", backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: palette.slate300 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  title: { fontSize: 20, fontFamily: "Outfit_800ExtraBold", color: palette.slate900 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: palette.slate100 },
  body: { paddingHorizontal: 20, paddingBottom: 20 },
  label: { marginTop: 20, marginBottom: 10, fontSize: 16, fontFamily: "Outfit_800ExtraBold", color: palette.slate900 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { height: 42, paddingHorizontal: 16, borderRadius: 14, justifyContent: "center", borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.white },
  chipOn: { borderColor: palette.violet600, backgroundColor: palette.violet50 },
  chipTxt: { fontSize: 14, fontFamily: "Outfit_600SemiBold", color: palette.slate700 },
  chipTxtOn: { fontFamily: "Outfit_800ExtraBold", color: palette.violet600 },
  calendar: { marginTop: 14, padding: 12, borderRadius: 20, backgroundColor: palette.slate50 },
  calNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  arrow: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.white },
  month: { fontSize: 15, fontFamily: "Outfit_800ExtraBold", color: palette.slate900 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: { width: "14.28%", textAlign: "center", marginBottom: 6, fontSize: 12, fontFamily: "Outfit_700Bold", color: palette.slate400 },
  cell: { width: "14.28%", height: 40, alignItems: "center", justifyContent: "center" },
  cellRange: { backgroundColor: palette.violet100 },
  day: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: palette.violet600 },
  dayTxt: { fontSize: 14, fontFamily: "Outfit_600SemiBold", color: palette.slate900 },
  footer: { flexDirection: "row", gap: 12, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: palette.slate100 },
  reset: { height: 54, paddingHorizontal: 22, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: palette.slate100 },
  resetTxt: { fontSize: 15, fontFamily: "Outfit_700Bold", color: palette.slate900 },
  apply: { flex: 1, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet600 },
  applyTxt: { fontSize: 16, fontFamily: "Outfit_800ExtraBold", color: palette.white },
});
