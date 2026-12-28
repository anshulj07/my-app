// app/profile/[clerkUserId].tsx
import { palette } from "../../constants/theme";
import { openReport } from "../../lib/reports";
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, ScrollView, ActivityIndicator,
  Dimensions, RefreshControl,
  TouchableOpacity, Modal, StyleSheet, Share,
} from "react-native";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import Constants from "expo-constants";
import { useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../lib/apiFetch";

const { width: W } = Dimensions.get("window");
const C = { brand: palette.violet600, muted: palette.slate500, ink: palette.slate900, star: palette.amber500 };

type UserProfile = {
  clerkUserId: string;
  name: string;
  username?: string;
  about?: string;
  interests?: string[];
  languages?: string[];
  photos?: string[];
  avatar?: string | null;
  rating?: number;
  eventsHosted?: number;
  totalAttendees?: number;
  reviewsCount?: number;
  city?: string;

  isVerified?: boolean;
};

export default function PublicProfileScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ clerkUserId: string; name?: string; imageUrl?: string }>();
  const targetId = String(params.clerkUserId || "");
  const initialName = String(params.name || "");
  const initialAvatar = String(params.imageUrl || "");

  const API_BASE      = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const isOwnProfile = userId === targetId;

  const load = useCallback(async () => {
    if (!API_BASE || !targetId) { setErr("Invalid profile URL"); setLoading(false); return; }
    setErr(null);
    try {
      const res = await apiFetch(`${API_BASE}/api/profile?clerkUserId=${encodeURIComponent(targetId)}`, {
        headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Failed to load profile");

      setProfile({
        clerkUserId: targetId,
        name: json?.name || initialName || "User",
        username: json?.username || "",
        about: json?.about || "",
        interests: Array.isArray(json?.interests) ? json.interests : [],
        languages: Array.isArray(json?.languages) ? json.languages : [],
        photos: Array.isArray(json?.photos) ? json.photos : [],
        avatar: json?.avatar || (initialAvatar || null),
        rating: json?.rating ?? 0,
        eventsHosted: json?.eventsHosted ?? 0,
        totalAttendees: json?.totalAttendees ?? 0,
        reviewsCount: json?.reviewsCount ?? 0,
        city: json?.city || "",

        isVerified: !!json?.isVerified,
      });
    } catch (e: any) {
      setErr(e?.message || "Failed to load profile");
      setProfile({
        clerkUserId: targetId,
        name: initialName || "User",
        avatar: initialAvatar || null,
        photos: [], interests: [], languages: [],
        rating: 0, eventsHosted: 0, totalAttendees: 0, isVerified: false,
      });
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [API_BASE, EVENT_API_KEY, targetId]);

  useEffect(() => { load(); }, [load]);
  const onRefresh = useCallback(() => { setRefreshing(true); load(); }, [load]);

  const getSafeUri = (val: any): string => (typeof val === "string" ? val : val?.url || "");
  const avatarUri = getSafeUri(profile?.avatar) ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.name || "U")}&background=7c3aed&color=fff&size=200`;

  if (loading && !profile) {
    return (
      <View style={[S.root, S.center]}>
        <ActivityIndicator color={C.brand} size="large" />
      </View>
    );
  }

  const photos = (profile?.photos || []).map(getSafeUri).filter(Boolean);
  const stats = [
    { label: profile?.reviewsCount ? `${profile.reviewsCount} reviews` : "Rating", value: profile?.rating ? profile.rating.toFixed(1) : "New", star: !!profile?.rating },
    { label: "Events hosted", value: String(profile?.eventsHosted ?? 0) },
    { label: "Attendees", value: String(profile?.totalAttendees ?? 0) },
  ];
  const share = () => Share.share({ message: `${profile?.name}${profile?.username ? ` (@${profile.username})` : ""}` }).catch(() => {});

  return (
    <View style={S.root}>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.brand} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        <LinearGradient colors={[palette.violet400, palette.violet600]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: insets.top + 120 }} />

        <View style={S.body}>
          <TouchableOpacity activeOpacity={0.9} onPress={() => setPreviewPhoto(avatarUri)} style={S.avatarWrap}>
            <Image source={{ uri: avatarUri }} style={S.avatar} contentFit="cover" transition={150} />
          </TouchableOpacity>

          <View style={S.nameRow}>
            <Text style={S.name} numberOfLines={1}>{profile?.name || "User"}</Text>
            {profile?.isVerified && <Ionicons name="checkmark-circle" size={20} color={C.brand} />}
          </View>
          <Text style={S.handle}>
            {[profile?.username && `@${profile.username}`, profile?.city].filter(Boolean).join("  ·  ")}
          </Text>
          {isOwnProfile && <Text style={S.you}>This is your public profile</Text>}

          <View style={S.stats}>
            {stats.map((st, i) => (
              <View key={st.label} style={[S.stat, i > 0 && S.statLine]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {st.star && <Ionicons name="star" size={16} color={C.star} />}
                  <Text style={S.statValue}>{st.value}</Text>
                </View>
                <Text style={S.statLabel}>{st.label}</Text>
              </View>
            ))}
          </View>

          {!!profile?.about && (
            <>
              <Text style={S.section}>About</Text>
              <Text style={S.about}>{profile.about}</Text>
            </>
          )}

          {!!profile?.interests?.length && (
            <>
              <Text style={S.section}>Interests</Text>
              <View style={S.chips}>
                {profile.interests.map((tag) => (
                  <View key={tag} style={S.chip}><Text style={S.chipText}>{tag}</Text></View>
                ))}
              </View>
            </>
          )}

          {!!profile?.languages?.length && (
            <>
              <Text style={S.section}>Speaks</Text>
              <View style={S.chips}>
                {profile.languages.map((l) => (
                  <View key={l} style={[S.chip, S.chipPlain]}><Text style={[S.chipText, { color: C.ink }]}>{l}</Text></View>
                ))}
              </View>
            </>
          )}

          {photos.length > 0 && (
            <>
              <Text style={S.section}>Moments</Text>
              <View style={S.grid}>
                {photos.map((uri, i) => (
                  <TouchableOpacity key={`${uri}-${i}`} activeOpacity={0.88} onPress={() => setPreviewPhoto(uri)} style={S.photo}>
                    <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {!profile?.about && !profile?.interests?.length && !photos.length && !err && (
            <Text style={S.empty}>{profile?.name} hasn't added profile details yet.</Text>
          )}
          {err && (
            <TouchableOpacity onPress={onRefresh}><Text style={[S.empty, { color: palette.red600 }]}>{err}. Tap to retry.</Text></TouchableOpacity>
          )}
        </View>
        {targetId !== userId && (
          <Text accessibilityRole="button" style={[S.empty, { color: palette.red600 }]} onPress={() => openReport({ category: "user", targetUserId: targetId, subject: "this user's profile" })}>
            Report user
          </Text>
        )}
      </ScrollView>

      <View style={[S.topBar, { top: insets.top + 8 }]}>
        <TouchableOpacity style={S.round} onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={C.ink} />
        </TouchableOpacity>
        <TouchableOpacity style={S.round} onPress={share} accessibilityLabel="Share">
          <Ionicons name="share-social-outline" size={20} color={C.ink} />
        </TouchableOpacity>
      </View>

      <Modal visible={!!previewPhoto} transparent animationType="fade" onRequestClose={() => setPreviewPhoto(null)}>
        <View style={S.previewOverlay}>
          <TouchableOpacity style={S.previewClose} onPress={() => setPreviewPhoto(null)} accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={palette.white} />
          </TouchableOpacity>
          {previewPhoto && <Image source={{ uri: previewPhoto }} style={S.previewImg} contentFit="contain" />}
        </View>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  center: { alignItems: "center", justifyContent: "center" },
  topBar: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.92)" },
  body: { marginTop: -24, paddingHorizontal: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: palette.white },
  avatarWrap: { alignSelf: "center", marginTop: -54, width: 112, height: 112, borderRadius: 56, borderWidth: 4, borderColor: palette.white, backgroundColor: palette.violet100, overflow: "hidden" },
  avatar: { width: "100%", height: "100%" },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 12 },
  name: { flexShrink: 1, fontSize: 24, fontFamily: "Figtree_700Bold", color: C.ink },
  handle: { marginTop: 2, textAlign: "center", fontSize: 14, fontFamily: "Figtree_500Medium", color: C.muted },
  you: { marginTop: 6, textAlign: "center", fontSize: 12, fontFamily: "Figtree_600SemiBold", color: C.brand },
  stats: { flexDirection: "row", marginTop: 18, paddingVertical: 14, borderRadius: 20, backgroundColor: palette.slate50 },
  stat: { flex: 1, alignItems: "center" },
  statLine: { borderLeftWidth: 1, borderLeftColor: palette.slate200 },
  statValue: { fontSize: 20, fontFamily: "Figtree_700Bold", color: C.ink },
  statLabel: { marginTop: 2, fontSize: 12, fontFamily: "Figtree_500Medium", color: C.muted },
  section: { marginTop: 24, marginBottom: 10, fontSize: 18, fontFamily: "Figtree_700Bold", color: C.ink },
  about: { fontSize: 15, lineHeight: 23, fontFamily: "Figtree_400Regular", color: palette.slate700 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 999, justifyContent: "center", backgroundColor: palette.violet50 },
  chipPlain: { backgroundColor: palette.slate100 },
  chipText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: C.brand },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photo: { width: (W - 40 - 10) / 2, aspectRatio: 1, borderRadius: 18, overflow: "hidden", backgroundColor: palette.slate100 },
  empty: { marginTop: 32, textAlign: "center", fontSize: 14, fontFamily: "Figtree_500Medium", color: C.muted },
  previewOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", justifyContent: "center", alignItems: "center" },
  previewImg: { width: "100%", height: "80%" },
  previewClose: { position: "absolute", top: 50, right: 20, padding: 10 },
});
