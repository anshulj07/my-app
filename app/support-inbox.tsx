// All of the user's support chats: one per event, plus a general one.
import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../lib/apiFetch";
import { palette } from "../constants/theme";

type Thread = { eventId: string; title: string; text: string; createdAt: string };

export default function SupportInboxScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  // reload whenever the screen is opened again, e.g. after sending a message
  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const res = await apiFetch(`${API_BASE}/api/support?list=1`, {
          headers: { Authorization: `Bearer ${await tokenRef.current()}` },
        });
        if (!res.ok) throw new Error(String(res.status));
        setThreads((await res.json()).threads);
        setError("");
      } catch {
        setError("Could not load your chats. Check your connection.");
      } finally {
        setLoading(false);
      }
    })();
  }, [API_BASE]));

  const open = (t?: Thread) =>
    router.push({ pathname: "/support" as any, params: t?.eventId ? { eventId: t.eventId, title: t.title } : {} });

  return (
    <View style={[S.screen, { paddingTop: insets.top }]}>
      <View style={S.header}>
        <TouchableOpacity onPress={() => router.back()} style={S.back} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={palette.slate900} />
        </TouchableOpacity>
        <Text style={S.heading}>Support chats</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={palette.violet600} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={threads}
          keyExtractor={(t) => t.eventId || "general"}
          contentContainerStyle={{ padding: 16 }}
          ListEmptyComponent={<Text style={S.empty}>{error || "No support chats yet."}</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={S.row} onPress={() => open(item)} accessibilityRole="button">
              <View style={S.icon}><Ionicons name={item.eventId ? "calendar-outline" : "headset-outline"} size={20} color={palette.violet600} /></View>
              <View style={{ flex: 1 }}>
                <Text style={S.title} numberOfLines={1}>{item.title || (item.eventId ? "Event" : "General")}</Text>
                <Text style={S.preview} numberOfLines={1}>{item.text}</Text>
              </View>
              <Text style={S.date}>{new Date(item.createdAt).toLocaleDateString([], { day: "numeric", month: "short" })}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      <TouchableOpacity style={[S.general, { marginBottom: Math.max(insets.bottom, 16) }]} onPress={() => open()} accessibilityRole="button">
        <Text style={S.generalText}>General question</Text>
      </TouchableOpacity>
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white },
  header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  heading: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  title: { fontSize: 15, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  preview: { marginTop: 2, fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  date: { fontSize: 11, fontFamily: "Figtree_600SemiBold", color: palette.slate400 },
  empty: { marginTop: 40, textAlign: "center", fontSize: 14, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  general: { marginHorizontal: 16, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet600 },
  generalText: { fontSize: 15, fontFamily: "Figtree_700Bold", color: palette.white },
});
