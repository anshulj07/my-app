// In-app chat with the support team.
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../lib/apiFetch";
import { palette } from "../constants/theme";
import type { SupportKind } from "../lib/support";

type Message = { id: string; from: "user" | "support"; auto?: boolean; text: string; createdAt: string };

const TOPICS: Record<SupportKind | "general", string[]> = {
  general: ["Payment or refund problem", "Login or account problem", "App is not working", "Report someone"],
  hosting: ["My event is in review or rejected", "Guest check-in not working", "Payout or earnings", "I need to cancel or change my event", "Problem with a guest"],
  going: ["Payment or refund problem", "Check-in OTP not working", "I want to cancel my booking", "Venue or time is wrong", "Report the host or event"],
  past: ["I want a refund", "The event did not happen", "It was not as described", "Report the host or event", "Problem with my review"],
  report: ["Fake or misleading event", "Host behaved badly", "Asked to pay outside the app", "I felt unsafe", "Something else"],
};

export default function SupportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const { context, eventId, kind, title } = useLocalSearchParams<{ context?: string; eventId?: string; kind?: SupportKind; title?: string }>();
  const eventTitle = title || context?.match(/^Event: (.+)$/m)?.[1] || "";
  const topics = TOPICS[kind || "general"] || TOPICS.general;
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;

  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  // what the user opened help from; sent once, for the team only
  const contextRef = useRef(context);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<FlatList<Message>>(null);
  // getToken changes identity between renders; a ref keeps polling from restarting
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  const request = useCallback(async (init?: RequestInit) => {
    const token = await tokenRef.current();
    // each event has its own chat; no eventId is the general one
    const query = !init && eventId ? `?eventId=${encodeURIComponent(eventId)}` : "";
    const res = await apiFetch(`${API_BASE}/api/support${query}`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }, [API_BASE, eventId]);

  const load = useCallback(async () => {
    try {
      setMessages((await request()).messages);
      setError("");
    } catch {
      setError("Could not reach support. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const send = async (value = text) => {
    const trimmed = value.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await request({ method: "POST", body: JSON.stringify({ text: trimmed, eventId, title: eventTitle, context: contextRef.current }) });
      contextRef.current = undefined;
      setText("");
      await load();
    } catch {
      setError("Message not sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={[S.screen, { paddingTop: insets.top }]}>
      <View style={S.header}>
        <TouchableOpacity onPress={() => router.back()} style={S.back} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={palette.slate900} />
        </TouchableOpacity>
        <View style={S.avatar}><Ionicons name="headset-outline" size={20} color={palette.violet600} /></View>
        <View style={{ flex: 1, alignItems: "flex-start" }}>
          <Text style={S.name}>Support</Text>
          <Text style={S.sub} numberOfLines={1}>{eventTitle || "We reply here in the app"}</Text>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {loading ? (
          <View style={S.center}><ActivityIndicator size="large" color={palette.violet600} /></View>
        ) : messages.length === 0 ? (
          <View style={S.center}>
            <Text style={S.emptyTitle}>How can we help?</Text>
            <Text style={S.sub}>Pick a topic or type your message.</Text>
            <View style={S.topics}>
              {topics.map((topic) => (
                <TouchableOpacity key={topic} style={S.topic} disabled={sending} onPress={() => send(topic)} accessibilityRole="button">
                  <Text style={S.topicText}>{topic}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: 14 }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            renderItem={({ item }) => {
              const mine = item.from === "user";
              return (
                <View style={[S.row, mine && { justifyContent: "flex-end" }]}>
                  <View style={[S.bubble, mine ? S.mine : S.theirs]}>
                    {item.auto && <Text style={S.autoTag}>AI assistant</Text>}
                    <Text style={[S.bubbleText, mine && { color: palette.white }]}>{item.text}</Text>
                    <Text style={[S.time, mine && { color: palette.violet200 }]}>
                      {new Date(item.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {!!error && <Text style={S.error}>{error}</Text>}

        {messages.length > 0 && !text && (
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={S.chips}>
              {topics.map((topic) => (
                <TouchableOpacity key={topic} style={[S.topic, S.chip]} disabled={sending} onPress={() => send(topic)} accessibilityRole="button">
                  <Text style={S.topicText}>{topic}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={[S.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TextInput
            style={S.input}
            placeholder="Message"
            placeholderTextColor={palette.slate400}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity
            onPress={() => send()}
            disabled={!text.trim() || sending}
            style={[S.send, (!text.trim() || sending) && { backgroundColor: palette.slate300 }]}
            accessibilityLabel="Send"
          >
            {sending ? <ActivityIndicator color={palette.white} size="small" /> : <Ionicons name="send" size={18} color={palette.white} />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white },
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  name: { fontSize: 16, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  sub: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500, textAlign: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 6 },
  emptyTitle: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  row: { flexDirection: "row", marginBottom: 8 },
  bubble: { maxWidth: "80%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18 },
  mine: { backgroundColor: palette.violet600 },
  theirs: { backgroundColor: palette.slate100 },
  bubbleText: { fontSize: 15, lineHeight: 21, fontFamily: "Figtree_500Medium", color: palette.slate900 },
  time: { marginTop: 3, fontSize: 10, fontFamily: "Figtree_600SemiBold", color: palette.slate400 },
  chips: { gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  chip: { paddingVertical: 9, borderRadius: 999 },
  topics: { alignSelf: "stretch", gap: 8, marginTop: 16 },
  topic: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: palette.violet50 },
  topicText: { fontSize: 14, fontFamily: "Figtree_600SemiBold", color: palette.violet600, textAlign: "center" },
  autoTag: { fontSize: 11, fontFamily: "Figtree_700Bold", color: palette.violet600, marginBottom: 2 },
  error: { paddingHorizontal: 16, paddingVertical: 6, fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.red600 },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.slate100 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 23, fontSize: 15, fontFamily: "Figtree_500Medium", color: palette.slate900, backgroundColor: palette.slate100 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet600 },
});
