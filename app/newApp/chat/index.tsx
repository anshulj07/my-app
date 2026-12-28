// app/newApp/chat/index.tsx
import { palette } from "../../../constants/theme";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, FlatList, TouchableOpacity, Image, TextInput,
  StyleSheet, ActivityIndicator, RefreshControl, Platform, StatusBar,
  Alert
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth, useUser } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../../lib/apiFetch";

const C = { white: palette.white, ink: palette.slate900, muted: palette.slate500, accent: palette.violet600 };

type Conversation = {
  otherUserId: string; otherName: string; otherAvatar: string;
  lastMessage: string; lastMessageAt: string; unreadCount: number; isVerified?: boolean; lastFromMe?: boolean; lastStatus?: string; isGroup?: boolean;
};

function fmtTime(iso: string) {
  if (!iso) return "";
  const d = new Date(iso), now = new Date();
  if (!Number.isFinite(d.getTime())) return "";
  const diff = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000); // calendar days
  if (diff === 0) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ChatListScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const { user } = useUser();
  const onboardingComplete = user?.unsafeMetadata?.onboardingComplete === true;
  const API_BASE      = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search,     setSearch]     = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchConversations = useCallback(async () => {
    if (!API_BASE || !userId) return;
    try {
      const res  = await apiFetch(
        `${API_BASE}/api/messages/conversations?clerkUserId=${encodeURIComponent(userId)}`,
        { headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined }
      );
      const json = await res.json().catch(() => null);
      if (res.ok && Array.isArray(json?.conversations)) setConversations(json.conversations);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  }, [API_BASE, EVENT_API_KEY, userId]);

  useEffect(() => {
    fetchConversations();
    pollRef.current = setInterval(fetchConversations, 10000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchConversations]);

  const onRefresh = useCallback(() => { setRefreshing(true); fetchConversations(); }, [fetchConversations]);

  const openChat = (conv: Conversation) => {
    router.push({
      pathname: "/newApp/chat/[userId]" as any,
      params: { userId: conv.otherUserId, name: conv.otherName, avatarUrl: conv.otherAvatar, isVerified: String(conv.isVerified), isGroup: String(!!conv.isGroup) },
    });
  };

  const promptDelete = (otherId: string, otherName: string, isGroup?: boolean) => {
    Alert.alert(
      "Delete Chat",
      `Are you sure you want to delete your chat with ${otherName}? This will only remove it from your device.`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            try {
              await apiFetch(`${API_BASE}/api/messages`, {
                method: "DELETE",
                headers: { 
                  "Content-Type": "application/json", 
                  ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}) 
                },
                body: JSON.stringify({ fromClerkUserId: userId, ...(isGroup ? { groupId: otherId } : { toClerkUserId: otherId }) })
              });
              fetchConversations();
            } catch (err) {
              console.error(err);
            }
          }
        }
      ]
    );
  };

  const q = search.trim().toLowerCase();
  const unreadChats = conversations.filter((c) => c.unreadCount > 0).length;
  const filtered = conversations.filter((c) =>
    (!onlyUnread || c.unreadCount > 0) &&
    (!q || c.otherName.toLowerCase().includes(q) || (c.lastMessage || "").toLowerCase().includes(q)));
  const TOP = (Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0) + 10;

  return (
    <View style={[S.screen, { paddingTop: TOP }]}>
      <StatusBar barStyle="dark-content" />

      <Text style={S.title}>Messages</Text>

      <View style={S.search}>
        <Ionicons name="search-outline" size={18} color={C.muted} />
        <TextInput style={S.searchInput} placeholder="Search people or messages" placeholderTextColor={C.muted} value={search} onChangeText={setSearch} />
        {!!search && (
          <TouchableOpacity onPress={() => setSearch("")} hitSlop={12} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={C.muted} />
          </TouchableOpacity>
        )}
      </View>

      <View style={S.chips}>
        {[{ label: "All", value: false }, { label: unreadChats ? `Unread ${unreadChats}` : "Unread", value: true }].map((c) => (
          <TouchableOpacity key={String(c.value)} style={[S.chip, onlyUnread === c.value && S.chipOn]} onPress={() => setOnlyUnread(c.value)}>
            <Text style={[S.chipText, onlyUnread === c.value && { color: C.white }]}>{c.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={C.accent} size="large" style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.otherUserId}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.accent} />}
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={S.empty}>
              <View style={S.emptyIcon}><Ionicons name="chatbubbles-outline" size={36} color={C.accent} /></View>
              <Text style={S.emptyTitle}>{q ? "No matches" : onlyUnread ? "All caught up" : "No messages yet"}</Text>
              <Text style={S.emptyText}>
                {q ? "Try another name or word." : onlyUnread ? "You have read everything." : "Join an event to start chatting with its host."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const unread = item.unreadCount > 0;
            return (
              <TouchableOpacity style={S.row} onPress={() => openChat(item)} onLongPress={() => promptDelete(item.otherUserId, item.otherName, item.isGroup)} activeOpacity={0.7}>
                <View style={S.avatar}>
                  <Text style={S.initial}>{item.otherName[0]?.toUpperCase()}</Text>
                  {!!item.otherAvatar && <Image source={{ uri: item.otherAvatar }} style={StyleSheet.absoluteFill} />}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={S.line}>
                    <View style={S.nameRow}>
                      <Text style={S.name} numberOfLines={1}>{item.otherName}</Text>
                      {item.isVerified && <Ionicons name="checkmark-circle" size={14} color={C.accent} />}
                    </View>
                    <Text style={[S.time, unread && { color: C.accent }]}>{fmtTime(item.lastMessageAt)}</Text>
                  </View>
                  <View style={S.line}>
                    {item.lastFromMe && (
                      <Ionicons name={item.lastStatus === "read" ? "checkmark-done" : "checkmark"} size={15}
                        color={item.lastStatus === "read" ? C.accent : C.muted} style={{ marginTop: 3, marginRight: -6 }} />
                    )}
                    <Text style={[S.last, unread && S.lastUnread]} numberOfLines={1}>{item.lastFromMe ? "You: " : ""}{item.lastMessage || "Say hi!"}</Text>
                    {unread && <View style={S.badge}><Text style={S.badgeText}>{item.unreadCount}</Text></View>}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white },
  title: { paddingHorizontal: 20, fontSize: 26, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, height: 46, marginHorizontal: 20, marginTop: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: palette.slate100 },
  searchInput: { flex: 1, padding: 0, fontSize: 15, fontFamily: "Figtree_500Medium", color: palette.slate900 },
  chips: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
  chip: { height: 36, paddingHorizontal: 16, borderRadius: 999, justifyContent: "center", backgroundColor: palette.slate100 },
  chipOn: { backgroundColor: palette.violet600 },
  chipText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.slate700 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 12 },
  avatar: { width: 54, height: 54, borderRadius: 27, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: palette.violet100 },
  initial: { fontSize: 20, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  nameRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4 },
  name: { flexShrink: 1, fontSize: 16, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  time: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate400 },
  last: { flex: 1, marginTop: 3, fontSize: 14, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  lastUnread: { fontFamily: "Figtree_600SemiBold", color: palette.slate900 },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet600 },
  badgeText: { fontSize: 11, fontFamily: "Figtree_700Bold", color: palette.white },
  empty: { alignItems: "center", paddingTop: 70, paddingHorizontal: 40 },
  emptyIcon: { width: 80, height: 80, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  emptyTitle: { marginTop: 14, fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  emptyText: { marginTop: 6, textAlign: "center", fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate500 },
});
