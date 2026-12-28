// Shared list and card for the Created / Going / Past booking tabs.
import React from "react";
import { money } from "../../../lib/currency";
import { RefreshControl, SectionList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { palette } from "../../../constants/theme";
import { openSupport, type SupportKind } from "../../../lib/support";
import type { EventDoc } from "./CreatedTab";

const DAY = 864e5;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function startMs(ev: EventDoc): number {
  if (ev.startsAt) { const t = new Date(ev.startsAt).getTime(); if (Number.isFinite(t)) return t; }
  const date = (ev.date ?? "").trim().slice(0, 10);
  const time = (ev.time ?? "").trim();
  const t = new Date(`${date}T${/^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : "00:00"}:00`).getTime();
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

export function isLiveNow(ev: EventDoc) {
  const status = String(ev.status || "").toLowerCase();
  if (status === "live" || status === "ongoing") return true;
  const start = startMs(ev);
  const end = ev.endsAt ? new Date(ev.endsAt).getTime() : start + 4 * 3600000;
  return Date.now() >= start && Date.now() <= end;
}

/** "Today", "Tomorrow", "In 5 days" ... for upcoming events. */
export function countdown(ev: EventDoc) {
  const start = startMs(ev);
  if (!Number.isFinite(start)) return "";
  const days = Math.round((new Date(start).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export function upcomingSections(list: EventDoc[]) {
  const groups: Record<string, EventDoc[]> = { "Happening now": [], "This week": [], Later: [] };
  for (const e of list) {
    if (isLiveNow(e)) groups["Happening now"].push(e);
    else if (startMs(e) - Date.now() < 7 * DAY) groups["This week"].push(e);
    else groups.Later.push(e);
  }
  return Object.entries(groups).filter(([, data]) => data.length).map(([title, data]) => ({ title, data }));
}

export function monthSections(list: EventDoc[]) {
  const groups = new Map<string, EventDoc[]>();
  for (const e of list) {
    const t = startMs(e);
    const key = Number.isFinite(t) ? new Date(t).toLocaleString("en-US", { month: "long", year: "numeric" }) : "Earlier";
    groups.set(key, [...(groups.get(key) || []), e]);
  }
  return [...groups].map(([title, data]) => ({ title, data }));
}

export function whenText(e: EventDoc) {
  if (e.isRecurring && e.recurringSchedule?.length) {
    return `Every ${e.recurringSchedule.map((s: any) => WEEKDAYS[s.day]).join(", ")}`;
  }
  const t = startMs(e);
  if (!Number.isFinite(t)) return "Date not set";
  const d = new Date(t);
  const day = d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
  return e.time ? `${day} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : day;
}

export type Pill = { label: string; bg: string; fg: string };
export type Action = { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean };

export function BookingCard({ e, pill, note, actions, onPress, faded, helpTopic, helpKind, extra }: {
  e: EventDoc; pill?: Pill; note?: string; actions: Action[]; onPress: () => void; faded?: boolean; helpTopic?: string; helpKind?: SupportKind; extra?: React.ReactNode;
}) {
  const banner = e.bannerUri || e.bannerImage || "";
  const t = startMs(e);
  const d = Number.isFinite(t) ? new Date(t) : null;
  const going = e.attendees || [];
  const venue = (e.location?.formattedAddress || e.location?.city || "Venue not set").split(",").slice(0, 2).join(",");
  const price = e.priceCents ? money(e.priceCents, (e.location as any)?.countryCode) : "Free";

  return (
    <TouchableOpacity style={S.card} activeOpacity={0.9} onPress={onPress}>
      <View style={S.top}>
        <View style={S.thumb}>
          {banner
            ? <Image source={{ uri: banner }} style={[StyleSheet.absoluteFill, faded && { opacity: 0.6 }]} contentFit="cover" transition={200} />
            : <Text style={{ fontSize: 32 }}>{e.emoji || "📍"}</Text>}
          {d && (
            <View style={S.dateBadge}>
              <Text style={S.dateDay}>{d.getDate()}</Text>
              <Text style={S.dateMonth}>{d.toLocaleString("en-US", { month: "short" }).toUpperCase()}</Text>
            </View>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <View style={S.pillRow}>
            {pill && <View style={[S.pill, { backgroundColor: pill.bg }]}><Text style={[S.pillText, { color: pill.fg }]}>{pill.label}</Text></View>}
            {!!note && <Text style={S.note}>{note}</Text>}
          </View>
          <Text style={S.title} numberOfLines={2}>{e.title || "Untitled event"}</Text>
          <View style={S.meta}>
            <Ionicons name="time-outline" size={13} color={palette.slate500} />
            <Text style={S.metaText} numberOfLines={1}>{whenText(e)}</Text>
          </View>
          <View style={S.meta}>
            <Ionicons name="location-outline" size={13} color={palette.slate500} />
            <Text style={S.metaText} numberOfLines={1}>{venue}</Text>
          </View>
        </View>
      </View>

      <View style={S.infoRow}>
        <View style={S.faces}>
          {going.filter((a: any) => a.imageUrl).slice(0, 3).map((a: any, i: number) => (
            <Image key={a.clerkId || i} source={{ uri: a.imageUrl }} style={[S.face, i > 0 && { marginLeft: -8 }]} />
          ))}
          <Text style={S.going}>{going.length ? `${going.length} going` : "No one yet"}</Text>
        </View>
        <Text style={S.price}>{price}</Text>
      </View>

      {extra}

      {actions.length > 0 && (
        <View style={S.actions}>
          {actions.map((a) => (
            <TouchableOpacity key={a.label} style={[S.button, a.primary && S.primary]} onPress={a.onPress}>
              <Ionicons name={a.icon} size={16} color={a.primary ? palette.white : palette.violet600} />
              <Text style={[S.buttonText, a.primary && { color: palette.white }]}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {!!helpTopic && (
        <TouchableOpacity
          style={S.help}
          accessibilityRole="button"
          onPress={() => openSupport(`Hi, I need help with ${helpTopic}.\nEvent: ${e.title || "Untitled event"}`, e._id, helpKind)}
        >
          <Ionicons name="help-circle-outline" size={15} color={palette.slate500} />
          <Text style={S.helpText}>Need help?</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

export default function BookingList({ sections, refreshing, onRefresh, renderCard, empty }: {
  sections: { title: string; data: EventDoc[] }[];
  refreshing: boolean;
  onRefresh: () => void;
  renderCard: (e: EventDoc) => React.ReactElement;
  empty: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; cta?: string; onCta?: () => void };
}) {
  return (
    <SectionList
      sections={sections}
      keyExtractor={(e, i) => `${e._id}-${i}`}
      renderItem={({ item }) => renderCard(item)}
      renderSectionHeader={({ section }) => <Text style={S.section}>{section.title}</Text>}
      stickySectionHeadersEnabled={false}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 90 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.violet600} />}
      ListEmptyComponent={
        <View style={S.empty}>
          <View style={S.emptyIcon}><Ionicons name={empty.icon} size={40} color={palette.violet600} /></View>
          <Text style={S.emptyTitle}>{empty.title}</Text>
          <Text style={S.emptySub}>{empty.sub}</Text>
          {empty.cta && (
            <TouchableOpacity style={[S.button, S.primary, S.cta]} onPress={empty.onCta}>
              <Text style={[S.buttonText, { color: palette.white }]}>{empty.cta}</Text>
            </TouchableOpacity>
          )}
        </View>
      }
    />
  );
}

const S = StyleSheet.create({
  section: { marginTop: 12, marginBottom: 10, fontSize: 16, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  card: { marginBottom: 12, padding: 12, borderRadius: 22, backgroundColor: palette.white, shadowColor: palette.black, shadowOpacity: 0.05, shadowRadius: 10, elevation: 2, borderWidth: 1, borderColor: palette.slate100 },
  top: { flexDirection: "row", gap: 12 },
  thumb: { width: 96, height: 112, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: palette.violet100 },
  dateBadge: { position: "absolute", top: 6, left: 6, minWidth: 38, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 10, alignItems: "center", backgroundColor: palette.white },
  dateDay: { fontSize: 15, lineHeight: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  dateMonth: { fontSize: 9, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  pillRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontFamily: "Figtree_700Bold" },
  note: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  title: { marginTop: 5, marginBottom: 2, fontSize: 16, lineHeight: 20, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  meta: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  metaText: { flex: 1, fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.slate100 },
  faces: { flexDirection: "row", alignItems: "center" },
  face: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: palette.white, backgroundColor: palette.violet100 },
  going: { marginLeft: 6, fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.slate500 },
  price: { fontSize: 15, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  actions: { flexDirection: "row", gap: 8, marginTop: 10 },
  button: { flex: 1, height: 42, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: palette.violet50 },
  primary: { backgroundColor: palette.violet600 },
  buttonText: { fontSize: 13, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  help: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, height: 36, marginTop: 4, marginBottom: -6 },
  helpText: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.slate500 },
  empty: { alignItems: "center", paddingTop: 70, paddingHorizontal: 20 },
  emptyIcon: { width: 88, height: 88, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: palette.white },
  emptyTitle: { marginTop: 16, fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  emptySub: { marginTop: 6, textAlign: "center", fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  cta: { flex: 0, marginTop: 18, paddingHorizontal: 28, height: 46 },
});
