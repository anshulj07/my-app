import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, Image, RefreshControl, Modal, StyleSheet, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useRouter, useFocusEffect } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth, useUser } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { apiFetch } from "../../lib/apiFetch";
import { palette } from "../../constants/theme";
import PhotosManagerModal from "../../components/profile/PhotosManagerModal";
import { Group, Row, F, Icon } from "../../components/profile/SettingsUI";

type ProfileData = {
  name?: string; username?: string; about?: string;
  interests?: string[]; languages?: string[] | null; photos?: string[]; avatar?: string | null;
  rating?: number; eventsHosted?: number; totalAttendees?: number;
  email?: string; city?: string; country?: string;
  // Stats
  repeatedAttendees?: number;
  newAttendees?: number;
  thisMonthEarning?: number;
  overallEarning?: number;

  reviewsCount?: number;
  verificationStatus?: "unverified" | "pending" | "verified" | "rejected";
};
function sanitizePhotos(p?: unknown): string[] {
  if (!Array.isArray(p)) return [];
  return p.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
}
const STORAGE_KEY = "@profile";
const PROFILE_ENDPOINT = "/api/profile";

// ─────────────────────────────────────────────────────────────────────────────
export default function ProfileHome() {
  const router = useRouter();
  const { userId } = useAuth();
  const { user } = useUser();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const [profile, setProfile] = useState<ProfileData>({});
  const [refreshing, setRefreshing] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [detectedCity, setDetectedCity] = useState<string | null>(null);

  // Auto-detect location once on mount
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const pos = (await Location.getLastKnownPositionAsync().catch(() => null))
          ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
        if (!pos) return;
        const rev = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        const r = rev?.[0];
        const city = (r?.city || r?.district || r?.subregion || r?.name || "").trim();
        const region = (r?.region || "").trim();
        const country = (r?.country || "").trim();
        const label = [city || region, country].filter(Boolean).join(", ");
        if (label) setDetectedCity(label);
      } catch {}
    })();
  }, []);

  const photos = useMemo(() => sanitizePhotos(profile.photos), [profile.photos]);
  const mainPhoto = profile.avatar ?? user?.imageUrl ?? null;
  const hasAvatar = !!mainPhoto;
  const avatarUri = mainPhoto;

  // ✅ Instant name/username from Clerk while DB loads
  const displayName = profile.name || user?.fullName || user?.firstName || "";
  const displayUsername = profile.username || user?.username || "";

  const fetchProfile = useCallback(async () => {
    if (!API_BASE || !userId) return;
    try {
      const url = `${API_BASE.replace(/\/$/, "")}${PROFILE_ENDPOINT}?clerkUserId=${encodeURIComponent(userId)}`;
      const res = await apiFetch(url, {
        method: "GET",
        headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {},
      });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      const j = await res.json().catch(() => ({}));
      const s = (j?.profile || j?.data || j) as any;
      const next: ProfileData = {
        name: s?.name, username: s?.username, about: s?.about,
        interests: Array.isArray(s?.interests) ? s.interests : [],
        languages: Array.isArray(s?.languages) && s.languages.length > 0 ? s.languages : null,
        photos: Array.isArray(s?.photos) ? s.photos : [],
        avatar: typeof s?.avatar === "string" ? s.avatar : null,
        rating: s?.rating ?? s?.averageRating ?? 0,
        eventsHosted: s?.eventsHosted ?? s?.events_hosted ?? 0,
        totalAttendees: s?.totalAttendees ?? s?.total_attendees ?? 0,
        repeatedAttendees: s?.repeatedAttendees ?? 0,
        newAttendees: s?.newAttendees ?? 0,
        thisMonthEarning: s?.thisMonthEarning ?? 0,
        overallEarning: s?.overallEarning ?? 0,

        reviewsCount: s?.reviewsCount ?? 0,
        email: s?.email ?? "",
        city: s?.city ?? "",
        country: s?.country ?? "",
        verificationStatus: s?.verificationStatus ?? "unverified",
      };
      setProfile(next);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (err: any) {
      console.warn("[ProfileHome] fetchProfile error:", err?.message || err);
    }
  }, [API_BASE, EVENT_API_KEY, userId]);

  useEffect(() => {
    (async () => {
      const r = await AsyncStorage.getItem(STORAGE_KEY);
      if (r) try { setProfile(JSON.parse(r)); } catch {}
      await fetchProfile();
    })();
  }, [fetchProfile]);

  useFocusEffect(useCallback(() => { fetchProfile(); }, [fetchProfile]));
  const focused = useIsFocused();

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // 1. Force stats recalculation on server
      if (API_BASE && userId) {
        const statsUrl = `${API_BASE.replace(/\/$/, "")}/api/users/stats?clerkUserId=${encodeURIComponent(userId)}`;
        await apiFetch(statsUrl, {
          method: "GET",
          headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {},
        }).catch(() => null);
      }
      // 2. Fetch fresh profile (which now has updated stats)
      await fetchProfile();
    } finally {
      setRefreshing(false);
    }
  }, [API_BASE, EVENT_API_KEY, userId, fetchProfile]);

  const openPreview = useCallback((uri: string | null) => {
    if (!uri) return;
    setPreviewUri(uri);
    setPreviewOpen(true);
  }, []);

  async function uploadPhoto(replaceUri?: string | null, isAvatar?: boolean) {
    if (!API_BASE || !userId) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error("Please allow photo permissions.");
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], quality: 0.85, allowsEditing: true, aspect: [1, 1],
    });
    if (picked.canceled) return;
    const asset = picked.assets?.[0];
    const uri = asset?.uri;
    if (!uri) throw new Error("No photo selected.");
    let url = `${API_BASE.replace(/\/$/, "")}/api/profile/photos?clerkUserId=${encodeURIComponent(userId)}`;
    if (isAvatar) url += "&isAvatar=true";
    else if (replaceUri) url += `&replaceUri=${encodeURIComponent(replaceUri)}`;
    const form = new FormData();
    form.append("file", {
      uri, name: asset?.fileName?.trim() || `photo_${Date.now()}.jpg`,
      type: asset?.mimeType || "image/jpeg",
    } as any);
    const res = await apiFetch(url, {
      method: "POST",
      headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {},
      body: form as any,
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      let m = `Upload failed (${res.status})`;
      try { m = JSON.parse(t)?.error || m; } catch {}
      throw new Error(m);
    }
    await fetchProfile();
  }

  async function deletePhoto(uri: string, isAvatar?: boolean) {
    if (!API_BASE || !userId) return;
    let url = `${API_BASE.replace(/\/$/, "")}/api/profile/photos?clerkUserId=${encodeURIComponent(userId)}`;
    if (isAvatar) url += "&isAvatar=true";
    const res = await apiFetch(url, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
      },
      body: JSON.stringify({ uri }),
    });
    if (!res.ok) throw new Error(`Delete failed (${res.status})`);
    await fetchProfile();
  }

  // ─── Stats Row ─────────────────────────────────────────────────────────────
  // isOnGradient=true  → white text (sticky bar ke liye)
  // isOnGradient=false → dark text (white body ke liye)
  const avatarAction = async (action: () => Promise<void>) => {
    setMenuOpen(false);
    try { await action(); } catch (e: any) { Alert.alert("Photo", e?.message || "Please try again."); }
  };

  const email = profile.email || user?.primaryEmailAddress?.emailAddress || "";
  const place = [profile.city, profile.country].filter(Boolean).join(", ") || detectedCity || "";
  const verified = profile.verificationStatus === "verified";
  const pending = profile.verificationStatus === "pending";
  const money = (paise?: number) => `₹${((paise ?? 0) / 100).toLocaleString()}`;
  const stats = [
    { label: "Rating", value: profile.rating ? profile.rating.toFixed(1) : "–" },
    { label: "Hosted", value: String(profile.eventsHosted ?? 0) },
    { label: "Attendees", value: String(profile.totalAttendees ?? 0) },
  ];
  const edit = (screen: string) => () => router.push(`/profile/settings/${screen}` as any);

  const section = (title: string, icon: Icon, tone: "violet" | "green", onEdit: () => void, children: React.ReactNode, action = "Edit") => (
    <View style={L.card}>
      <View style={L.cardHead}>
        <View style={[L.cardIcon, tone === "green" && L.tintGreen]}>
          <Ionicons name={icon} size={17} color={tone === "green" ? palette.green700 : palette.violet600} />
        </View>
        <Text style={L.cardTitle}>{title}</Text>
        <Pressable onPress={onEdit} hitSlop={12} style={L.editPill}><Text style={L.link}>{action}</Text></Pressable>
      </View>
      {children}
    </View>
  );
  const chips = (list: string[] | null | undefined, tone: "violet" | "green", empty: string) =>
    list?.length ? (
      <View style={L.chips}>
        {list.map((x) => (
          <View key={x} style={[L.chip, tone === "green" && L.tintGreen]}>
            <Text style={[L.chipText, { color: tone === "green" ? palette.green800 : palette.violet700 }]}>{x}</Text>
          </View>
        ))}
      </View>
    ) : <Text style={L.empty}>{empty}</Text>;

  return (
    <SafeAreaView style={L.safe} edges={["top"]}>
      {/* white status bar icons over the violet header; the app default returns on leaving */}
      {focused && <StatusBar style="light" />}
      <View style={L.header}>
        <Pressable onPress={() => router.back()} style={L.round} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={20} color={palette.white} />
        </Pressable>
        <Text style={L.headerTitle}>Profile</Text>
        <Pressable onPress={() => router.push("/profile/settings")} style={L.round} accessibilityLabel="Settings">
          <Ionicons name="settings-outline" size={20} color={palette.white} />
        </Pressable>
      </View>

      <ScrollView style={L.scroll} contentContainerStyle={L.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.violet600} />}>

        <LinearGradient colors={[palette.violet700, palette.violet600, palette.violet400]} style={L.hero}>
          <View style={[L.blob, L.blobA]} />
          <View style={[L.blob, L.blobB]} />
          <View>
            <Pressable onPress={() => openPreview(avatarUri)} accessibilityLabel="View profile photo" style={L.ring}>
              {avatarUri ? <Image source={{ uri: avatarUri }} style={L.avatar} /> : (
                <View style={[L.avatar, L.avatarEmpty]}><Ionicons name="person" size={40} color={palette.violet600} /></View>
              )}
            </Pressable>
            <Pressable style={L.camera} onPress={() => setMenuOpen(true)} hitSlop={8} accessibilityLabel="Change profile photo">
              <Ionicons name="camera" size={15} color={palette.white} />
            </Pressable>
          </View>
          <View style={L.nameRow}>
            <Text style={L.name}>{displayName || "Your name"}</Text>
            {verified && <Ionicons name="shield-checkmark" size={18} color={palette.green200} />}
          </View>
          <Text style={L.sub}>{[displayUsername && `@${displayUsername}`, place].filter(Boolean).join(" · ") || email}</Text>
        </LinearGradient>

        <View style={L.body}>
          <View style={L.stats}>
            {stats.map((st, i) => (
              <View key={st.label} style={[L.stat, i > 0 && L.statLine]}>
                <Text style={L.statValue}>{st.value}</Text>
                <Text style={L.statLabel}>{st.label}</Text>
              </View>
            ))}
          </View>

        {!verified && (
          <Group>
            <Row icon={pending ? "time-outline" : "shield-half-outline"} label={pending ? "Verification pending" : "Get verified"}
              hint={pending ? "Your documents are under review" : "Build trust and host events anywhere"}
              onPress={() => router.push("/profile/verify" as any)} last />
          </Group>
        )}

        {section("About", "person-outline", "violet", edit("AboutMe"), <Text style={profile.about ? L.about : L.empty}>{profile.about || "Add a short bio so people know you."}</Text>)}
        {section("Photos", "images-outline", "green", () => setPhotosOpen(true), photos.length ? (
          <View style={L.photos}>
            {photos.slice(0, 6).map((uri, i) => (
              <Pressable key={uri} style={L.photo} onPress={() => openPreview(uri)}>
                <Image source={{ uri }} style={L.photoImg} />
                {i === 5 && photos.length > 6 && (
                  <View style={L.more}><Text style={L.moreText}>+{photos.length - 6}</Text></View>
                )}
              </Pressable>
            ))}
          </View>
        ) : <Text style={L.empty}>No photos yet.</Text>, "Manage")}
        {section("Interests", "heart-outline", "violet", edit("Interests"), chips(profile.interests, "violet", "Pick a few interests."))}
        {section("Languages", "language-outline", "green", edit("Languages"), chips(profile.languages, "green", "Add the languages you speak."))}

        <Group title="Hosting">
          <Row icon="wallet-outline" label="Earnings" hint={`This month ${money(profile.thisMonthEarning)}`} value={money(profile.overallEarning)}
            onPress={() => router.push("/profile/earnings" as any)} />
          <Row icon="people-outline" label="Attendees" hint={`${profile.repeatedAttendees ?? 0} returning · ${profile.newAttendees ?? 0} new`} value={String(profile.totalAttendees ?? 0)}
            onPress={() => router.push("/profile/attendees" as any)} last />
        </Group>
        </View>
      </ScrollView>

      <PhotosManagerModal visible={photosOpen} onClose={() => setPhotosOpen(false)} photos={photos}
        maxPhotos={20} minPhotos={0} onUpload={uploadPhoto} onDelete={deletePhoto} />

      <Modal visible={previewOpen} transparent animationType="fade" onRequestClose={() => setPreviewOpen(false)}>
        <View style={L.preview}>
          <Pressable style={L.previewClose} onPress={() => setPreviewOpen(false)} accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={palette.white} />
          </Pressable>
          {previewUri && <Image source={{ uri: previewUri }} style={L.previewImg} resizeMode="contain" />}
        </View>
      </Modal>

      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={L.overlay} onPress={() => setMenuOpen(false)}>
          <Pressable style={L.sheet} onPress={() => {}}>
            <Group title="Profile photo">
              <Row icon="image-outline" label="Choose new photo" onPress={() => avatarAction(() => uploadPhoto(null, true))} last={!profile.avatar} />
              {!!profile.avatar && <Row icon="trash-outline" label="Remove photo" danger last onPress={() => avatarAction(() => deletePhoto("", true))} />}
            </Group>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const L = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.violet700 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, textAlign: "center", fontFamily: F.x, fontSize: 17, color: palette.white },
  scroll: { flex: 1, backgroundColor: palette.slate50 },
  content: { paddingBottom: 40 },
  hero: { alignItems: "center", paddingTop: 10, paddingBottom: 56, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: "hidden" },
  blob: { position: "absolute", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)" },
  blobA: { width: 190, height: 190, top: -60, right: -50 },
  blobB: { width: 130, height: 130, bottom: -40, left: -30 },
  ring: { padding: 4, borderRadius: 60, backgroundColor: "rgba(255,255,255,0.35)" },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 3, borderColor: palette.white, backgroundColor: palette.violet100 },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
  camera: { position: "absolute", right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: palette.green700, borderWidth: 2, borderColor: palette.white, alignItems: "center", justifyContent: "center" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, paddingHorizontal: 16 },
  name: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 24, color: palette.white, letterSpacing: -0.4 },
  sub: { fontFamily: F.m, fontSize: 13.5, color: palette.violet100, marginTop: 2, paddingHorizontal: 16, textAlign: "center" },
  body: { paddingHorizontal: 16 },
  stats: { flexDirection: "row", marginTop: -34, marginBottom: 16, backgroundColor: palette.white, borderRadius: 20, shadowColor: palette.violet900, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 14 },
  statLine: { borderLeftWidth: 1, borderLeftColor: palette.slate100 },
  statValue: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 21, color: palette.violet600 },
  statLabel: { fontFamily: F.s, fontSize: 12, color: palette.slate500 },
  card: { backgroundColor: palette.white, borderRadius: 18, borderWidth: 1, borderColor: palette.violet100, padding: 16, marginBottom: 16 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  cardIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  tintGreen: { backgroundColor: palette.green50 },
  cardTitle: { flex: 1, fontFamily: F.x, fontSize: 16, color: palette.slate900 },
  editPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: palette.violet50 },
  link: { fontFamily: F.b, fontSize: 12.5, color: palette.violet600 },
  about: { fontFamily: F.m, fontSize: 14, color: palette.slate700, lineHeight: 21 },
  empty: { fontFamily: F.m, fontSize: 13.5, color: palette.slate400 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: palette.violet50 },
  chipText: { fontFamily: F.b, fontSize: 12.5, color: palette.slate700 },
  photos: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-start", gap: "2%" as any, rowGap: 6 },
  photo: { width: "32%", aspectRatio: 1, borderRadius: 12, overflow: "hidden", backgroundColor: palette.slate100 },
  photoImg: { width: "100%", height: "100%" },
  more: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(15,23,42,0.55)", alignItems: "center", justifyContent: "center" },
  moreText: { fontFamily: "BricolageGrotesque_700Bold", fontSize: 18, color: palette.white },
  preview: { flex: 1, backgroundColor: palette.black, justifyContent: "center" },
  previewClose: { position: "absolute", top: 44, right: 18, zIndex: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  previewImg: { width: "100%", height: "80%" },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.slate50, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 20 },
});
