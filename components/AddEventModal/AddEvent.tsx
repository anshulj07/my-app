
// components/AddEventModal/AddEvent.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Keyboard, Alert, Platform } from "react-native";
import { Modalize } from "react-native-modalize";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { apiFetch } from "../../lib/apiFetch";
import { WebView } from "react-native-webview";
import { useAuth, useUser } from "@clerk/clerk-expo";
import * as Location from "expo-location";

import { styles } from "./AddEvent.styles";
import AddEventFields from "./AddEventFields";

import type { CreateEvent, Suggestion, LocationPayload, ListingKind } from "./types";

import { textToEmoji } from "./utils/emoji";
import { formatTime12h, parsePriceToCents } from "./utils/time";
import { fetchAutocomplete, fetchPlaceDetails } from "./google/places";
import { reverseGeocode } from "./google/geocode";
import { buildLocationFromAddressComponents } from "./location/buildLocation";
import { makeGoogleMapHtml } from "./map/googleMapHtml";

const DEFAULT_CENTER = { lat: 40.7128, lng: -74.006 };

export default function AddEventModal({
  visible,
  onClose,
  onCreate,
  defaultKind = "event_free",
  defaultIsRecurring,
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (e: CreateEvent) => void;
  defaultKind?: ListingKind;
  defaultIsRecurring?: boolean;
}) {
  const sheetRef = useRef<Modalize>(null);
  const backRef = useRef<(() => void) | null>(null);
  const mapRef = useRef<WebView>(null);

  const { userId } = useAuth();
  const { user } = useUser();

  const GOOGLE_KEY = (Constants.expoConfig?.extra as any)?.googleMapsKey as string | undefined;
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const H = Dimensions.get("window").height;

  const [title, setTitle] = useState("");
  const isRecurringFlow = defaultIsRecurring === true;
  const [kind, setKind] = useState<ListingKind>(defaultKind || "event_free");
  const [joinPolicy, setJoinPolicy] = useState<"open" | "approval">("open"); // ✅ Who can join
  const [priceText, setPriceText] = useState("");

  const [description, setDescription] = useState("");
  const [meetupPoint, setMeetupPoint] = useState("");
  const [dateISO, setDateISO] = useState("");
  const [time24, setTime24] = useState("");
  const [endDateISO, setEndDateISO] = useState("");
  const [endTime24, setEndTime24] = useState("");

  const [limitEnabled, setLimitEnabled] = useState(false);
  const [capacityText, setCapacityText] = useState("");

  // ✅ Recurring-specific fields
  const [bookingWindowDays, setBookingWindowDays] = useState<number>(1); // default: 1 day ahead
  const [dailyCapacityText, setDailyCapacityText] = useState<string>(""); // empty = unlimited

  const [showWhen, setShowWhen] = useState(false);

  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const [endTimeOpen, setEndTimeOpen] = useState(false);

  const [recurringSchedule, setRecurringSchedule] = useState<{day: number; startTime: string; endTime: string}[]>([]);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loadingSug, setLoadingSug] = useState(false);

  const [coord, setCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<string>("");
  const [locationPayload, setLocationPayload] = useState<LocationPayload | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // console.log("BANNER SELECTED:", result.assets[0].uri);
  const [bannerUri, setBannerUri] = useState<string | null>(null);
  const emoji = useMemo(() => textToEmoji(title), [title]);

  const [userLoc, setUserLoc] = useState<{lat: number; lng: number} | null>(null);
  const [isVerified, setIsVerified] = useState(false);

  useEffect(() => {
    if (visible && userId && API_BASE) {
      apiFetch(`${API_BASE}/api/profile?clerkUserId=${encodeURIComponent(userId)}`, { headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {} })
        .then(res => res.json())
        .then(data => setIsVerified(data?.verificationStatus === "verified" || !!data?.isVerified))
        .catch(e => console.log("Failed to fetch profile verification:", e));
    }
  }, [visible, userId, API_BASE]);

  // GPS: the map only ever opens on a real position, never on a default city
  const [gpsDenied, setGpsDenied] = useState(false);
  const autoPicked = useRef(false);
  const [userCountry, setUserCountry] = useState("");
  const countryAt = async (latitude: number, longitude: number) => {
    const rev = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
    return String(rev?.[0]?.isoCountryCode || "").toUpperCase();
  };
  useEffect(() => { if (userLoc) countryAt(userLoc.lat, userLoc.lng).then(c => c && setUserCountry(c)); }, [userLoc]);
  const locate = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") { setGpsDenied(true); return; }
      setGpsDenied(false);
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) setUserLoc({ lat: last.coords.latitude, lng: last.coords.longitude });
      const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setUserLoc({ lat: cur.coords.latitude, lng: cur.coords.longitude });
    } catch (e) {
      console.warn("Failed to get user location:", e);
      setGpsDenied(true);
    }
  };
  useEffect(() => { if (visible) locate(); else autoPicked.current = false; }, [visible]);

  // ✅ When defaultKind changes (user picks event vs service), update kind
  useEffect(() => {
    if (visible) setKind(defaultKind || "event_free");
  }, [defaultKind, visible]);

  // ✅ Auto-sync End Date with Start Date (single-date events)
  useEffect(() => {
    setEndDateISO(dateISO);
  }, [dateISO]);

  const priceCents = useMemo(() => {
    if (kind === "event_free") return null;
    return parsePriceToCents(priceText);
  }, [kind, priceText]);

  const dateLabel = useMemo(() => {
    if (!dateISO) return "Select date";
    return isoToSafeDate(dateISO).toLocaleDateString(undefined, {
      weekday: "short", month: "short", day: "numeric",
    });
  }, [dateISO]);

  const timeLabel = useMemo(() => {
    if (!time24) return "Select time";
    const [hh, mm] = time24.split(":").map((x) => parseInt(x, 10));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "Select time";
    return formatTime12h(hh, mm);
  }, [time24]);

  const endDateLabel = useMemo(() => {
    if (!endDateISO) return "Select date";
    return isoToSafeDate(endDateISO).toLocaleDateString(undefined, {
      weekday: "short", month: "short", day: "numeric",
    });
  }, [endDateISO]);

  const endTimeLabel = useMemo(() => {
    if (!endTime24) return "Select time";
    const [hh, mm] = endTime24.split(":").map((x) => parseInt(x, 10));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "Select time";
    return formatTime12h(hh, mm);
  }, [endTime24]);

  const hasLocation = useMemo(() => !!coord && Number.isFinite(coord.lat) && Number.isFinite(coord.lng), [coord]);

  const capacity = useMemo(() => {
    if (!limitEnabled) return null;
    const n = parseInt(capacityText.trim(), 10);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }, [limitEnabled, capacityText]);

  const capacityOk = useMemo(() => {
    if (kind !== "event_free") return true;
    if (!limitEnabled) return true;
    const n = parseInt(capacityText.trim(), 10);
    return Number.isFinite(n) && n > 0;
  }, [kind, limitEnabled, capacityText]);

  const canCreate = useMemo(() => {
    const needsPrice = kind === "event_paid";
    const priceOk = !needsPrice || priceCents !== null;
    return !!GOOGLE_KEY && !!API_BASE && !!userId && !!title.trim() && hasLocation && !submitting && !locLoading && priceOk && capacityOk;
  }, [GOOGLE_KEY, API_BASE, userId, title, hasLocation, submitting, locLoading, kind, priceCents, capacityOk]);

  const draftKey = `event_draft_${isRecurringFlow ? "recurring" : "normal"}`;
  const [draftLoaded, setDraftLoaded] = useState(false);
  const isClosingRef = useRef(false);

  // Load Draft
  useEffect(() => {
    if (visible) {
      isClosingRef.current = false;
      AsyncStorage.getItem(draftKey).then(str => {
        if (str) {
          try {
            const data = JSON.parse(str);
            if (data.title) setTitle(data.title);
            if (data.kind) setKind(data.kind);
            if (data.priceText) setPriceText(data.priceText);
            if (data.joinPolicy) setJoinPolicy(data.joinPolicy);
            if (data.description) setDescription(data.description);
            if (data.meetupPoint) setMeetupPoint(data.meetupPoint);
            if (data.dateISO) setDateISO(data.dateISO);
            if (data.time24) setTime24(data.time24);
            if (data.endDateISO) setEndDateISO(data.endDateISO);
            if (data.endTime24) setEndTime24(data.endTime24);
            if (data.limitEnabled !== undefined) setLimitEnabled(data.limitEnabled);
            if (data.capacityText) setCapacityText(data.capacityText);
            if (data.bookingWindowDays !== undefined) setBookingWindowDays(data.bookingWindowDays);
            if (data.dailyCapacityText) setDailyCapacityText(data.dailyCapacityText);
            if (data.recurringSchedule) setRecurringSchedule(data.recurringSchedule);
            if (data.coord) setCoord(data.coord);
            if (data.selectedAddress) setSelectedAddress(data.selectedAddress);
            if (data.locationPayload) setLocationPayload(data.locationPayload);
            if (data.bannerUri) setBannerUri(data.bannerUri);
            if (data.query) setQuery(data.query);
          } catch (e) {
            console.warn("Failed to parse draft", e);
          }
        }
        setDraftLoaded(true);
      });
    } else {
      setDraftLoaded(false);
    }
  }, [visible, draftKey]);

  // Save Draft
  useEffect(() => {
    if (!visible || !draftLoaded || isClosingRef.current) return;
    const t = setTimeout(() => {
      const draftData = {
        title, description, kind, priceText, joinPolicy,
        dateISO, time24, endDateISO, endTime24,
        limitEnabled, capacityText,
        bookingWindowDays, dailyCapacityText, recurringSchedule,
        coord, selectedAddress, locationPayload, bannerUri, query, meetupPoint
      };
      AsyncStorage.setItem(draftKey, JSON.stringify(draftData)).catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, [
    title, description, kind, priceText, joinPolicy,
    dateISO, time24, endDateISO, endTime24,
    limitEnabled, capacityText,
    bookingWindowDays, dailyCapacityText, recurringSchedule,
    coord, selectedAddress, locationPayload, bannerUri, query, meetupPoint,
    visible, draftLoaded, draftKey
  ]);

  useEffect(() => {
    if (visible) sheetRef.current?.open();
    else sheetRef.current?.close();
  }, [visible]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (!GOOGLE_KEY) return;
      const q = query.trim();
      // a picked place fills the box with its address; searching that again would reopen the list
      if (!q || q === selectedAddress.trim()) { setSuggestions([]); return; }
      fetchAutocomplete({ key: GOOGLE_KEY, q, setLoading: setLoadingSug, setList: setSuggestions, setErr });
    }, 250);
    return () => clearTimeout(t);
  }, [query, GOOGLE_KEY, selectedAddress]);

  useEffect(() => {
    if (!mapReady || !coord) return;
    mapRef.current?.postMessage(JSON.stringify({ type: "setMarker", lat: coord.lat, lng: coord.lng }));
  }, [coord, mapReady]);

  const hardReset = () => {
    setTitle(""); setKind(isRecurringFlow ? "event_free" : defaultKind); setPriceText(""); setDescription(""); setMeetupPoint(""); setJoinPolicy("open");
    setDateISO(""); setTime24(""); setEndDateISO(""); setEndTime24(""); setLimitEnabled(false); setCapacityText("");
    setShowWhen(false); setDateOpen(false); setTimeOpen(false);
    setEndDateOpen(false); setEndTimeOpen(false);
    setQuery(""); setSuggestions([]); setSelectedAddress(""); setCoord(null); setLocationPayload(null);
    setErr(null); setSubmitting(false); setMapReady(false); setLoadingSug(false); setLocLoading(false);
    setBannerUri(null);
    setBookingWindowDays(1); setDailyCapacityText("");
  };

  const handleFullClose = () => { 
    isClosingRef.current = true;
    hardReset(); 
    onClose(); 
  };

  const handlePickSuggestion = async (s: Suggestion) => {
    if (!GOOGLE_KEY) return;
    Keyboard.dismiss();
    setErr(null); setLoadingSug(true); setLocLoading(true);
    try {
      const details = await fetchPlaceDetails(GOOGLE_KEY, s.id);
      if (!details?.latLng) { setErr("Couldn't get coordinates for that place."); return; }
      const addr = details.formattedAddress || [s.main, s.secondary].filter(Boolean).join(", ");
      setCoord(details.latLng); setSelectedAddress(addr); setQuery(addr); setSuggestions([]);
      const loc = buildLocationFromAddressComponents({
        lat: details.latLng.lat, lng: details.latLng.lng,
        formattedAddress: addr, placeId: s.id,
        components: details.addressComponents ?? [], source: "places_autocomplete",
      });
      if (!loc?.countryCode || !loc?.city) { setLocationPayload(null); setErr("Couldn't extract city/country."); return; }
      setLocationPayload({ ...loc, lat: details.latLng.lat, lng: details.latLng.lng, formattedAddress: addr, placeId: s.id, source: "places_autocomplete" });
    } catch { setErr("Something went wrong while selecting that place."); }
    finally { setLoadingSug(false); setLocLoading(false); }
  };

  const onMapMessage = async (e: any) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg?.type === "ready") {
        setMapReady(true);
        // the map is rebuilt each time this step opens, so put the pin back
        if (coord) mapRef.current?.postMessage(JSON.stringify({ type: "setMarker", lat: coord.lat, lng: coord.lng }));
      }
      if (msg?.type === "picked" && typeof msg.lat === "number" && typeof msg.lng === "number") {
        const picked = { lat: msg.lat, lng: msg.lng };
        setCoord(picked); setSuggestions([]); setErr(null);
        if (!GOOGLE_KEY) return;
        setLocLoading(true); setSelectedAddress("Dropped pin");
        const geo = await reverseGeocode(GOOGLE_KEY, picked.lat, picked.lng);
        if (!geo?.formattedAddress || !geo?.components?.length) { setSelectedAddress("Dropped pin (no address found)"); return; }
        setSelectedAddress(geo.formattedAddress);
        const loc = buildLocationFromAddressComponents({
          lat: picked.lat, lng: picked.lng, formattedAddress: geo.formattedAddress,
          placeId: geo.placeId, components: geo.components, source: "reverse_geocode",
        });
        setLocationPayload({
          ...loc, lat: picked.lat, lng: picked.lng, formattedAddress: geo.formattedAddress,
          placeId: geo.placeId ?? "", source: "reverse_geocode",
          countryCode: loc?.countryCode ?? "", countryName: loc?.countryName ?? "",
          admin1: loc?.admin1 ?? "", admin1Code: loc?.admin1Code ?? "",
          city: loc?.city ?? "", cityKey: loc?.cityKey ?? "",
          postalCode: loc?.postalCode ?? "", neighborhood: loc?.neighborhood ?? "",
        });
      }
    } catch { }
    finally { setLocLoading(false); }
  };

  const saveToBackend = async (userCurrentLocation: any) => {
    if (!coord || !locationPayload) throw new Error("Location details missing.");
    if (!locationPayload?.countryCode || !locationPayload?.city) throw new Error("Please select a place so city/country are available.");

    let backendKind = kind === "event_free" ? "free" : "paid";

    const needsPrice = backendKind === "paid" || (isRecurringFlow && kind === "event_paid");
    if (needsPrice && priceCents === null) throw new Error("Enter a valid price.");
    if (kind === "event_free" && limitEnabled && !capacityOk) throw new Error("Enter a valid capacity.");
    if (isRecurringFlow && recurringSchedule.length === 0) throw new Error("Enable and configure at least one day for the recurring event.");

    const timezone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Asia/Kolkata";
    const startsAt = dateISO && time24 ? new Date(`${dateISO}T${time24}:00`).toISOString() : undefined;
    const endsAt = endDateISO && endTime24 ? new Date(`${endDateISO}T${endTime24}:00`).toISOString() : undefined;

    const payload: any = {
      isRecurring: isRecurringFlow,
      title: title.trim(),
      description: description.trim(), emoji,
      meetupPoint: meetupPoint.trim(),
      bannerUri: bannerUri || "",
      creatorClerkId: userId,
      creatorName: `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || user?.username || "Local Host",
      kind: backendKind, priceCents: needsPrice ? priceCents : null,
      capacity: backendKind === "free" && limitEnabled ? capacity : null,
      recurringDays: isRecurringFlow ? recurringSchedule.map(s => s.day) : [], // Keep for backward compat

      recurringSchedule: isRecurringFlow ? recurringSchedule : undefined,
      timezone, startsAt, endsAt,
      date: (dateISO || "").trim(), time: (time24 || "").trim(),
      endDate: (endDateISO || "").trim(), endTime: (endTime24 || "").trim(),

      // ✅ Recurring-specific: booking window & daily capacity
      bookingWindowDays: isRecurringFlow ? bookingWindowDays : undefined,
      dailyCapacity: isRecurringFlow
        ? (dailyCapacityText.trim() ? parseInt(dailyCapacityText.trim(), 10) || null : null)
        : undefined,

      joinPolicy, tags: [], visibility: "public", status: "active",
      location: {
        lat: coord.lat, lng: coord.lng,
        geo: { type: "Point", coordinates: [coord.lng, coord.lat] },
        formattedAddress: selectedAddress || locationPayload.formattedAddress || "",
        placeId: locationPayload.placeId || "",
        countryCode: locationPayload.countryCode, countryName: locationPayload.countryName || "",
        admin1: locationPayload.admin1 || "", admin1Code: locationPayload.admin1Code || "",
        city: locationPayload.city, cityKey: locationPayload.cityKey || "",
        postalCode: locationPayload.postalCode || "", neighborhood: locationPayload.neighborhood || "",
        source: locationPayload.source || "user_typed",
      },
      userCurrentLocation,
    };

    const res = await apiFetch(`${API_BASE}/api/events/create-event`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}) },
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || "Failed to create");
    return json;
  };

  const handleCreate = async () => {
    setErr(null);
    if (!GOOGLE_KEY) { setErr("Google Maps key missing (extra.googleMapsKey)."); return; }
    if (!API_BASE) { setErr("API base missing (extra.apiBaseUrl)."); return; }
    if (!userId) { setErr("Sign in required."); return; }

    if (!title.trim()) { setErr("Please enter an event title."); return; }
    if (isRecurringFlow) {
      if (recurringSchedule.length === 0) { setErr("Please select at least one day for the recurring event."); return; }
    } else {
      if (!dateISO || !time24) { setErr("Please select both date and time."); return; }
    }
    if (!hasLocation) { setErr("Please select a location on the map."); return; }
    if (kind === "event_paid" && priceCents === null) { setErr("Please enter a valid price."); return; }
    if (kind === "event_free" && limitEnabled && !capacityOk) { setErr("Please enter a valid capacity limit."); return; }

    setSubmitting(true);
    try {
      let userCurrentLocation = null;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          const countryCode = (await countryAt(cur.coords.latitude, cur.coords.longitude)) || userCountry;
          userCurrentLocation = { lat: cur.coords.latitude, lng: cur.coords.longitude, countryCode };
        }
      } catch (e) {
        console.warn("Failed to get user location for event creation:", e);
      }

      const created = await saveToBackend(userCurrentLocation);
      await AsyncStorage.removeItem(draftKey);
      const ev = created?.event;
      onCreate(ev ? { ...ev, distanceKm: created?.distanceKm } : { title: title.trim(), lat: coord?.lat ?? DEFAULT_CENTER.lat, lng: coord?.lng ?? DEFAULT_CENTER.lng, emoji, distanceKm: created?.distanceKm });
      sheetRef.current?.close();
      const live = ev?.status === "active";
      Alert.alert(
        live ? "Published" : "Under Review",
        live ? `"${title.trim()}" is live on the map.` : "Your event has been submitted and is waiting for review. It will be live soon!",
        [{ text: live ? "Awesome" : "OK" }]
      );
    } catch (e: any) {
      setErr(e?.message || "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  const mapCenter = coord ?? userLoc;
  const hasCenter = !!mapCenter;
  const mapHtml = useMemo(() => (mapCenter ? makeGoogleMapHtml(GOOGLE_KEY, mapCenter) : ""), [GOOGLE_KEY, hasCenter]);

  // start the event at the host's current position; they can still search or move the pin
  useEffect(() => {
    if (!visible || !draftLoaded || !userLoc || coord || query || autoPicked.current) return;
    autoPicked.current = true;
    onMapMessage({ nativeEvent: { data: JSON.stringify({ type: "picked", ...userLoc }) } });
  }, [visible, draftLoaded, userLoc, coord]);
  const TOP_GAP = 48;

  return (
    <Modalize
      ref={sheetRef}
      withReactModal
      onClosed={handleFullClose}
      modalHeight={H - TOP_GAP}
      modalTopOffset={TOP_GAP}
      modalStyle={styles.modal}
      handleStyle={styles.handle}
      overlayStyle={styles.overlay}
      keyboardAvoidingBehavior={Platform.OS === "ios" ? "padding" : undefined}
      scrollViewProps={{ keyboardShouldPersistTaps: "always", showsVerticalScrollIndicator: false, scrollEnabled: false }}
      panGestureEnabled={false}
      closeOnOverlayTap={false}
      reactModalProps={{
        presentationStyle: "overFullScreen",
        statusBarTranslucent: true,
        animationType: "fade",
        onRequestClose: () => backRef.current?.(),
      }}
    >
      <AddEventFields
        backRef={backRef}
        gpsDenied={gpsDenied}
        onRetryGps={locate}
        height={H - TOP_GAP - 19}
        onUseCurrentLocation={userLoc ? () => onMapMessage({ nativeEvent: { data: JSON.stringify({ type: "picked", ...userLoc }) } }) : undefined}
        isRecurringFlow={isRecurringFlow}
        userLoc={userLoc}
        isVerified={isVerified}
        country={locationPayload?.countryCode || userCountry}
        otherCountry={isVerified && !!userCountry && !!locationPayload?.countryCode && locationPayload.countryCode.toUpperCase() !== userCountry}
        emoji={emoji} title={title} setTitle={setTitle}
        kind={kind}
        onClose={() => { hardReset(); sheetRef.current?.close(); }}
        setBannerUri={setBannerUri}
        joinPolicy={joinPolicy} setJoinPolicy={setJoinPolicy}
        bannerUri={bannerUri}
        setKind={(k) => {
          setKind(k);
          if (k === "event_free") setPriceText("");
          else { setLimitEnabled(false); setCapacityText(""); }
          setErr(null);
        }}
        priceText={priceText}
        setPriceText={(t) => { setPriceText(t); setErr(null); }}
        priceCents={priceCents}
        showDetails={false} setShowDetails={() => {}}
        description={description} setDescription={setDescription}
        meetupPoint={meetupPoint} setMeetupPoint={setMeetupPoint}
        limitEnabled={limitEnabled}
        setLimitEnabled={(v) => { setLimitEnabled(v); if (!v) setCapacityText(""); setErr(null); }}
        capacityText={capacityText}
        setCapacityText={(t) => { setCapacityText(t.replace(/[^\d]/g, "")); setErr(null); }}
        capacityOk={capacityOk}

        // ✅ Recurring-specific
        bookingWindowDays={bookingWindowDays}
        setBookingWindowDays={setBookingWindowDays}
        dailyCapacityText={dailyCapacityText}
        setDailyCapacityText={(t) => { setDailyCapacityText(t.replace(/[^\d]/g, "")); setErr(null); }}

        showWhen={showWhen} setShowWhen={setShowWhen}
        dateISO={dateISO} setDateISO={setDateISO}
        time24={time24} setTime24={setTime24}
        endDateISO={endDateISO} setEndDateISO={setEndDateISO}
        endTime24={endTime24} setEndTime24={setEndTime24}
        recurringSchedule={recurringSchedule} setRecurringSchedule={setRecurringSchedule}
        dateLabel={dateLabel} timeLabel={timeLabel}
        endDateLabel={endDateLabel} endTimeLabel={endTimeLabel}
        dateOpen={dateOpen} setDateOpen={setDateOpen}
        timeOpen={timeOpen} setTimeOpen={setTimeOpen}
        endDateOpen={endDateOpen} setEndDateOpen={setEndDateOpen}
        endTimeOpen={endTimeOpen} setEndTimeOpen={setEndTimeOpen}
        query={query}
        setQuery={(t) => { setQuery(t); setSelectedAddress(""); setLocationPayload(null); setErr(null); }}
        suggestions={suggestions} loadingSug={loadingSug}
        onPickSuggestion={handlePickSuggestion}
        clearQuery={() => { setQuery(""); setSuggestions([]); setSelectedAddress(""); setLocationPayload(null); setErr(null); }}
        selectedAddress={selectedAddress} locLoading={locLoading}
        googleKey={GOOGLE_KEY} coord={coord}
        mapRef={mapRef as unknown as React.RefObject<WebView>}
        mapHtml={mapHtml} onMapMessage={onMapMessage}
        err={err} submitting={submitting} canCreate={canCreate}
        onCancel={() => { hardReset(); sheetRef.current?.close(); }}
        onCreate={handleCreate}

      />
    </Modalize>
  );
}

function isoToSafeDate(iso: string) {
  if (!iso) return new Date();
  return new Date(`${iso}T12:00:00`);
}