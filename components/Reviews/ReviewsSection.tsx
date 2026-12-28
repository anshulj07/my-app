// Rating summary, 3 review previews, and a full "all reviews" sheet with star filters.
import React, { useState } from "react";
import { FlatList, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "../../constants/theme";
import { timeAgo } from "./timeAgo";

const PREVIEW = 3;
const STARS = [5, 4, 3, 2, 1];

function Stars({ value, size = 13 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 2 }} accessibilityLabel={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Ionicons key={s} name={s <= Math.round(value) ? "star" : "star-outline"} size={size} color={palette.amber500} />
      ))}
    </View>
  );
}

function ReviewCard({ r, clamp }: { r: any; clamp?: boolean }) {
  const name: string = r.userName || "Guest";
  return (
    <View style={S.card}>
      <View style={S.row}>
        {r.userAvatar ? (
          <Image source={{ uri: r.userAvatar }} style={S.avatar} contentFit="cover" transition={150} />
        ) : (
          <View style={[S.avatar, S.initialBox]}><Text style={S.initial}>{name[0]?.toUpperCase()}</Text></View>
        )}
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={S.name} numberOfLines={1}>{name}</Text>
          <Text style={S.time}>{timeAgo(r.createdAt)}</Text>
        </View>
        <Stars value={r.rating || 0} />
      </View>
      {!!r.comment && <Text style={S.comment} numberOfLines={clamp ? 3 : undefined}>{r.comment}</Text>}
    </View>
  );
}

export default function ReviewsSection({ reviews, loading, onWrite }: { reviews: any[]; loading: boolean; onWrite?: () => void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(0); // 0 = all

  const total = reviews.length;
  const avg = total ? reviews.reduce((n, r) => n + (r.rating || 0), 0) / total : 0;
  const countOf = (s: number) => reviews.filter((r) => Math.round(r.rating || 0) === s).length;
  const list = filter ? reviews.filter((r) => Math.round(r.rating || 0) === filter) : reviews;

  const summary = (
    <View style={S.summary}>
      <View style={{ alignItems: "center", width: 92 }}>
        <Text style={S.avg}>{avg.toFixed(1)}</Text>
        <Stars value={avg} />
        <Text style={S.time}>{total} review{total === 1 ? "" : "s"}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {STARS.map((s) => (
          <View key={s} style={[S.row, { gap: 8 }]}>
            <Text style={S.barLabel}>{s}</Text>
            <View style={S.barBg}><View style={[S.barFill, { width: `${total ? (countOf(s) / total) * 100 : 0}%` }]} /></View>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View style={{ marginTop: 28 }}>
      <View style={[S.row, { justifyContent: "space-between", marginBottom: 12 }]}>
        <Text style={S.title}>Ratings & reviews</Text>
        {onWrite && (
          <TouchableOpacity style={S.writeBtn} onPress={onWrite}>
            <Ionicons name="create-outline" size={16} color={palette.violet600} />
            <Text style={S.writeText}>Write</Text>
          </TouchableOpacity>
        )}
      </View>

      {total === 0 ? (
        <Text style={S.empty}>{loading ? "Loading..." : onWrite ? "No reviews yet. Be the first to write one." : "No reviews yet."}</Text>
      ) : (
        <>
          {summary}
          {reviews.slice(0, PREVIEW).map((r, i) => <ReviewCard key={i} r={r} clamp />)}
          <TouchableOpacity style={S.allBtn} onPress={() => { setFilter(0); setOpen(true); }}>
            <Text style={S.allText}>{total > PREVIEW ? `View all ${total} reviews` : "View full reviews"}</Text>
            <Ionicons name="chevron-forward" size={16} color={palette.violet600} />
          </TouchableOpacity>
        </>
      )}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <View style={[S.page, { paddingTop: insets.top + 8 }]}>
          <View style={[S.row, S.pageHeader]}>
            <TouchableOpacity style={S.back} onPress={() => setOpen(false)} accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={22} color={palette.slate900} />
            </TouchableOpacity>
            <Text style={S.title}>All reviews</Text>
          </View>
          <FlatList
            data={list}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item }) => <ReviewCard r={item} />}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}
            ListHeaderComponent={
              <>
                {summary}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                  {[0, ...STARS].map((s) => (
                    <TouchableOpacity key={s} style={[S.chip, filter === s && S.chipOn]} onPress={() => setFilter(s)}>
                      <Text style={[S.chipText, filter === s && { color: palette.white }]}>
                        {s ? `${s} ★ (${countOf(s)})` : "All"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            }
            ListEmptyComponent={<Text style={[S.empty, { marginTop: 24, textAlign: "center" }]}>No {filter}-star reviews.</Text>}
          />
        </View>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  title: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  writeBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 12, backgroundColor: palette.violet50 },
  writeText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  empty: { fontSize: 14, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  summary: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16, borderRadius: 20, backgroundColor: palette.slate50 },
  avg: { fontSize: 38, lineHeight: 44, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  barLabel: { width: 10, fontSize: 11, fontFamily: "Figtree_600SemiBold", color: palette.slate500 },
  barBg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: palette.slate200, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: palette.amber500 },
  card: { marginTop: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: palette.slate200, backgroundColor: palette.white },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.slate100 },
  initialBox: { alignItems: "center", justifyContent: "center", backgroundColor: palette.violet100 },
  initial: { fontSize: 16, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  name: { fontSize: 15, fontFamily: "Figtree_600SemiBold", color: palette.slate900 },
  time: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500, marginTop: 2 },
  comment: { marginTop: 10, fontSize: 14, lineHeight: 21, fontFamily: "Figtree_400Regular", color: palette.slate700 },
  allBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 48, marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: palette.violet600 },
  allText: { fontSize: 14, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  page: { flex: 1, backgroundColor: palette.white },
  pageHeader: { gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: palette.slate100, marginTop: 8 },
  chipOn: { backgroundColor: palette.violet600 },
  chipText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.slate700 },
});
