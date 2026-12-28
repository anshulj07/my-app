// app/newApp/home.tsx
import { palette } from "../../constants/theme";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  TouchableOpacity, Text, StyleSheet, Platform,
  Modal, View, Pressable, Alert, ActivityIndicator
} from "react-native";
import * as Location from "expo-location";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, useNavigation } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@clerk/clerk-expo";

import MapView from "../../components/Map/MapView";
import { setChosenPlace, useChosenPlace } from "../../lib/chosenPlace";
import type { EventPin } from "../../components/Map/MapView";
import EventPinSheet from "../../components/Map/EventPinSheet";
import type { ListingKind } from "../../components/AddEventModal/types";
import MapSearchHeader from "../../components/SearchHeaderHomeScreen/MapSearchHeader";
import ModalizeEventSheet from "../../components/AddEventModal/AddEvent";
import EventsListModal from "../../components/List/EventsListModal";
import EditEventModal from "../../components/EditEventModal/EditEvent";
import EditRecurringModal, { type RecurringEvent } from "../../components/EditRecurringModal/EditRecurring";

// ─── Design tokens ───────────────────────────────────────────────────────────
const C = {
  bg: palette.slate950,
  card: palette.slate900,
  cardBorder: palette.slate800,
  glass: "rgba(255,255,255,0.06)",
  glassBorder: "rgba(255,255,255,0.10)",
  inputBg: palette.slate900,
  inputBorder: palette.slate800,
  ink: palette.slate100,
  muted: palette.slate500,
  hint: palette.slate700,

  // Green accent
  green: palette.green700,
  greenDim: "rgba(21,128,61,0.12)",
  greenGlow: "rgba(21,128,61,0.25)",
  greenText: palette.green700,

  // Purple accent (Standardized to Indigo)
  purple: palette.violet600,
  purpleDim: palette.violet50,
  purpleGlow: "rgba(124,58,237,0.15)",
  purpleText: palette.violet600,


  // Amber for chat
  amber: palette.amber500,
  amberDim: "rgba(245,158,11,0.12)",

  white: palette.white,
  overlay: "rgba(0,0,0,0.75)",
};

// ─── Helpers (unchanged) ──────────────────────────────────────────────────────
function toNumber(v: any): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function normalizeEvent(e: any): EventPin | null {
  const lat = toNumber(e?.location?.lat ?? e?.lat);
  const lng = toNumber(e?.location?.lng ?? e?.lng);
  if (lat == null || lng == null) return null;
  const rawId = e?._id ?? e?.id ?? e?.eventId ?? "";
  const _id =
    typeof rawId === "string" && rawId.trim() ? rawId.trim()
      : rawId && typeof rawId === "object" && (rawId.$oid || rawId.oid)
        ? String(rawId.$oid || rawId.oid)
        : `${lat}:${lng}:${String(e?.title ?? "")}`;

  return {
    ...(e || {}),
    _id,
    title: e?.title ?? "",
    description: e?.description ?? "",
    lat, lng,
    emoji: e?.emoji ?? "📍",
    bannerImage: e?.bannerImage ?? null,
    bannerUri: e?.bannerUri ?? null,
    when: [e?.date, e?.time].filter(Boolean).join(" · "),
    address: e?.location?.formattedAddress ?? e?.location?.address ?? e?.address ?? "",
    status: e?.status ?? "active",
    // ✅ Needed for live pin detection in map
    startsAt: e?.startsAt ?? null,
    date: e?.date ?? null,
    time: e?.time ?? null,
    endsAt: e?.endsAt ?? null,
    endDate: e?.endDate ?? null,
    endTime: e?.endTime ?? null,
  };
}

type EditEventValue = React.ComponentProps<typeof EditEventModal>["event"];

function toEditableEvent(pin: EventPin): NonNullable<EditEventValue> {
  const loc = ((pin as any)?.location || {}) as any;
  return {
    ...(pin as any),
    location: {
      ...loc,
      lat: loc?.lat ?? pin.lat, lng: loc?.lng ?? pin.lng,
      formattedAddress: loc?.formattedAddress ?? loc?.address ?? (pin as any)?.address ?? "",
      address: loc?.address ?? (pin as any)?.address ?? "",
      placeId: loc?.placeId ?? "",
      city: loc?.city ?? (pin as any)?.city ?? "",
      admin1Code: loc?.admin1Code ?? loc?.stateCode ?? loc?.state ?? "",
      admin1: loc?.admin1 ?? loc?.region ?? loc?.state ?? "",
      countryCode: loc?.countryCode ?? loc?.country ?? "",
      country: loc?.country ?? "",
    },
  } as NonNullable<EditEventValue>;
}

