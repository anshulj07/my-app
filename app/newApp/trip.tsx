// app/newApp/trip.tsx
import { palette } from "../../constants/theme";
import { money } from "../../lib/currency";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Dimensions, Platform, FlatList,
  StatusBar, RefreshControl, ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { useAuth } from "@clerk/clerk-expo";
import { formatEventDateTime } from "../../lib/dateUtils";
import FilterSheet, { FilterData, countActive, matchesFilters } from "../../components/Filter/FilterSheet";
import LocationSheet from "../../components/Filter/LocationSheet";
import { setChosenPlace, useChosenPlace } from "../../lib/chosenPlace";

function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const { width: SW } = Dimensions.get("window");
const PAD = 20;
const PAGE = 20;
const RADIUS_KM = 50; // Explore only shows events this close to the chosen location
const CARD_W = SW - PAD * 2;

const C = {
  white: palette.white,
  border: palette.slate200,
  ink: palette.slate900,
  ink2: palette.slate700,
  muted: palette.slate500,
  hint: palette.slate400,
  accent: palette.violet600,
};

const CATS: { key: string; icon: string; words?: RegExp }[] = [
  { key: "All", icon: "grid-outline" },
  { key: "Free", icon: "gift-outline" },
  { key: "Paid", icon: "cash-outline" },
  { key: "Recurring", icon: "repeat-outline" },
  { key: "Food", icon: "restaurant-outline", words: /food|dinner|brunch|cafe|coffee/i },
  { key: "Music", icon: "musical-notes-outline", words: /music|jam|concert|karaoke|open mic/i },
  { key: "Fitness", icon: "barbell-outline", words: /fit|yoga|run\b|running|gym|cycl|zumba|marathon/i },
  { key: "Outdoor", icon: "trail-sign-outline", words: /trek|hike|camp|walk|ride/i },
  { key: "Tech", icon: "laptop-outline", words: /tech|startup|code|hack|developer/i },
];

const SORTS = [
  { key: "soon", label: "Soonest" },
  { key: "near", label: "Nearest" },
  { key: "popular", label: "Popular" },
] as const;
type Sort = (typeof SORTS)[number]["key"];

export type TripEvent = {
  _id: string;
  title: string;
  emoji?: string;
  bannerUri?: string;
  kind?: string;
  priceCents?: number;
  date?: string;
  time?: string;
  description?: string;
  location?: {
    lat?: number | null;
    lng?: number | null;
    city?: string;
    admin1?: string;
    formattedAddress?: string;
    address?: string;
    countryName?: string;
    countryCode?: string;
  };
  creatorName?: string;
  creatorClerkId?: string;
  distanceKm?: number;
  isRecurring?: boolean | string;
  attendees?: any[];
  tags?: string[];
};

async function apiFetch(url: string, opts: any) {
  return fetch(url, { ...opts, headers: { ...opts.headers, "ngrok-skip-browser-warning": "1" } });
}

const isRecurringEv = (e: TripEvent) => e.isRecurring === true || String(e.isRecurring) === "true" || e.kind === "recurring";
const goingOf = (e: TripEvent) => e.attendees?.length || 0;
const priceOf = (e: TripEvent) => (e.kind === "paid" ? money(e.priceCents, e.location?.countryCode) : "Free");
const imageOf = (e: any): string => e.bannerUri || e.bannerImage || e.banner || "";
const venueOf = (e: TripEvent) =>
  (e.location?.formattedAddress || e.location?.address || e.location?.city || "").split(",")[0].trim();
const distanceText = (km?: number) =>
  km === undefined ? "" : km < 1 ? "< 1 km" : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
const startOf = (e: TripEvent) => {
  const t = e.date ? new Date(`${e.date.slice(0, 10)}T${/^\d{2}:\d{2}/.test(e.time || "") ? e.time!.slice(0, 5) : "00:00"}:00`).getTime() : NaN;
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
};

function Banner({ ev, emojiSize }: { ev: TripEvent; emojiSize: number }) {
  const uri = imageOf(ev);
  return uri
    ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
    : <Text style={{ fontSize: emojiSize }}>{ev.emoji || "📍"}</Text>;
}

