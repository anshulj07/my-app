// Shows the host what moderation wants changed (written by the admin dashboard).
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { palette } from "../../constants/theme";

export type FixField = "title" | "description" | "price" | "capacity" | "banner" | "location" | "date" | "general";
export type Fix = { check: string; fix: string; field: FixField };

// Used when a change has no `field` of its own (older moderation results).
const BY_CHECK: Record<string, FixField> = {
  "Text moderation": "description",
  "Image moderation": "banner",
  "Spam detection": "title",
  "Fraud detection": "description",
  "Location check": "location",
  "Date check": "date",
};

const LABELS: Record<FixField, string> = {
  title: "Title", description: "Description", price: "Price", capacity: "Guest limit",
  banner: "Cover photo", location: "Location", date: "Date and time", general: "Note",
};

export function requiredFixes(event: any): Fix[] {
  const m = event?.moderation;
  if (m?.status !== "changes_requested") return [];
  return (m.changes ?? []).map((c: any) => ({
    ...c,
    field: c.field in LABELS ? c.field : BY_CHECK[c.check] ?? "general",
  }));
}

/** Every requested change in one box, for cards and the top of the edit screen. */
export function FixSummary({ fixes, onFix }: { fixes: Fix[]; onFix?: () => void }) {
  if (!fixes.length) return null;
  return (
    <View style={S.box}>
      <View style={S.row}>
        <Ionicons name="alert-circle" size={16} color={palette.amber700} />
        <Text style={S.heading}>Changes required</Text>
      </View>
      {fixes.map((f, i) => (
        <Text key={i} style={S.text}>
          <Text style={S.label}>{LABELS[f.field]}: </Text>{f.fix}
        </Text>
      ))}
      {onFix && (
        <Pressable onPress={onFix} hitSlop={10} style={S.row} accessibilityRole="link">
          <Ionicons name="create-outline" size={16} color={palette.violet600} />
          <Text style={S.link}>Edit and fix</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The reason under one form field. Renders nothing when that field is fine. */
export function FixNote({ fixes, field }: { fixes: Fix[]; field: FixField }) {
  const own = fixes.filter((f) => f.field === field);
  if (!own.length) return null;
  return (
    <View style={S.note}>
      {own.map((f, i) => (
        <View key={i} style={S.row}>
          <Ionicons name="alert-circle-outline" size={14} color={palette.amber700} />
          <Text style={[S.text, { flex: 1 }]}>{f.fix}</Text>
        </View>
      ))}
    </View>
  );
}

const S = StyleSheet.create({
  box: { marginTop: 10, marginBottom: 6, padding: 12, gap: 6, borderRadius: 14, backgroundColor: palette.amber50, borderWidth: 1, borderColor: palette.amber200 },
  note: { marginTop: -8, marginBottom: 16, gap: 4 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  heading: { fontSize: 13, fontFamily: "Figtree_700Bold", color: palette.amber900 },
  link: { fontSize: 13, fontFamily: "Figtree_700Bold", color: palette.violet600, textDecorationLine: "underline" },
  label: { fontFamily: "Figtree_700Bold" },
  text: { fontSize: 12, lineHeight: 17, fontFamily: "Figtree_500Medium", color: palette.amber900 },
});