function PickerOption({ onPress, icon, title, subtitle }: { onPress: () => void; icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; subtitle: string }) {
  return (
    <TouchableOpacity style={P.option} activeOpacity={0.8} onPress={onPress} accessibilityRole="button">
      <View style={P.iconWrap}>
        <Ionicons name={icon} size={24} color={palette.white} />
      </View>
      <View style={P.optionBody}>
        <Text style={P.optionTitle}>{title}</Text>
        <Text style={P.optionSub}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.slate400} />
    </TouchableOpacity>
  );
}


// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function Home() {
  const { userId } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();
  const lastTabPressRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [showList, setShowList] = useState(false);
  const [defaultKind, setDefaultKind] = useState<ListingKind>("event_free");
  const [defaultIsRecurring, setDefaultIsRecurring] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  const [events, setEvents] = useState<EventPin[]>([]);
  const [myLoc, setMyLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [myCity, setMyCity] = useState("");
  // a place chosen here or in Explore wins over the phone's own location
  const place = useChosenPlace();
  const center = useMemo(() => (place ? { lat: place.lat, lng: place.lng } : myLoc), [place, myLoc]);
  const [locStatus, setLocStatus] = useState<"unknown" | "granted" | "denied">("unknown");
  // ✅ Don't render map until we have a real location OR permission is denied
  const [locReady, setLocReady] = useState(false);
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editEvent, setEditEvent] = useState<EditEventValue>(null);

  // ✅ Recurring edit modal
  const [editRecurringOpen, setEditRecurringOpen] = useState(false);
  const [editRecurringEvent, setEditRecurringEvent] = useState<RecurringEvent | null>(null);

  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [mapStackOpen, setMapStackOpen] = useState(false);

  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  // ✅ FIX: Use refs for location so loadEvents doesn't recreate on every GPS update
  const myLocRef = useRef<{ lat: number; lng: number } | null>(null);
  // Real GPS fix only. myLoc also changes when the user picks a searched place.
  const [gpsLoc, setGpsLoc] = useState<{ lat: number; lng: number } | null>(null);
  // ✅ FIX: In-flight guard — prevents duplicate concurrent fetches
  const isFetchingRef = useRef(false);
  // ✅ Delta sync: track last successful fetch time
  const lastFetchRef = useRef<number>(0);

  // Keep ref in sync with state
  useEffect(() => {
    myLocRef.current = myLoc;
  }, [myLoc]);

  // ✅ FIX: loadEvents no longer depends on myLoc — reads from ref instead
  // This prevents the polling useEffect from restarting on every GPS update
  const loadEvents = useCallback(async (customLat?: number, customLng?: number) => {
    if (!API_BASE) return [];
    // ✅ Skip if a fetch is already in flight
    if (isFetchingRef.current) return [];

    const loc = myLocRef.current;
    const lat = customLat ?? loc?.lat;
    const lng = customLng ?? loc?.lng;

    const baseQuery = `?limit=300&includePausedFor=${userId || ""}&_t=${Date.now()}`;

    isFetchingRef.current = true;
    try {
      const res = await fetch(`${API_BASE.replace(/\/$/, "")}/api/events/get-events${baseQuery}`, {
        headers: {
          ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
          "ngrok-skip-browser-warning": "1",
          "Cache-Control": "no-cache",
        },
      });

      let dbEvents: EventPin[] = [];
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        dbEvents = (Array.isArray(json?.events) ? json.events : [])
          .map(normalizeEvent)
          .filter((ev: any) => {
            if (!ev) return false;
            const st = String(ev.status || "active").toLowerCase();
            const isMine = userId && String(ev.creatorClerkId) === userId;
            return st === "active" || st === "live" || (st === "paused" && isMine);
          }) as EventPin[];
        setEvents(dbEvents);
        setInitialLoadDone(true);
        lastFetchRef.current = Date.now();
      }

      return dbEvents;
    } catch {
      return [];
    } finally {
      isFetchingRef.current = false;
    }
  }, [API_BASE, EVENT_API_KEY, userId]); // ✅ myLoc removed from deps — uses ref now

  // Listen for double tab presses to refresh
  useEffect(() => {
    const unsubscribe = (navigation as any).addListener("tabPress", (e: any) => {
      const now = Date.now();
      if (now - lastTabPressRef.current < 500) {
        // Double tap on tab
        loadEvents();
      }
      lastTabPressRef.current = now;
    });
    return unsubscribe;
  }, [navigation, loadEvents]);

  const loadMyLocation = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocStatus("denied");
        setLocReady(true); // ✅ Permission denied — still show map (events fallback)
        loadEvents();
        return;
      }
      setLocStatus("granted");

      let resolvedLat: number | null = null;
      let resolvedLng: number | null = null;

      // 1. Try last known position for instant map jump
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) {
        resolvedLat = last.coords.latitude;
        resolvedLng = last.coords.longitude;
        myLocRef.current = { lat: resolvedLat, lng: resolvedLng };
        setMyLoc({ lat: resolvedLat, lng: resolvedLng });
        setLocReady(true); // ✅ We have a cached location — show map immediately
        loadEvents(resolvedLat, resolvedLng);
        Location.reverseGeocodeAsync({ latitude: resolvedLat, longitude: resolvedLng })
          .then(rev => {
            const c = (rev?.[0]?.city || rev?.[0]?.district || rev?.[0]?.subregion || rev?.[0]?.name || "").trim();
            if (c) setMyCity(c);
          })
          .catch(() => { });
      }

      // 2. Get fresh GPS fix with a timeout and High accuracy
      const freshPromise = Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const timeoutPromise = new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), 8000)
      );

      const fresh = await Promise.race([freshPromise, timeoutPromise]).catch(() => null);

      const gps = fresh ?? last;
      if (gps) setGpsLoc({ lat: gps.coords.latitude, lng: gps.coords.longitude });

      if (fresh) {
        const { latitude: flat, longitude: flng } = fresh.coords;
        // ✅ Only update loc if meaningfully different (>50m) to avoid re-renders
        const prev = myLocRef.current;
        const dist = prev ? Math.abs(flat - prev.lat) + Math.abs(flng - prev.lng) : 1;
        if (dist > 0.0005) { // ~50m threshold
          myLocRef.current = { lat: flat, lng: flng };
          setMyLoc({ lat: flat, lng: flng });
        }
        if (!last) {
          setLocReady(true); // ✅ Fresh GPS fix — map will update
          loadEvents(flat, flng);
        }

        const rev = await Location.reverseGeocodeAsync({ latitude: flat, longitude: flng }).catch(() => null);
        if (rev?.[0]) {
          const c = (rev[0].city || rev[0].district || rev[0].subregion || rev[0].name || "").trim();
          if (c) setMyCity(c);
        }
      } else if (!last) {
        // No last known and fresh timed out — show map anyway (events fallback)
        setLocReady(true);
        loadEvents();
      }
    } catch (err) {
      console.log("[Home] Location load error:", err);
      setLocReady(true); // ✅ On any error, still show the map
      loadEvents();
    }
  }, [loadEvents]);

  useEffect(() => {
    loadMyLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the user's last GPS location to the DB
  useEffect(() => {
    if (!API_BASE || !userId || !gpsLoc) return;
    (async () => {
      const rev = await Location.reverseGeocodeAsync({ latitude: gpsLoc.lat, longitude: gpsLoc.lng }).catch(() => null);
      const r = rev?.[0];
      const res = await fetch(`${API_BASE.replace(/\/$/, "")}/api/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
          "ngrok-skip-browser-warning": "1",
        },
        body: JSON.stringify({
          clerkUserId: userId,
          location: { ...gpsLoc, city: r?.city || r?.district || r?.subregion || "", country: r?.country || "" },
        }),
      });
      if (!res.ok) console.log("[Home] Location save failed:", res.status);
    })().catch(err => console.log("[Home] Location save error:", err));
  }, [API_BASE, EVENT_API_KEY, userId, gpsLoc]);

  // ✅ FIX: Polling every 30s (was 15s). loadEvents is now stable — won't restart on GPS changes
  useEffect(() => {
    const interval = setInterval(() => {
      loadEvents();
    }, 30000);
    return () => clearInterval(interval);
  }, [loadEvents]);

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    let active = events.filter(e => {
      const st = String((e as any).status || "active").toLowerCase();
      const isMine = userId && String((e as any).creatorClerkId) === userId;
      
      if (e.endsAt) {
        const endTs = new Date(e.endsAt).getTime();
        if (Number.isFinite(endTs) && now > endTs) return false;
      }

      return st === "active" || st === "live" || (st === "paused" && isMine);
    });
    if (!activeFilter) return active;
    return active.filter(e => {
      const kind = String((e as any).kind ?? "").toLowerCase(), f = activeFilter.toLowerCase();
      if (f === "free" || f === "event_free") return kind === "free" || kind === "event_free";
      if (f === "paid" || f === "event_paid") return kind === "paid" || kind === "event_paid";
      if (f === "recurring") return String((e as any).isRecurring) === "true" || kind === "recurring";
      return true;
    });
  }, [events, activeFilter, userId]);

  // ✅ FIX: mapKey no longer includes activeFilter — filter changes now go via postMessage
  // Only bump pinsVersion when events are truly added/deleted (not just filtered)
  const [pinsVersion, setPinsVersion] = useState(0);
  const mapKey = `map:${pinsVersion}`;

  // Tapping a pin opens the half drawer; dragging it up shows the full event page.
  const [selectedPin, setSelectedPin] = useState<EventPin | null>(null);
  const onPinPress = useCallback((pin: EventPin) => {
    setSelectedPin(events.find(e => e._id === pin._id) ?? pin);
  }, [events]);
  const closePinSheet = useCallback(() => setSelectedPin(null), []);
  const [sheetFull, setSheetFull] = useState(false);

  // ✅ Stable callbacks for MapView — wrapped in useCallback to prevent prop churn
  const handleLocationUpdate = useCallback((lat: number, lng: number) => {
    setChosenPlace(null); // the locate button means "back to where I am"
    const prev = myLocRef.current;
    const dist = prev ? Math.abs(lat - prev.lat) + Math.abs(lng - prev.lng) : 1;
    if (dist > 0.0005) { // Only update state if moved >50m
      myLocRef.current = { lat, lng };
      setMyLoc({ lat, lng });
    }
  }, []);

  // Refresh button feedback.
  const [refreshing, setRefreshing] = useState(false);
  const onRefreshPress = async () => {
    if (refreshing) return;
    setRefreshing(true);
    // Keep the label up long enough to read even when the server answers instantly.
    await Promise.all([loadEvents(), new Promise(r => setTimeout(r, 800))]);
    setRefreshing(false);
  };

  const handleStackOpen = useCallback(() => setMapStackOpen(true), []);
  const handleStackClose = useCallback(() => setMapStackOpen(false), []);

  return (
    <>
      {/* ✅ Only render map after real location is known — prevents hardcoded Indore fallback */}
      {locReady && (
        <MapView
          key={mapKey}
          events={filteredEvents}
          initialLoadDone={initialLoadDone}
          initialCenter={center}
          searchLabel={place?.name ?? null}
          locationStatus={locStatus}
          onPinPress={onPinPress}
          userId={userId}
          onLocationUpdate={handleLocationUpdate}
          onStackOpen={handleStackOpen}
          onStackClose={handleStackClose}
        />
      )}

      <View style={[StyleSheet.absoluteFill, sheetFull && { display: "none" }]} pointerEvents="box-none">
        <MapSearchHeader
          top={insets.top + 10}
          onPick={(lat, lng, label) => setChosenPlace({ lat, lng, name: label?.split(",")[0] || "Selected place" })}
          placeName={place?.name ?? ""}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
        />
      </View>

      {/* ── Chat button ───────────────────────────────── */}
      <TouchableOpacity
        style={[OL.chatBtn, { top: insets.top + 14 }]}
        onPress={() => router.push("/newApp/chat" as any)}
        activeOpacity={0.8}
      >
        <Ionicons name="chatbubble-ellipses" size={18} color={palette.violet600} />
      </TouchableOpacity>

      {/* ── Refresh button ────────────────────────────── */}
      {!mapStackOpen && (
        <TouchableOpacity
          style={OL.refreshBtn}
          onPress={onRefreshPress}
          disabled={refreshing}
          accessibilityRole="button"
          accessibilityLabel="Refresh events"
          activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={22} color={palette.violet600} />
        </TouchableOpacity>
      )}

      {/* ── Sheets ───────────────────────────────────── */}
      <EditEventModal
        visible={editOpen} event={editEvent}
        onClose={() => { setEditOpen(false); setEditEvent(null); }}
        onUpdated={() => { setEditOpen(false); setEditEvent(null); loadEvents(); }}
        onDeleted={() => { setEditOpen(false); setEditEvent(null); loadEvents(); }}
      />

      {/* ✅ RECURRING activity edit modal with Pause/Resume */}
      <EditRecurringModal
        visible={editRecurringOpen}
        event={editRecurringEvent}
        onClose={() => { setEditRecurringOpen(false); setEditRecurringEvent(null); }}
        onUpdated={() => { setEditRecurringOpen(false); setEditRecurringEvent(null); loadEvents(); }}
        onDeleted={(_id) => {
          setEditRecurringOpen(false);
          setEditRecurringEvent(null);
          // Remove pin immediately from local state
          setEvents(prev => prev.filter(e => e._id !== _id));
        }}
        onPauseToggled={(_id, status) => {
          // Immediately update local event status so the pin hides/shows without a full reload
          setEvents(prev => prev.map(e =>
            e._id === _id ? { ...e, status } : e
          ));
          if (editRecurringEvent) {
            setEditRecurringEvent(prev => prev ? { ...prev, status } : prev);
          }
        }}
      />

      {/* ── Bottom actions: Nearby + Create ──────────── */}
      {!mapStackOpen && (
        <View style={OL.actionBar} pointerEvents="box-none">
          <TouchableOpacity style={OL.nearbyPill} activeOpacity={0.9} onPress={() => setShowList(true)} accessibilityRole="button">
            <View style={OL.nearbyIcon}>
              <Ionicons name="compass" size={22} color={palette.violet600} />
            </View>
            <View>
              <Text style={OL.nearbyText}>Nearby</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={OL.fabShadow} activeOpacity={0.85} onPress={() => setShowPicker(true)} accessibilityRole="button" accessibilityLabel="Create event">
            <LinearGradient colors={[palette.violet400, palette.violet600, palette.violet700]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={OL.fab}>
              <Ionicons name="add" size={24} color={palette.white} />
              <Text style={OL.fabText}>Create</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}

      <EventsListModal
        visible={showList} onClose={() => setShowList(false)}
        events={filteredEvents as any} myCity={place?.name || myCity}
        myLoc={center}
        onPinPress={((pin: EventPin) => { setShowList(false); onPinPress(pin); }) as any}
      />

      {/* ── FAB Picker Modal ─────────────────────────── */}
      <Modal visible={showPicker} transparent animationType="none" onRequestClose={() => setShowPicker(false)}>
        <Pressable style={P.backdrop} onPress={() => setShowPicker(false)}>
          <Pressable style={P.sheet} onPress={() => { }}>

            {/* Handle */}
            <View style={P.grabber} />

            {/* Header */}
            <View style={P.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={P.heading}>Create an event</Text>
                <Text style={P.subheading}>How often does it happen?</Text>
              </View>
              <TouchableOpacity style={P.closeBtn} onPress={() => setShowPicker(false)} accessibilityLabel="Close">
                <Ionicons name="close" size={18} color={palette.slate700} />
              </TouchableOpacity>
            </View>

            <PickerOption
              icon="calendar"
              title="One-time event"
              subtitle="Happens once, on a date you pick"
              onPress={() => { setDefaultKind("event_free"); setDefaultIsRecurring(false); setShowPicker(false); setTimeout(() => setOpen(true), 120); }}
            />
            <PickerOption
              icon="repeat"
              title="Recurring event"
              subtitle="Repeats weekly and stays on the map"
              onPress={() => { setDefaultKind("event_free"); setDefaultIsRecurring(true); setShowPicker(false); setTimeout(() => setOpen(true), 120); }}
            />

          </Pressable>
        </Pressable>
      </Modal>

      {refreshing && (
        <View style={[OL.toast, { top: insets.top + 130 }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <ActivityIndicator size={12} color={palette.violet600} />
          <Text style={OL.toastText}>Refreshing...</Text>
        </View>
      )}

      <EventPinSheet pin={selectedPin} onClose={closePinSheet} onExpandedChange={setSheetFull} />

      <ModalizeEventSheet
        visible={open} onClose={() => setOpen(false)} defaultKind={defaultKind} defaultIsRecurring={defaultIsRecurring}
        onCreate={(e: any) => {
          const n = normalizeEvent(e) ?? (e as EventPin);
          setEvents(prev => [n, ...prev]);
          setOpen(false);
          loadEvents();
          
          if (e.distanceKm && e.distanceKm > 100) {
            Alert.alert(
              "Event Published",
              `You've created an event approx ${Math.round(e.distanceKm)} km away. Have a safe trip!`,
              [{ text: "OK" }]
            );
          }
        }}
      />
    </>
  );
}

// ─── Overlay styles ───────────────────────────────────────────────────────────
const OL = StyleSheet.create({
  chatBtn: {
    position: "absolute", left: 16,
    width: 46, height: 46, borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1, borderColor: "rgba(0,0,0,0.05)",
    alignItems: "center", justifyContent: "center",
    shadowColor: palette.black, shadowOpacity: 0.15, shadowRadius: 15, shadowOffset: { width: 0, height: 6 },
    elevation: 8, zIndex: 10,
  },
  refreshBtn: {
    position: "absolute", right: 16, bottom: 162,
    width: 48, height: 48, borderRadius: 16,
    backgroundColor: palette.white,
    alignItems: "center", justifyContent: "center",
    shadowColor: palette.slate900, shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
    elevation: 8, zIndex: 10,
  },
  toast: {
    position: "absolute", alignSelf: "center", zIndex: 20,
    flexDirection: "row", alignItems: "center", gap: 5,
    height: 24, paddingHorizontal: 10, borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  toastText: { color: palette.slate600, fontFamily: "Figtree_500Medium", fontSize: 11 },
  actionBar: {
    position: "absolute", left: 16, right: 16, bottom: 30, zIndex: 10,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  nearbyPill: {
    height: 60, paddingLeft: 8, paddingRight: 22, borderRadius: 20,
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: palette.white,
    shadowColor: palette.slate900, shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  fab: { height: 60, paddingHorizontal: 24, borderRadius: 20, flexDirection: "row", alignItems: "center", gap: 6 },
  nearbyText: { color: palette.slate900, fontFamily: "Figtree_700Bold", fontSize: 15 },
  nearbySub: { color: palette.slate500, fontFamily: "Figtree_500Medium", fontSize: 12 },
  nearbyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  fabText: { color: palette.white, fontFamily: "Figtree_700Bold", fontSize: 16 },
  fabShadow: {
    borderRadius: 20,
    shadowColor: palette.violet700, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
});

// ─── Picker sheet styles ──────────────────────────────────────────────────────
const P = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: C.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingBottom: 40, paddingTop: 10 },
  grabber: { width: 40, height: 4, borderRadius: 999, backgroundColor: palette.slate200, alignSelf: "center", marginBottom: 18 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 18 },
  heading: { fontSize: 22, fontFamily: "Figtree_700Bold", color: palette.slate900, letterSpacing: -0.5 },
  subheading: { fontSize: 14, fontFamily: "Figtree_500Medium", color: palette.slate500, marginTop: 2 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.slate100, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 18, borderWidth: 1.5, borderColor: palette.slate200, marginBottom: 12 },
  iconWrap: { width: 48, height: 48, borderRadius: 15, backgroundColor: palette.violet600, alignItems: "center", justifyContent: "center" },
  optionBody: { flex: 1 },
  optionTitle: { fontSize: 16, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  optionSub: { fontSize: 12.5, fontFamily: "Figtree_500Medium", color: palette.slate500, marginTop: 2 },
});