function DateBadge({ ev }: { ev: TripEvent }) {
  const t = startOf(ev);
  if (t === Number.MAX_SAFE_INTEGER) return null;
  const d = new Date(t);
  return (
    <View style={S.dateBadge}>
      <Text style={S.dateDay}>{d.getDate()}</Text>
      <Text style={S.dateMonth}>{d.toLocaleString("en-US", { month: "short" }).toUpperCase()}</Text>
    </View>
  );
}

function Faces({ ev, light }: { ev: TripEvent; light?: boolean }) {
  const total = goingOf(ev);
  if (!total) return null;
  return (
    <View style={S.faces}>
      {ev.attendees!.filter((a) => a.imageUrl).slice(0, 3).map((a, i) => (
        <Image key={a.clerkId || i} source={{ uri: a.imageUrl }} style={[S.face, i > 0 && { marginLeft: -8 }]} />
      ))}
      <Text style={[S.goingText, light && { color: C.white }]}>{total} going</Text>
    </View>
  );
}

function FeaturedCard({ ev, onPress }: { ev: TripEvent; onPress: () => void }) {
  return (
    <TouchableOpacity style={S.featured} onPress={onPress} activeOpacity={0.92} accessibilityLabel={ev.title}>
      <Banner ev={ev} emojiSize={64} />
      <LinearGradient colors={["transparent", "rgba(15,23,42,0.35)", "rgba(15,23,42,0.92)"]} style={StyleSheet.absoluteFill} />
      <DateBadge ev={ev} />
      <View style={S.featuredPrice}><Text style={S.featuredPriceTxt}>{priceOf(ev)}</Text></View>
      <View style={S.featuredBody}>
        <Text style={S.featuredTitle} numberOfLines={2}>{ev.title}</Text>
        <Text style={S.featuredMeta} numberOfLines={1}>
          {[venueOf(ev), distanceText(ev.distanceKm)].filter(Boolean).join(" · ")}
        </Text>
        <View style={{ marginTop: 10 }}><Faces ev={ev} light /></View>
      </View>
    </TouchableOpacity>
  );
}

function TileCard({ ev, onPress }: { ev: TripEvent; onPress: () => void }) {
  return (
    <TouchableOpacity style={S.tile} onPress={onPress} activeOpacity={0.88}>
      <View style={S.tileImg}>
        <Banner ev={ev} emojiSize={34} />
        <DateBadge ev={ev} />
      </View>
      <View style={{ padding: 12 }}>
        <Text style={S.cardTitle} numberOfLines={1}>{ev.title}</Text>
        <Text style={S.cardMeta} numberOfLines={1}>
          {[venueOf(ev), distanceText(ev.distanceKm)].filter(Boolean).join(" · ")}
        </Text>
        <Text style={S.cardPrice}>{priceOf(ev)}</Text>
      </View>
    </TouchableOpacity>
  );
}

