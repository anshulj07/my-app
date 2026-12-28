// components/List/EventsListModal.tsx — "Nearby" page
import React, { useEffect, useMemo, useRef, useState } from "react";
import { money } from "../../lib/currency";
import {
  Animated, Dimensions, FlatList, Image, Modal, PanResponder, Pressable,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "../../constants/theme";

type EventPin = {
  _id: string;
  title: string;
  lat: number;
  lng: number;
  emoji: string;
  kind?: string;
  priceCents?: number | string | null;
  date?: string;
  time?: string;
  bannerUri?: string | null;
  address?: string;
  location?: { city?: string; formattedAddress?: string };
};
type Item = EventPin & { distance: number | null };

const PRICES = ["All", "Free", "Paid"] as const;
// distance steps the user can move through with − and +
const RADII = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 75, 100, 200, 500];
const QUICK_RADII = [5, 10, 25, 50, 100];

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const isPaid = (e: EventPin) => Number(e.priceCents || 0) > 0;
const venue = (e: EventPin) =>
  (e.location?.formattedAddress || e.address || e.location?.city || "").split(",")[0] || "Location not set";

function parseDate(e: EventPin) {
  const d = e.date ? new Date(`${e.date}T${e.time || "00:00"}:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

function EventCard({ item, onPress }: { item: Item; onPress: () => void }) {
  const date = parseDate(item);
  return (
    <Pressable
      style={({ pressed }) => [S.card, pressed && S.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${venue(item)}`}
    >
      <View style={S.media}>
        {item.bannerUri ? (
          <Image source={{ uri: item.bannerUri }} style={StyleSheet.absoluteFill} />
        ) : (
          <LinearGradient colors={[palette.violet400, palette.violet700]} style={[StyleSheet.absoluteFill, S.center]}>
            <Text style={S.bigEmoji}>{item.emoji}</Text>
          </LinearGradient>
        )}
        <LinearGradient colors={["transparent", "rgba(15,23,42,0.75)"]} style={S.shade} />
        {date && (
          <View style={S.dateBadge}>
            <Text style={S.dateDay}>{date.getDate()}</Text>
            <Text style={S.dateMonth}>{date.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}</Text>
          </View>
        )}
        <View style={[S.priceBadge, !isPaid(item) && S.priceFree]}>
          <Text style={[S.priceText, !isPaid(item) && S.priceTextFree]}>
            {isPaid(item) ? money(Number(item.priceCents), (item as any).location?.countryCode || (item as any).countryCode) : "Free"}
          </Text>
        </View>
        <Text style={S.cardTitle} numberOfLines={2}>{item.title}</Text>
      </View>

      <View style={S.cardBody}>
        <View style={S.flex}>
          <View style={S.metaRow}>
            <Ionicons name="location" size={14} color={palette.violet600} />
            <Text style={S.metaStrong} numberOfLines={1}>{venue(item)}</Text>
          </View>
          <Text style={S.metaSub}>
            {[
              date && date.toLocaleDateString("en-IN", { weekday: "short" }),
              date && item.time && date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
              item.distance != null && `${item.distance.toFixed(1)} km away`,
            ].filter(Boolean).join("  ·  ")}
          </Text>
        </View>
        <View style={S.arrow}>
          <Ionicons name="arrow-forward" size={18} color={palette.white} />
        </View>
      </View>
    </Pressable>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[S.chip, active && S.chipActive]}
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[S.chipText, active && S.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function EventsListModal({
  visible, onClose, events, myCity, myLoc, onPinPress,
}: {
  visible: boolean;
  onClose: () => void;
  events: EventPin[];
  myCity: string;
  myLoc: { lat: number; lng: number } | null;
  onPinPress?: (pin: EventPin) => void;
}) {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [price, setPrice] = useState<(typeof PRICES)[number]>("All");
  const [radius, setRadius] = useState(50);

  // Swipe down to close: from the header, or from the list once it is at the top.
  const translateY = useRef(new Animated.Value(0)).current;
  const scrollTop = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!visible) return;
    translateY.setValue(0);
    scrollTop.current = 0;
  }, [visible]);

  const { headerPan, listPan } = useMemo(() => {
    const down = (g: { dx: number; dy: number }) => g.dy > 8 && g.dy > Math.abs(g.dx);
    const drag = {
      onPanResponderMove: (_: unknown, g: { dy: number }) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_: unknown, g: { dy: number; vy: number }) => {
        if (g.dy > 120 || g.vy > 0.8) {
          Animated.timing(translateY, { toValue: Dimensions.get("window").height, duration: 180, useNativeDriver: true })
            .start(() => onCloseRef.current());
        } else {
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminationRequest: () => false,
    };
    return {
      headerPan: PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => down(g), ...drag }),
      listPan: PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => scrollTop.current <= 0 && down(g),
        ...drag,
      }),
    };
  }, []);

  const matches = useMemo<Item[]>(() => {
    const q = search.trim().toLowerCase();
    return events
      .map(e => ({ ...e, distance: myLoc ? distanceKm(myLoc.lat, myLoc.lng, e.lat, e.lng) : null }))
      .filter(e =>
        (price === "All" || (price === "Paid") === isPaid(e)) &&
        (!q || `${e.title} ${e.location?.formattedAddress || e.address || ""}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  }, [events, myLoc, search, price]);

  const countWithin = (km: number) => matches.filter(e => e.distance == null || e.distance <= km).length;
  const items = useMemo(() => matches.filter(e => e.distance == null || e.distance <= radius), [matches, radius]);
  const step = (dir: 1 | -1) => setRadius(r => RADII[Math.min(RADII.length - 1, Math.max(0, RADII.indexOf(r) + dir))]);

  const reset = () => { setSearch(""); setPrice("All"); setRadius(50); };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Animated.View style={[S.screen, { paddingTop: insets.top, transform: [{ translateY }] }]}>
        <StatusBar barStyle="dark-content" />

        <View {...headerPan.panHandlers}>
          <View style={S.grabber} />
          <View style={S.header}>
            <Pressable style={S.backBtn} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={22} color={palette.slate900} />
            </Pressable>
            <View style={S.flex}>
              <Text style={S.title}>Nearby</Text>
              <View style={S.metaRow}>
                <Ionicons name="location" size={12} color={palette.violet600} />
                <Text style={S.city}>{myCity || "Your area"}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={S.flex} {...listPan.panHandlers}>
          <FlatList
            data={items}
            keyExtractor={e => e._id}
            renderItem={({ item }) => <EventCard item={item} onPress={() => onPinPress?.(item)} />}
            contentContainerStyle={[S.list, { paddingBottom: insets.bottom + 24 }]}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={e => { scrollTop.current = e.nativeEvent.contentOffset.y; }}
            keyboardShouldPersistTaps="handled"
            // search and filters scroll away with the list; only the title bar stays
            ListHeaderComponent={
              <View style={S.listHeader}>
                <View style={S.searchBar}>
                  <Ionicons name="search" size={20} color={palette.violet600} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search events or places"
                    placeholderTextColor={palette.slate400}
                    style={S.searchInput}
                    returnKeyType="search"
                  />
                  {!!search && (
                    <Pressable onPress={() => setSearch("")} hitSlop={10} accessibilityLabel="Clear search">
                      <Ionicons name="close-circle" size={20} color={palette.slate400} />
                    </Pressable>
                  )}
                </View>

                <View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.chips}>
                    {PRICES.map(p => <Chip key={p} label={p} active={price === p} onPress={() => setPrice(p)} />)}
                  </ScrollView>
                </View>

                {myLoc ? (
                  <View style={S.distance}>
                    <View style={S.stepRow}>
                      <View style={S.flex}>
                        <Text style={S.total} accessibilityLiveRegion="polite">{items.length} {items.length === 1 ? "event" : "events"}</Text>
                        <Text style={S.totalSub}>within {radius} km of you</Text>
                      </View>
                      <Pressable style={[S.stepBtn, radius === RADII[0] && S.stepOff]} onPress={() => step(-1)} disabled={radius === RADII[0]} accessibilityLabel="Smaller distance">
                        <Ionicons name="remove" size={20} color={palette.violet600} />
                      </Pressable>
                      <Text style={S.km}>{radius} km</Text>
                      <Pressable style={[S.stepBtn, radius === RADII[RADII.length - 1] && S.stepOff]} onPress={() => step(1)} disabled={radius === RADII[RADII.length - 1]} accessibilityLabel="Bigger distance">
                        <Ionicons name="add" size={20} color={palette.violet600} />
                      </Pressable>
                    </View>
                    <View style={S.quickRow}>
                      {QUICK_RADII.map(r => (
                        <Pressable key={r} style={[S.quick, radius === r && S.quickOn]} onPress={() => setRadius(r)} accessibilityState={{ selected: radius === r }}>
                          <Text style={[S.quickKm, radius === r && S.quickTextOn]}>{r} km</Text>
                          <Text style={[S.quickCount, radius === r && S.quickTextOn]}>{countWithin(r)}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : (
                  <Text style={S.noLoc}>{matches.length} events. Turn on location to filter by distance.</Text>
                )}
                {items.length ? <Text style={[S.count, S.sorted]}>Closest first</Text> : null}
              </View>
            }
            ListEmptyComponent={
              <View style={S.empty}>
                <View style={S.emptyIcon}><Ionicons name="compass-outline" size={34} color={palette.violet600} /></View>
                <Text style={S.emptyTitle}>No events found</Text>
                <Text style={S.emptyText}>Try a bigger radius or a different search.</Text>
                <Pressable style={S.resetBtn} onPress={reset}><Text style={S.resetText}>Reset filters</Text></Pressable>
              </View>
            }
          />
        </View>
      </Animated.View>
    </Modal>
  );
}

const shadow = {
  shadowColor: palette.slate900, shadowOpacity: 0.1, shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 }, elevation: 3,
};

const S = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  screen: { flex: 1, backgroundColor: palette.slate50 },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: palette.slate300, alignSelf: "center", marginTop: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: palette.white,
    alignItems: "center", justifyContent: "center", ...shadow,
  },
  title: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 26, color: palette.slate900 },
  city: { fontFamily: "Figtree_500Medium", fontSize: 13, color: palette.slate500 },
  searchBar: {
    flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, paddingHorizontal: 14,
    height: 52, borderRadius: 16, backgroundColor: palette.white, ...shadow,
  },
  searchInput: { flex: 1, fontFamily: "Figtree_500Medium", fontSize: 15, color: palette.slate900 },
  chips: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, alignItems: "center" },
  chip: {
    height: 36, paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center",
    backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200,
  },
  chipActive: { backgroundColor: palette.violet600, borderColor: palette.violet600 },
  chipText: { fontFamily: "Figtree_600SemiBold", fontSize: 13, color: palette.slate700 },
  chipTextActive: { color: palette.white },
  distance: { marginHorizontal: 16, marginBottom: 12, padding: 14, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, gap: 12 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  total: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 20, color: palette.slate900 },
  totalSub: { fontFamily: "Figtree_500Medium", fontSize: 12.5, color: palette.slate500 },
  stepBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  stepOff: { opacity: 0.35 },
  km: { minWidth: 58, textAlign: "center", fontFamily: "Figtree_700Bold", fontSize: 15, color: palette.slate900 },
  quickRow: { flexDirection: "row", gap: 6 },
  quick: { flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: palette.slate200 },
  quickOn: { backgroundColor: palette.violet600, borderColor: palette.violet600 },
  quickKm: { fontFamily: "Figtree_600SemiBold", fontSize: 12, color: palette.slate700 },
  quickCount: { fontFamily: "Figtree_500Medium", fontSize: 11, color: palette.slate500 },
  quickTextOn: { color: palette.white },
  noLoc: { marginHorizontal: 16, marginBottom: 12, fontFamily: "Figtree_500Medium", fontSize: 13, color: palette.slate500 },
  list: { paddingHorizontal: 16, gap: 16 },
  listHeader: { marginHorizontal: -16 },
  sorted: { marginHorizontal: 16 },
  count: { fontFamily: "Figtree_600SemiBold", fontSize: 13, color: palette.slate500 },
  card: { borderRadius: 24, backgroundColor: palette.white, overflow: "hidden", ...shadow },
  media: { height: 180, justifyContent: "flex-end", backgroundColor: palette.slate200 },
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 110 },
  bigEmoji: { fontSize: 56 },
  cardTitle: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 20, color: palette.white, padding: 14 },
  dateBadge: {
    position: "absolute", top: 12, left: 12, width: 48, paddingVertical: 6,
    borderRadius: 14, backgroundColor: palette.white, alignItems: "center",
  },
  dateDay: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 18, color: palette.slate900 },
  dateMonth: { fontFamily: "Figtree_600SemiBold", fontSize: 12, color: palette.violet600 },
  priceBadge: {
    position: "absolute", top: 12, right: 12, paddingHorizontal: 12, height: 30,
    borderRadius: 999, backgroundColor: palette.white, justifyContent: "center",
  },
  priceFree: { backgroundColor: palette.green700 },
  priceText: { fontFamily: "Figtree_700Bold", fontSize: 13, color: palette.slate900 },
  priceTextFree: { color: palette.white },
  cardBody: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaStrong: { flex: 1, fontFamily: "Figtree_600SemiBold", fontSize: 14, color: palette.slate900 },
  metaSub: { fontFamily: "Figtree_500Medium", fontSize: 13, color: palette.slate500, marginTop: 4 },
  arrow: { width: 40, height: 40, borderRadius: 14, backgroundColor: palette.violet600, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", paddingTop: 64, gap: 8 },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 18, color: palette.slate900 },
  emptyText: { fontFamily: "Figtree_500Medium", fontSize: 14, color: palette.slate500 },
  resetBtn: { marginTop: 8, height: 44, paddingHorizontal: 20, borderRadius: 14, backgroundColor: palette.violet600, justifyContent: "center" },
  resetText: { fontFamily: "Figtree_700Bold", fontSize: 14, color: palette.white },
});
