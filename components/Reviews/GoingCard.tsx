// "Who's going" block on the event page: faces, names, spots filled, and a button to the full list.
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { palette } from "../../constants/theme";

const FACES = 5;
const first = (a: any) => String(a?.name || "Guest").split(" ")[0];

function summary(list: any[]) {
  if (list.length === 1) return `${first(list[0])} is going`;
  if (list.length === 2) return `${first(list[0])} and ${first(list[1])} are going`;
  const rest = list.length - 2;
  return `${first(list[0])}, ${first(list[1])} and ${rest} other${rest === 1 ? "" : "s"} are going`;
}

export default function GoingCard({ attendees, capacity, onPress }: { attendees: any[]; capacity?: number; onPress: () => void }) {
  const total = attendees.length;
  const left = capacity ? Math.max(0, capacity - total) : null;

  return (
    <View style={{ marginTop: 28 }}>
      <View style={S.headerRow}>
        <Text style={S.title}>Who's going</Text>
        {total > 0 && (
          <View style={S.countPill}>
            <Ionicons name="people" size={13} color={palette.violet600} />
            <Text style={S.countText}>{total}</Text>
          </View>
        )}
      </View>

      <TouchableOpacity style={S.card} activeOpacity={0.85} onPress={onPress} disabled={total === 0}>
        {total === 0 ? (
          <View style={S.emptyRow}>
            <View style={S.emptyIcon}><Ionicons name="person-add" size={20} color={palette.violet600} /></View>
            <View style={{ flex: 1 }}>
              <Text style={S.names}>No one yet</Text>
              <Text style={S.sub}>Be the first to join this event</Text>
            </View>
          </View>
        ) : (
          <>
            <View style={S.faces}>
              {attendees.slice(0, FACES).map((a, i) => (
                <View key={a.clerkId || i} style={[S.face, i > 0 && { marginLeft: -12 }]}>
                  {a.imageUrl ? (
                    <Image source={{ uri: a.imageUrl }} style={S.img} contentFit="cover" transition={150} />
                  ) : (
                    <View style={[S.img, S.center]}><Text style={S.initial}>{first(a)[0].toUpperCase()}</Text></View>
                  )}
                </View>
              ))}
              {total > FACES && (
                <View style={[S.face, S.more, { marginLeft: -12 }]}>
                  <Text style={S.moreText}>+{total - FACES}</Text>
                </View>
              )}
            </View>
            <Text style={S.names}>{summary(attendees)}</Text>
          </>
        )}

        {!!capacity && (
          <View style={{ marginTop: 14 }}>
            <View style={S.barBg}>
              <View style={[S.barFill, { width: `${Math.min(100, (total / capacity) * 100)}%` }]} />
            </View>
            <View style={[S.headerRow, { marginTop: 8 }]}>
              <Text style={S.sub}>{total} of {capacity} spots filled</Text>
              <Text style={[S.left, left! <= 3 && { color: palette.red600 }]}>{left === 0 ? "Full" : `${left} left`}</Text>
            </View>
          </View>
        )}

        {total > 0 && (
          <View style={S.seeAll}>
            <Text style={S.seeAllText}>See all attendees</Text>
            <Ionicons name="chevron-forward" size={16} color={palette.violet600} />
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const S = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 18, fontFamily: "Outfit_800ExtraBold", color: palette.slate900 },
  countPill: { flexDirection: "row", alignItems: "center", gap: 4, height: 26, paddingHorizontal: 10, borderRadius: 999, backgroundColor: palette.violet50 },
  countText: { fontSize: 12, fontFamily: "Outfit_800ExtraBold", color: palette.violet600 },
  card: { marginTop: 10, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: palette.slate200, backgroundColor: palette.white },
  faces: { flexDirection: "row", marginBottom: 10 },
  face: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: palette.white, backgroundColor: palette.violet100, overflow: "hidden" },
  img: { width: "100%", height: "100%" },
  center: { alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 16, fontFamily: "Outfit_800ExtraBold", color: palette.violet600 },
  more: { alignItems: "center", justifyContent: "center" },
  moreText: { fontSize: 13, fontFamily: "Outfit_800ExtraBold", color: palette.violet600 },
  names: { fontSize: 15, lineHeight: 21, fontFamily: "Outfit_700Bold", color: palette.slate900 },
  sub: { fontSize: 13, fontFamily: "Outfit_500Medium", color: palette.slate500 },
  left: { fontSize: 13, fontFamily: "Outfit_800ExtraBold", color: palette.violet600 },
  barBg: { height: 8, borderRadius: 4, backgroundColor: palette.slate100, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4, backgroundColor: palette.violet600 },
  seeAll: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, marginTop: 14, borderRadius: 14, backgroundColor: palette.violet50 },
  seeAllText: { fontSize: 14, fontFamily: "Outfit_700Bold", color: palette.violet600 },
  emptyRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  emptyIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
});