function RowCard({ ev, onPress }: { ev: TripEvent; onPress: () => void }) {
  return (
    <TouchableOpacity style={S.rowCard} onPress={onPress} activeOpacity={0.88}>
      <View style={S.rowImg}><Banner ev={ev} emojiSize={30} /></View>
      <View style={{ flex: 1 }}>
        <Text style={S.rowDate} numberOfLines={1}>{formatEventDateTime(ev.date, ev.time) || "Upcoming"}</Text>
        <Text style={S.cardTitle} numberOfLines={2}>{ev.title}</Text>
        <Text style={S.cardMeta} numberOfLines={1}>
          {[venueOf(ev), distanceText(ev.distanceKm)].filter(Boolean).join(" · ")}
        </Text>
        <View style={S.rowFooter}>
          <Faces ev={ev} />
          <Text style={S.cardPrice}>{priceOf(ev)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function Rail({ title, sub, data, onOpen, onSeeAll }: {
  title: string; sub: string; data: TripEvent[]; onOpen: (e: TripEvent) => void; onSeeAll?: () => void;
}) {
  if (!data.length) return null;
  return (
    <View style={{ marginTop: 26 }}>
      <View style={S.sectionHead}>
        <View style={{ flex: 1 }}>
          <Text style={S.sectionTitle}>{title}</Text>
          <Text style={S.sectionSub}>{sub}</Text>
        </View>
        {onSeeAll && (
          <TouchableOpacity onPress={onSeeAll} hitSlop={12}><Text style={S.seeAll}>See all</Text></TouchableOpacity>
        )}
      </View>
      <FlatList
        horizontal
        data={data}
        keyExtractor={(e) => e._id}
        renderItem={({ item }) => <TileCard ev={item} onPress={() => onOpen(item)} />}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: PAD, gap: 12, paddingBottom: 4 }}
      />
    </View>
  );
}

// ── Main ───────────────────────────────────────────────────────
export default function TripScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [events, setEvents] = useState<TripEvent[]>([]);
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("All");
  const [sort, setSort] = useState<Sort>("soon");
  const [city, setCity] = useState("Nearby");
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterData | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const place = useChosenPlace(); // shared with Home
  const [showLocation, setShowLocation] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [page, setPage] = useState(0); // featured carousel dot
  const listRef = useRef<FlatList<TripEvent>>(null);
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string;

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        setUserCoords({ lat: cur.coords.latitude, lng: cur.coords.longitude });
        const rev = await Location.reverseGeocodeAsync({ latitude: cur.coords.latitude, longitude: cur.coords.longitude });
        const c = (rev?.[0]?.city || rev?.[0]?.district || rev?.[0]?.subregion || "").trim();
        if (c) setCity(c);
      } catch { }
    })();
  }, []);

  const headers = useMemo(() => ({
    "Content-Type": "application/json",
    ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
  }), [EVENT_API_KEY]);

  const load = useCallback(async () => {
    if (!API_BASE) return;
    setLoading(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/events/get-events?limit=200&includePausedFor=${userId || ""}`, { method: "GET", headers });
      const json = await res.json().catch(() => ({}));
      setEvents(Array.isArray(json?.events) ? json.events : []);
    } catch { setEvents([]); }
    finally { setLoading(false); setRefreshing(false); }
  }, [API_BASE, headers, userId]);

  useEffect(() => { load(); }, [load]);
  const onRefresh = useCallback(() => { setRefreshing(true); setLimit(PAGE); load(); }, [load]);

  const center = place || userCoords;
  const areaName = place?.name || (city === "Nearby" ? "" : city);

  // Visible events around the chosen location, with distance attached.
  const live = useMemo(() => events
    .filter(e => {
      const st = String((e as any).status || "active").toLowerCase();
      return st === "active" || st === "live" || (st === "paused" && e.creatorClerkId === userId);
    })
    .map(e => {
      const lat = Number(e.location?.lat);
      const lng = Number(e.location?.lng);
      const distanceKm = center && isFinite(lat) && isFinite(lng)
        ? getDistance(center.lat, center.lng, lat, lng) : undefined;
      return { ...e, distanceKm };
    })
    // with no location at all (permission denied) there is nothing to filter by
    .filter(e => !center || (e.distanceKm !== undefined && e.distanceKm <= RADIUS_KM)), [events, center, userId]);

  const matchesCat = useCallback((e: TripEvent, key: string) => {
    if (key === "All") return true;
    if (key === "Free") return e.kind !== "paid";
    if (key === "Paid") return e.kind === "paid";
    if (key === "Recurring") return isRecurringEv(e);
    const words = CATS.find(c => c.key === key)?.words;
    return !!words && words.test(`${e.title} ${(e.tags || []).join(" ")}`);
  }, []);

  // Only offer categories that have at least one event.
  const cats = useMemo(() => CATS.filter(c => c.key === "All" || live.some(e => matchesCat(e, c.key))), [live, matchesCat]);

  // Category + search, before the filter sheet is applied.
  const searched = useMemo(() => {
    let list = live.filter(e => matchesCat(e, cat));

    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter(e => [
        e.title, e.description, e.creatorName, e.kind,
        e.location?.city, e.location?.address, e.location?.formattedAddress,
        e.location?.admin1, e.location?.countryName, e.location?.countryCode,
      ].some(v => (v ?? "").toLowerCase().includes(q)));
    }

    return list;
  }, [live, cat, search, matchesCat]);

  const filtered = useMemo(() => {
    const list = filters ? searched.filter(e => matchesFilters(e, filters)) : searched;
    const by: Record<Sort, (a: TripEvent, b: TripEvent) => number> = {
      soon: (a, b) => startOf(a) - startOf(b),
      near: (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
      popular: (a, b) => goingOf(b) - goingOf(a),
    };
    return [...list].sort(by[sort]);
  }, [searched, filters, sort]);

  useEffect(() => { setLimit(PAGE); }, [search, cat, filters, sort]);

  const browsing = !search.trim() && cat === "All" && !filters;

  const nearby = useMemo(() => [...live]
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
    .slice(0, 10), [live]);
  // Most joined events.
  const featured = useMemo(() => [...live].sort((a, b) => goingOf(b) - goingOf(a)).slice(0, 5), [live]);
  const thisWeek = useMemo(() => {
    const now = Date.now();
    return live.filter(e => startOf(e) >= now && startOf(e) <= now + 7 * 864e5)
      .sort((a, b) => startOf(a) - startOf(b)).slice(0, 10);
  }, [live]);
  const recurring = useMemo(() => live.filter(isRecurringEv).slice(0, 10), [live]);

  const TOP = Math.max(insets.top, Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0) + 8;
  const reset = () => { setSearch(""); setCat("All"); setFilters(null); };

  const openSheet = (ev: TripEvent) => {
    router.push({
      pathname: "/newApp/event-detail",
      params: {
        eventId: ev._id,
        title: ev.title,
        emoji: ev.emoji,
        bannerUri: ev.bannerUri || (ev as any).bannerImage || (ev as any).banner || "",
        date: ev.date || "",
        time: ev.time || "",
        formattedAddress: ev.location?.formattedAddress || ev.location?.address || "",
        creatorName: (ev as any).creatorName || "",
        creatorAvatar: (ev as any).creatorAvatar || "",
        kind: ev.kind || "event",
        priceCents: String((ev as any).priceCents ?? 0),
        joinPolicy: (ev as any).joinPolicy || "anyone_can_join",
        isRecurring: String(ev.isRecurring === true),
        eventStr: JSON.stringify(ev)
      }
    });
  };

  const seeNearest = () => {
    setSort("near");
    if (filtered.length) listRef.current?.scrollToIndex({ index: 0, viewOffset: 110 });
  };

  const listHeader = (
    <View>
      <View style={S.searchRow}>
        <View style={S.searchShell}>
          <Ionicons name="search-outline" size={18} color={C.hint} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search events, places, hosts"
            placeholderTextColor={C.hint}
            style={S.searchInput}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")} hitSlop={12} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={C.hint} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={[S.filterBtn, !!filters && { backgroundColor: C.accent }]} onPress={() => setShowFilters(true)} accessibilityLabel="Filters">
          <Ionicons name="options-outline" size={20} color={filters ? C.white : C.accent} />
          {!!filters && <View style={S.filterCount}><Text style={S.filterCountTxt}>{countActive(filters)}</Text></View>}
        </TouchableOpacity>
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.catScroll}>
          {cats.map(c => {
            const active = cat === c.key;
            return (
              <TouchableOpacity key={c.key} style={[S.catItem, active && S.catItemActive]} onPress={() => setCat(c.key)}>
                <Ionicons name={c.icon as any} size={15} color={active ? C.white : C.accent} />
                <Text style={[S.catLabel, active && { color: C.white }]}>{c.key}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {browsing && featured.length > 0 && (
        <View style={{ marginTop: 18 }}>
          <FlatList
            horizontal
            data={featured}
            keyExtractor={(e) => e._id}
            renderItem={({ item }) => <FeaturedCard ev={item} onPress={() => openSheet(item)} />}
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_W + 12}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: PAD, gap: 12 }}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (CARD_W + 12)))}
          />
          <View style={S.dots}>
            {featured.map((e, i) => <View key={e._id} style={[S.dot, i === page && S.dotOn]} />)}
          </View>
        </View>
      )}

      {browsing && (
        <>
          <Rail title={place ? `In ${place.name}` : "Near you"} sub={areaName ? `Around ${areaName}` : "Closest events"} data={nearby} onOpen={openSheet} onSeeAll={seeNearest} />
          <Rail title="This week" sub="Happening in the next 7 days" data={thisWeek} onOpen={openSheet} />
          <Rail title="Recurring" sub="Join any week" data={recurring} onOpen={openSheet} />
        </>
      )}

      <View style={[S.sectionHead, { marginTop: 26 }]}>
        <View style={{ flex: 1 }}>
          <Text style={S.sectionTitle}>{browsing ? "All events" : "Results"}</Text>
          <Text style={S.sectionSub}>{filtered.length} event{filtered.length === 1 ? "" : "s"}</Text>
        </View>
        {!browsing && (
          <TouchableOpacity onPress={reset} hitSlop={12}><Text style={S.seeAll}>Clear</Text></TouchableOpacity>
        )}
      </View>
      <View style={S.sortRow}>
        {SORTS.map(o => (
          <TouchableOpacity key={o.key} style={[S.sortChip, sort === o.key && S.sortChipOn]} onPress={() => setSort(o.key)}>
            <Text style={[S.sortTxt, sort === o.key && { color: C.accent }]}>{o.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <View style={S.screen}>
      <LinearGradient colors={[palette.violet100, palette.white, palette.white]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      <StatusBar barStyle="dark-content" />

      <View style={[S.header, { paddingTop: TOP }]}>
        <View style={{ flex: 1 }}>
          <TouchableOpacity style={S.locRow} onPress={() => setShowLocation(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Change location">
            <Ionicons name="location" size={13} color={C.accent} />
            <Text style={S.locTxt}>{areaName || "Near you"}</Text>
            <Ionicons name="chevron-down" size={13} color={C.accent} />
          </TouchableOpacity>
          <Text style={S.headerTitle}>Explore</Text>
        </View>
      </View>

      <LocationSheet
        visible={showLocation}
        onClose={() => setShowLocation(false)}
        onPick={(p) => { setChosenPlace(p); setLimit(PAGE); setPage(0); }}
      />

      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        initialFilters={filters}
        countFor={(draft) => searched.filter(e => matchesFilters(e, draft)).length}
        onApply={setFilters}
      />

      {loading && !refreshing && live.length === 0 ? (
        <View style={S.center}>
          <ActivityIndicator size="large" color={C.accent} />
          <Text style={S.sectionSub}>Finding events…</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={filtered.slice(0, limit)}
          keyExtractor={(e) => e._id}
          renderItem={({ item }) => <RowCard ev={item} onPress={() => openSheet(item)} />}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <View style={S.center}>
              <Ionicons name="search-outline" size={44} color={C.hint} />
              <Text style={S.sectionTitle}>No events found</Text>
              <Text style={S.sectionSub}>{browsing && areaName ? `Nothing within ${RADIUS_KM} km of ${areaName} yet.` : "Try another search or filter."}</Text>
              {browsing && (
                <TouchableOpacity onPress={() => setShowLocation(true)} style={S.clearBtn}><Text style={S.clearTxt}>Change location</Text></TouchableOpacity>
              )}
              {!browsing && (
                <TouchableOpacity onPress={reset} style={S.clearBtn}><Text style={S.clearTxt}>Clear filters</Text></TouchableOpacity>
              )}
            </View>
          }
          ListFooterComponent={filtered.length > limit ? <ActivityIndicator color={C.accent} style={{ marginVertical: 16 }} /> : undefined}
          onEndReached={() => setLimit(n => (n < filtered.length ? n + PAGE : n))}
          onEndReachedThreshold={0.4}
          onScrollToIndexFailed={({ averageItemLength, index }) =>
            listRef.current?.scrollToOffset({ offset: averageItemLength * index })}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.accent} />}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 110 }}
        />
      )}
    </View>
  );
}

const shadow = { shadowColor: palette.black, shadowOpacity: 0.06, shadowRadius: 10, elevation: 2 };

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: PAD },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  locTxt: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.accent },
  headerTitle: { fontSize: 30, fontFamily: "Figtree_700Bold", color: C.ink, letterSpacing: -0.5 },
  searchRow: { flexDirection: "row", gap: 10, paddingHorizontal: PAD, marginTop: 10 },
  searchShell: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 10, height: 50, paddingHorizontal: 14,
    borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, ...shadow,
  },
  searchInput: { flex: 1, padding: 0, fontSize: 14, fontFamily: "Figtree_500Medium", color: C.ink },
  filterBtn: { width: 50, height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: C.white, borderWidth: 1, borderColor: C.border, ...shadow },
  filterCount: { position: "absolute", top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: palette.green700 },
  filterCountTxt: { fontSize: 10, fontFamily: "Figtree_700Bold", color: palette.white },
  catScroll: { paddingHorizontal: PAD, gap: 8, paddingVertical: 12 },
  catItem: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.white, borderWidth: 1, borderColor: C.border },
  catItemActive: { backgroundColor: C.accent, borderColor: C.accent },
  catLabel: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.ink2 },

  featured: { width: CARD_W, height: 260, borderRadius: 26, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: palette.violet200 },
  featuredPrice: { position: "absolute", top: 14, right: 14, height: 32, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: C.accent },
  featuredPriceTxt: { fontSize: 13, fontFamily: "Figtree_700Bold", color: C.white },
  featuredBody: { position: "absolute", left: 16, right: 16, bottom: 16 },
  featuredTitle: { fontSize: 22, lineHeight: 27, fontFamily: "Figtree_700Bold", color: C.white },
  featuredMeta: { marginTop: 4, fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate200 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.violet200 },
  dotOn: { width: 18, backgroundColor: C.accent },

  dateBadge: { position: "absolute", top: 10, left: 10, minWidth: 44, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, alignItems: "center", backgroundColor: C.white },
  dateDay: { fontSize: 17, lineHeight: 20, fontFamily: "Figtree_700Bold", color: C.ink },
  dateMonth: { fontSize: 10, fontFamily: "Figtree_700Bold", color: C.accent },
  faces: { flexDirection: "row", alignItems: "center" },
  face: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.white, backgroundColor: palette.violet100 },
  goingText: { marginLeft: 6, fontSize: 12, fontFamily: "Figtree_600SemiBold", color: C.muted },

  sectionHead: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: PAD, marginBottom: 12 },
  sectionTitle: { fontSize: 20, fontFamily: "Figtree_700Bold", color: C.ink, letterSpacing: -0.3 },
  sectionSub: { marginTop: 2, fontSize: 12, fontFamily: "Figtree_500Medium", color: C.muted },
  seeAll: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.accent },
  tile: { width: SW * 0.56, borderRadius: 20, overflow: "hidden", backgroundColor: C.white, borderWidth: 1, borderColor: C.border },
  tileImg: { height: 126, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: palette.violet100 },
  cardTitle: { fontSize: 15, fontFamily: "Figtree_700Bold", color: C.ink },
  cardMeta: { marginTop: 3, fontSize: 12, fontFamily: "Figtree_500Medium", color: C.muted },
  cardPrice: { marginTop: 6, fontSize: 14, fontFamily: "Figtree_700Bold", color: C.accent },

  sortRow: { flexDirection: "row", gap: 8, paddingHorizontal: PAD, marginBottom: 6 },
  sortChip: { height: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: palette.slate100 },
  sortChipOn: { backgroundColor: palette.violet100 },
  sortTxt: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: C.ink2 },
  rowCard: { flexDirection: "row", gap: 12, marginHorizontal: PAD, marginTop: 10, padding: 10, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.border },
  rowImg: { width: 96, minHeight: 108, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: palette.violet100 },
  rowDate: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: C.accent, marginBottom: 2 },
  rowFooter: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: "auto" },

  center: { alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: PAD, paddingTop: 60 },
  clearBtn: { marginTop: 8, height: 46, paddingHorizontal: 24, borderRadius: 14, justifyContent: "center", backgroundColor: C.accent },
  clearTxt: { fontSize: 14, fontFamily: "Figtree_700Bold", color: C.white },
});
