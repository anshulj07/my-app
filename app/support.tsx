// In-app chat with the support team.
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, Image, Keyboard, Linking, KeyboardAvoidingView, ScrollView, StyleSheet, Modal, Pressable,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as ImagePicker from "expo-image-picker";
import { apiFetch } from "../lib/apiFetch";
import { palette } from "../constants/theme";
import type { SupportKind } from "../lib/support";

type Message = {
  id: string; from: "user" | "support"; auto?: boolean; text: string; createdAt: string;
  attachment?: { url: string; name: string; type: string };
};
type Picked = { name: string; base64: string };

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
  const [file, setFile] = useState<Picked | null>(null);
  const [drawer, setDrawer] = useState(false); // camera or gallery
  // shown at once, while the server is still saving it and writing the reply
  const [pending, setPending] = useState<{ text: string; known: Set<string> } | null>(null);
  // with the keyboard up, the space for the navigation bar is not needed
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      setKeyboardOpen(true);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 100); // after the list has resized
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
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
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || String(res.status));
    return res.json();
  }, [API_BASE, eventId]);

  const load = useCallback(async () => {
    try {
      const next: Message[] = (await request()).messages;
      // keep the old list when nothing changed, so the 8 second poll does not redraw the chat
      setMessages((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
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

  // opens the phone's own camera or gallery
  const pickPhoto = async (from: "camera" | "gallery") => {
    setError("");
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, base64: true };
    try {
      if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        return setError("Allow camera access in your phone settings to take a photo.");
      }
      const result = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const photo = result.canceled ? null : result.assets[0];
      if (photo?.base64) setFile({ name: photo.fileName || "photo.jpg", base64: photo.base64 });
    } catch {
      setError("Could not get that photo.");
    }
  };

  // a topic button passes its own words and leaves a chosen file waiting
  const send = async (value?: string) => {
    const trimmed = (value ?? text).trim();
    const attached = value === undefined ? file : null;
    if ((!trimmed && !attached) || sending) return;
    setError("");
    setSending(true);
    setPending({ text: trimmed || "📎 Attachment", known: new Set(messages.map((m) => m.id)) });
    if (value === undefined) { setText(""); setFile(null); }
    try {
      await request({ method: "POST", body: JSON.stringify({ text: trimmed, file: attached, eventId, title: eventTitle, context: contextRef.current }) });
      contextRef.current = undefined;
      await load();
    } catch (e) {
      const reason = e instanceof Error && isNaN(Number(e.message)) ? e.message : "";
      setError(reason || "Message not sent. Please try again.");
      if (value === undefined) { setText((current) => current || trimmed); setFile((current) => current || attached); } // give it back
    } finally {
      setPending(null);
      setSending(false);
    }
  };

  // the 8 second poll can bring the saved copy back before the reply is ready
  const saved = pending && messages.some((m) => m.from === "user" && m.text === pending.text && !pending.known.has(m.id));
  const shown: Message[] = pending && !saved
    ? [...messages, { id: "pending", from: "user", text: pending.text, createdAt: new Date().toISOString() }]
    : messages;

  // a topic already sent in this chat is not suggested again
  const unsent = topics.filter((topic) => !shown.some((m) => m.from === "user" && m.text === topic));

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

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {loading ? (
          <View style={S.center}><ActivityIndicator size="large" color={palette.violet600} /></View>
        ) : shown.length === 0 ? (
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
            data={shown}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: 14 }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            onLayout={() => listRef.current?.scrollToEnd({ animated: false })} // the keyboard resizes the list
            renderItem={({ item }) => {
              const mine = item.from === "user";
              return (
                <View style={[S.row, mine && { justifyContent: "flex-end" }]}>
                  <View style={[S.bubble, mine ? S.mine : S.theirs]}>
                    {item.auto && <Text style={S.autoTag}>AI assistant</Text>}
                    {item.attachment && (
                      <TouchableOpacity onPress={() => Linking.openURL(item.attachment!.url)} accessibilityRole="link" accessibilityLabel={`Open ${item.attachment.name}`}>
                        {item.attachment.type.startsWith("image/") ? (
                          <Image source={{ uri: item.attachment.url }} style={S.photo} />
                        ) : (
                          <Text style={[S.bubbleText, S.fileLink, mine && { color: palette.white }]}>📄 {item.attachment.name}</Text>
                        )}
                      </TouchableOpacity>
                    )}
                    <Text style={[S.bubbleText, mine && { color: palette.white }]}>{item.text}</Text>
                    <Text style={[S.time, mine && { color: palette.violet200 }]}>
                      {new Date(item.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            }}
            ListFooterComponent={sending ? <Text style={S.typing}>Support is typing…</Text> : undefined}
          />
        )}

        {!!error && <Text style={S.error}>{error}</Text>}

        {messages.length > 0 && !text && !keyboardOpen && unsent.length > 0 && (
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={S.chips}>
              {unsent.map((topic) => (
                <TouchableOpacity key={topic} style={[S.topic, S.chip]} disabled={sending} onPress={() => send(topic)} accessibilityRole="button">
                  <Text style={S.topicText}>{topic}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {file && (
          <View style={S.fileChip}>
            <Ionicons name="attach" size={16} color={palette.violet600} />
            <Text style={S.fileName} numberOfLines={1}>{file.name}</Text>
            <TouchableOpacity onPress={() => setFile(null)} hitSlop={12} accessibilityLabel="Remove attachment">
              <Ionicons name="close-circle" size={20} color={palette.slate400} />
            </TouchableOpacity>
          </View>
        )}

        <View style={[S.inputBar, { paddingBottom: keyboardOpen ? 10 : Math.max(insets.bottom, 10) }]}>
          <TouchableOpacity onPress={() => { Keyboard.dismiss(); setDrawer(true); }} disabled={sending} style={S.attach} accessibilityLabel="Attach a photo">
            <Ionicons name="attach" size={24} color={palette.violet600} />
          </TouchableOpacity>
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
            disabled={(!text.trim() && !file) || sending}
            style={[S.send, ((!text.trim() && !file) || sending) && { backgroundColor: palette.slate300 }]}
            accessibilityLabel="Send"
          >
            {sending ? <ActivityIndicator color={palette.white} size="small" /> : <Ionicons name="send" size={18} color={palette.white} />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={drawer} transparent animationType="slide" onRequestClose={() => setDrawer(false)}>
        <Pressable style={S.scrim} onPress={() => setDrawer(false)} accessibilityLabel="Close">
          <Pressable style={[S.drawer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={S.grabberRow}><View style={S.grabber} /></View>
            {([["camera", "camera-outline", "Camera"], ["gallery", "image-outline", "Gallery"]] as const).map(([from, icon, label]) => (
              <TouchableOpacity key={from} style={S.option} onPress={() => { setDrawer(false); pickPhoto(from); }} accessibilityRole="button">
                <View style={S.optionIcon}><Ionicons name={icon} size={24} color={palette.violet600} /></View>
                <Text style={S.optionText}>{label}</Text>
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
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
  typing: { marginLeft: 4, fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.slate400 },
  attach: { width: 36, height: 46, alignItems: "center", justifyContent: "center" },
  fileChip: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 12, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.violet50 },
  fileName: { flex: 1, fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.slate900 },
  photo: { width: 200, height: 200, borderRadius: 12, marginBottom: 6, backgroundColor: palette.slate200 },
  fileLink: { textDecorationLine: "underline", marginBottom: 4 },
  scrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.35)" },
  drawer: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 48, paddingTop: 10, backgroundColor: palette.white, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  grabberRow: { width: "100%", alignItems: "center", marginBottom: -28 },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: palette.slate200 },
  option: { alignItems: "center", gap: 6 },
  optionIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  optionText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.slate900 },
  autoTag: { fontSize: 11, fontFamily: "Figtree_700Bold", color: palette.violet600, marginBottom: 2 },
  error: { paddingHorizontal: 16, paddingVertical: 6, fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.red600 },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.slate100 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 23, fontSize: 15, fontFamily: "Figtree_500Medium", color: palette.slate900, backgroundColor: palette.slate100 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet600 },
});
