// // app/newApp/chat/[userId].tsx
// // WhatsApp-style 1-on-1 DM conversation screen
// // Params: userId (clerkUserId of other person), name, avatarUrl

// import React, { useCallback, useEffect, useRef, useState } from "react";
// import {
//   View, Text, TextInput, TouchableOpacity, FlatList,
//   KeyboardAvoidingView, Platform, StyleSheet, Image,
//   ActivityIndicator, StatusBar, Pressable,
// } from "react-native";
// import { useLocalSearchParams, useRouter } from "expo-router";
// import { useAuth } from "@clerk/clerk-expo";
// import Constants from "expo-constants";
// import Ionicons from "@expo/vector-icons/Ionicons";
// import { apiFetch } from "../../../lib/apiFetch";

// const COLORS = {
//   bg:         "#FFF7FA",
//   brand:      "#FF4D6D",
//   brandSoft:  "#FFF1F5",
//   myBubble:   "#FF4D6D",
//   theirBubble:"#FFFFFF",
//   text:       "#111827",
//   muted:      "#6B7280",
//   border:     "#F1F5F9",
//   inputBg:    "#FFFFFF",
// };

// type Message = {
//   _id:             string;
//   fromClerkUserId: string;
//   toClerkUserId:   string;
//   text:            string;
//   createdAt:       string;
//   status:          "sent" | "delivered" | "read";
// };

// function fmtTime(iso: string) {
//   const d = new Date(iso);
//   if (!Number.isFinite(d.getTime())) return "";
//   return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
// }

// function fmtDateSeparator(iso: string) {
//   const d   = new Date(iso);
//   const now = new Date();
//   if (!Number.isFinite(d.getTime())) return "";
//   const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
//   if (diffDays === 0) return "Today";
//   if (diffDays === 1) return "Yesterday";
//   return d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
// }

// function sameDay(a: string, b: string) {
//   return new Date(a).toDateString() === new Date(b).toDateString();
// }

// export default function ChatDMScreen() {
//   const router = useRouter();
//   const { userId } = useAuth();
//   const params = useLocalSearchParams<{ userId: string; name?: string; avatarUrl?: string }>();

//   const otherId    = String(params.userId || "");
//   const otherName  = String(params.name || "User");
//   const otherAvatar= String(params.avatarUrl || "");

//   const API_BASE      = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
//   const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

//   const [messages,  setMessages]  = useState<Message[]>([]);
//   const [text,      setText]      = useState("");
//   const [loading,   setLoading]   = useState(true);
//   const [sending,   setSending]   = useState(false);

//   const flatRef    = useRef<FlatList>(null);
//   const pollRef    = useRef<ReturnType<typeof setInterval> | null>(null);
//   const inputRef   = useRef<React.ComponentRef<typeof TextInput>>(null);

//   // ── Fetch messages ────────────────────────────────────────────
//   const fetchMessages = useCallback(async () => {
//     if (!API_BASE || !userId || !otherId) return;
//     try {
//       const res  = await apiFetch(
//         `${API_BASE}/api/messages?fromClerkUserId=${encodeURIComponent(userId)}&toClerkUserId=${encodeURIComponent(otherId)}`,
//         { headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined }
//       );
//       const json = await res.json().catch(() => null);
//       if (res.ok && Array.isArray(json?.messages)) {
//         setMessages(json.messages);
//       }
//     } catch {}
//     finally { setLoading(false); }
//   }, [API_BASE, EVENT_API_KEY, userId, otherId]);

//   useEffect(() => {
//     fetchMessages();
//     // Poll every 8s
//     pollRef.current = setInterval(fetchMessages, 8000);
//     return () => { if (pollRef.current) clearInterval(pollRef.current); };
//   }, [fetchMessages]);

//   // Auto-scroll to bottom when messages update
//   useEffect(() => {
//     if (messages.length > 0) {
//       setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
//     }
//   }, [messages.length]);

//   // ── Send message ─────────────────────────────────────────────
//   const sendMessage = async () => {
//     const trimmed = text.trim();
//     if (!trimmed || !API_BASE || !userId || !otherId || sending) return;

//     // Optimistic
//     const tempId = `temp_${Date.now()}`;
//     const optimistic: Message = {
//       _id:             tempId,
//       fromClerkUserId: userId,
//       toClerkUserId:   otherId,
//       text:            trimmed,
//       createdAt:       new Date().toISOString(),
//       status:          "sent",
//     };
//     setMessages(prev => [...prev, optimistic]);
//     setText("");
//     setSending(true);
//     setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 60);

//     try {
//       await apiFetch(`${API_BASE}/api/messages`, {
//         method: "POST",
//         headers: {
//           "Content-Type": "application/json",
//           ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
//         },
//         body: JSON.stringify({
//           fromClerkUserId: userId,
//           toClerkUserId:   otherId,
//           text:            trimmed,
//         }),
//       });
//       await fetchMessages(); // Refresh to get real _id
//     } catch {
//       // Revert optimistic on failure
//       setMessages(prev => prev.filter(m => m._id !== tempId));
//       setText(trimmed);
//     } finally {
//       setSending(false);
//     }
//   };

//   const avatarFallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(otherName)}&background=FF4D6D&color=fff&size=80`;

//   // ── Render message bubble ─────────────────────────────────────
//   const renderItem = ({ item, index }: { item: Message; index: number }) => {
//     const isMe   = item.fromClerkUserId === userId;
//     const showDate = index === 0 || !sameDay(messages[index - 1].createdAt, item.createdAt);
//     const isTemp = item._id.startsWith("temp_");

//     return (
//       <>
//         {showDate && (
//           <View style={s.dateSep}>
//             <Text style={s.dateSepText}>{fmtDateSeparator(item.createdAt)}</Text>
//           </View>
//         )}
//         <View style={[s.bubbleRow, isMe ? s.bubbleRowMe : s.bubbleRowThem]}>
//           {/* Other person's avatar — only show on their side */}
//           {!isMe && (
//             <Image
//               source={{
//                 uri: typeof (otherAvatar || avatarFallback) === "string"
//                   ? (otherAvatar || avatarFallback)
//                   : (otherAvatar as any)?.url || avatarFallback
//               }}
//               style={s.bubbleAvatar}
//             />
//           )}
//           <View style={[s.bubble, isMe ? s.bubbleMe : s.bubbleThem]}>
//             <Text style={[s.bubbleText, isMe ? s.bubbleTextMe : s.bubbleTextThem]}>
//               {item.text}
//             </Text>
//             <View style={s.bubbleMeta}>
//               <Text style={[s.bubbleTime, isMe && { color: "rgba(255,255,255,0.65)" }]}>
//                 {fmtTime(item.createdAt)}
//               </Text>
//               {/* Read receipts — only for my messages */}
//               {isMe && (
//                 <Ionicons
//                   name={item.status === "read" ? "checkmark-done" : "checkmark"}
//                   size={13}
//                   color={item.status === "read" ? "#93C5FD" : "rgba(255,255,255,0.55)"}
//                   style={{ marginLeft: 3 }}
//                 />
//               )}
//               {isMe && isTemp && (
//                 <ActivityIndicator size={10} color="rgba(255,255,255,0.5)" style={{ marginLeft: 3 }} />
//               )}
//             </View>
//           </View>
//         </View>
//       </>
//     );
//   };

//   const TOP_PAD = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

//   return (
//     <View style={[s.screen, { paddingTop: TOP_PAD }]}>
//       <StatusBar barStyle="dark-content" />

//       {/* ── Header ── */}
//       <View style={s.header}>
//         <TouchableOpacity onPress={() => router.back()} style={s.backBtn} hitSlop={12}>
//           <Ionicons name="chevron-back" size={22} color={COLORS.brand} />
//         </TouchableOpacity>

//         <Pressable
//           onPress={() => router.push({
//             pathname: "/profile/[clerkUserId]" as any,
//             params: { clerkUserId: otherId, name: otherName, imageUrl: otherAvatar },
//           })}
//           style={s.headerProfile}
//         >
//           <Image
//             source={{
//               uri: typeof (otherAvatar || avatarFallback) === "string"
//                 ? (otherAvatar || avatarFallback)
//                 : (otherAvatar as any)?.url || avatarFallback
//             }}
//             style={s.headerAvatar}
//           />
//           <View>
//             <Text style={s.headerName} numberOfLines={1}>{otherName}</Text>
//             <Text style={s.headerSub}>Tap to view profile</Text>
//           </View>
//         </Pressable>

//         {/* Optional: video/call icons in future */}
//         <View style={{ width: 40 }} />
//       </View>

//       {/* ── Messages ── */}
//       <KeyboardAvoidingView
//         style={{ flex: 1 }}
//         behavior={Platform.OS === "ios" ? "padding" : undefined}
//         keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
//       >
//         {loading ? (
//           <View style={s.center}>
//             <ActivityIndicator color={COLORS.brand} size="large" />
//           </View>
//         ) : messages.length === 0 ? (
//           <View style={s.center}>
//             <View style={s.emptyIcon}>
//               <Ionicons name="chatbubbles-outline" size={40} color={COLORS.brand} style={{ opacity: 0.4 }} />
//             </View>
//             <Text style={s.emptyTitle}>No messages yet</Text>
//             <Text style={s.emptySub}>Say hi to {otherName}! 👋</Text>
//           </View>
//         ) : (
//           <FlatList
//             ref={flatRef}
//             data={messages}
//             keyExtractor={(item) => item._id}
//             renderItem={renderItem}
//             contentContainerStyle={s.messageList}
//             showsVerticalScrollIndicator={false}
//             onLayout={() => flatRef.current?.scrollToEnd({ animated: false })}
//           />
//         )}

//         {/* ── Input bar ── */}
//         <View style={s.inputBar}>
//           <TextInput
//             ref={inputRef}
//             style={s.input}
//             placeholder={`Message ${otherName}...`}
//             placeholderTextColor={COLORS.muted}
//             value={text}
//             onChangeText={setText}
//             multiline
//             maxLength={1000}
//             returnKeyType="default"
//           />
//           <TouchableOpacity
//             onPress={sendMessage}
//             disabled={!text.trim() || sending}
//             style={[s.sendBtn, (!text.trim() || sending) && s.sendBtnDisabled]}
//             activeOpacity={0.8}
//           >
//             <Ionicons name="send" size={18} color="#fff" />
//           </TouchableOpacity>
//         </View>
//       </KeyboardAvoidingView>
//     </View>
//   );
// }

// const s = StyleSheet.create({
//   screen: { flex: 1, backgroundColor: COLORS.bg },

//   // Header
//   header: {
//     flexDirection: "row", alignItems: "center",
//     paddingHorizontal: 12, paddingVertical: 10,
//     backgroundColor: COLORS.bg,
//     borderBottomWidth: 1, borderBottomColor: COLORS.border,
//     gap: 10,
//   },
//   backBtn: {
//     width: 36, height: 36, borderRadius: 12,
//     alignItems: "center", justifyContent: "center",
//     backgroundColor: COLORS.brandSoft,
//   },
//   headerProfile: {
//     flex: 1, flexDirection: "row", alignItems: "center", gap: 10,
//   },
//   headerAvatar: {
//     width: 38, height: 38, borderRadius: 19,
//     backgroundColor: COLORS.brandSoft,
//   },
//   headerName: {
//     color: COLORS.text, fontWeight: "800", fontSize: 15,
//   },
//   headerSub: {
//     color: COLORS.muted, fontSize: 11, fontWeight: "600", marginTop: 1,
//   },

//   // Messages
//   messageList: {
//     paddingHorizontal: 12,
//     paddingTop: 12,
//     paddingBottom: 8,
//   },
//   dateSep: {
//     alignItems: "center", marginVertical: 16,
//   },
//   dateSepText: {
//     color: COLORS.muted, fontSize: 11, fontWeight: "700",
//     backgroundColor: COLORS.border,
//     paddingHorizontal: 10, paddingVertical: 3,
//     borderRadius: 99,
//     overflow: "hidden",
//   },
//   bubbleRow: {
//     flexDirection: "row", alignItems: "flex-end",
//     marginVertical: 2, gap: 6,
//   },
//   bubbleRowMe: { justifyContent: "flex-end" },
//   bubbleRowThem: { justifyContent: "flex-start" },

//   bubbleAvatar: {
//     width: 26, height: 26, borderRadius: 13,
//     backgroundColor: COLORS.brandSoft,
//     marginBottom: 2,
//   },

//   bubble: {
//     maxWidth: "75%",
//     paddingHorizontal: 14, paddingVertical: 9,
//     borderRadius: 18,
//   },
//   bubbleMe: {
//     backgroundColor: COLORS.myBubble,
//     borderBottomRightRadius: 4,
//     shadowColor: COLORS.brand,
//     shadowOpacity: 0.15,
//     shadowRadius: 6,
//     shadowOffset: { width: 0, height: 2 },
//     elevation: 2,
//   },
//   bubbleThem: {
//     backgroundColor: COLORS.theirBubble,
//     borderBottomLeftRadius: 4,
//     borderWidth: 1, borderColor: COLORS.border,
//     shadowColor: "#000",
//     shadowOpacity: 0.04,
//     shadowRadius: 4,
//     shadowOffset: { width: 0, height: 1 },
//     elevation: 1,
//   },
//   bubbleText: { fontSize: 15, lineHeight: 21 },
//   bubbleTextMe:   { color: "#fff", fontWeight: "600" },
//   bubbleTextThem: { color: COLORS.text, fontWeight: "500" },

//   bubbleMeta: {
//     flexDirection: "row", alignItems: "center",
//     marginTop: 3,
//   },
//   bubbleTime: {
//     fontSize: 10, fontWeight: "700", color: COLORS.muted,
//   },

//   // Input bar
//   inputBar: {
//     flexDirection: "row", alignItems: "flex-end",
//     paddingHorizontal: 12, paddingVertical: 10,
//     backgroundColor: COLORS.bg,
//     borderTopWidth: 1, borderTopColor: COLORS.border,
//     gap: 8,
//   },
//   input: {
//     flex: 1,
//     minHeight: 42, maxHeight: 120,
//     backgroundColor: COLORS.inputBg,
//     borderRadius: 21,
//     paddingHorizontal: 16, paddingVertical: 10,
//     fontSize: 15, fontWeight: "500",
//     color: COLORS.text,
//     borderWidth: 1, borderColor: COLORS.border,
//   },
//   sendBtn: {
//     width: 42, height: 42, borderRadius: 21,
//     backgroundColor: COLORS.brand,
//     alignItems: "center", justifyContent: "center",
//     shadowColor: COLORS.brand,
//     shadowOpacity: 0.3, shadowRadius: 8,
//     shadowOffset: { width: 0, height: 3 },
//     elevation: 3,
//   },
//   sendBtnDisabled: { backgroundColor: "#E5E7EB", shadowOpacity: 0 },

//   // Empty / loading
//   center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40 },
//   emptyIcon: {
//     width: 80, height: 80, borderRadius: 40,
//     backgroundColor: COLORS.brandSoft,
//     alignItems: "center", justifyContent: "center",
//     marginBottom: 16,
//   },
//   emptyTitle: { color: COLORS.text, fontWeight: "800", fontSize: 18 },
//   emptySub: { color: COLORS.muted, fontWeight: "600", fontSize: 14, marginTop: 6 },
// });
// app/newApp/chat/[userId].tsx
import { palette } from "../../../constants/theme";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, FlatList, ScrollView,
  KeyboardAvoidingView, Platform, StyleSheet, Image,
  ActivityIndicator, StatusBar, Pressable, Modal,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../../lib/apiFetch";

type Message = {
  _id: string; fromClerkUserId: string; toClerkUserId: string;
  text: string; createdAt: string; status: "sent" | "delivered" | "read"; senderName?: string; isHost?: boolean;
};

function fmtTime(iso: string) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function fmtDateSep(iso: string) {
  const d = new Date(iso), now = new Date();
  if (!Number.isFinite(d.getTime())) return "";
  const diff = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000); // calendar days
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}
function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

// Keyed by person, so a reused tab screen never shows the previous chat.
export default function ChatDMScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <Conversation key={userId} />;
}

function Conversation() {
  const router = useRouter();
  const { userId } = useAuth();
  const params = useLocalSearchParams<{ userId: string; name?: string; avatarUrl?: string; isVerified?: string; isGroup?: string }>();
  const otherId = String(params.userId || "");
  const isGroup = params.isGroup === "true";
  const [groupTitle, setGroupTitle] = useState("");
  const [members, setMembers] = useState<{ id: string; name: string; avatar: string; isHost: boolean }[]>([]);
  const [showMembers, setShowMembers] = useState(false);
  const otherName = groupTitle || String(params.name || "User");
  const target = isGroup ? { groupId: otherId } : { toClerkUserId: otherId };
  const otherAvatar = String(params.avatarUrl || "");

  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [event, setEvent] = useState<{ id: string; title: string; emoji?: string; date?: string; time?: string } | null>(null);
  const [showJump, setShowJump] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState<string | null>(null);

  const flatRef = useRef<FlatList>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fallbackUri = `https://ui-avatars.com/api/?name=${encodeURIComponent(otherName)}&background=6366F1&color=fff&size=80`;

  const fetchMessages = useCallback(async () => {
    if (!API_BASE || !userId || !otherId) return;
    try {
      const res = await apiFetch(
        `${API_BASE}/api/messages?fromClerkUserId=${encodeURIComponent(userId)}&${isGroup ? "groupId" : "toClerkUserId"}=${encodeURIComponent(otherId)}`,
        { headers: EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : undefined }
      );
      const json = await res.json().catch(() => null);
      if (res.ok && Array.isArray(json?.messages)) {
        setMessages(json.messages);
        setEvent(json.event || null);
        if (json.groupName) setGroupTitle(json.groupName);
        if (json.members) setMembers(json.members);
        if (json.chatStatus) {
          setIsLocked(!!json.chatStatus.isLocked);
          setLockReason(json.chatStatus.reason || null);
        }
      }
    } catch {}
    finally { setLoading(false); }
  }, [API_BASE, EVENT_API_KEY, userId, otherId, isGroup]);

  useEffect(() => {
    fetchMessages();
    pollRef.current = setInterval(fetchMessages, 8000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchMessages]);

  useEffect(() => {
    if (messages.length > 0)
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
  }, [messages.length]);

  const sendMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || !API_BASE || !userId || !otherId || sending) return;
    const tempId = `temp_${Date.now()}`;
    setMessages(prev => [...prev, {
      _id: tempId, fromClerkUserId: userId, toClerkUserId: otherId,
      text: trimmed, createdAt: new Date().toISOString(), status: "sent",
    }]);
    setText(""); setSending(true);
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      await apiFetch(`${API_BASE}/api/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}) },
        body: JSON.stringify({ fromClerkUserId: userId, ...target, text: trimmed }),
      });
      await fetchMessages();
    } catch {
      setMessages(prev => prev.filter(m => m._id !== tempId));
      setText(trimmed);
    } finally { setSending(false); }
  };

  const renderItem = ({ item, index }: { item: Message; index: number }) => {
    const isMe = item.fromClerkUserId === userId;
    const prev = messages[index - 1];
    const next = messages[index + 1];
    const showDate = !prev || !sameDay(prev.createdAt, item.createdAt);
    // Consecutive messages from one person read as a group: time only under the last one.
    const lastOfGroup = !next || next.fromClerkUserId !== item.fromClerkUserId || !sameDay(next.createdAt, item.createdAt);
    const isTemp = item._id.startsWith("temp_");

    return (
      <>
        {showDate && <View style={S.dateSep}><Text style={S.dateText}>{fmtDateSep(item.createdAt)}</Text></View>}
        <View style={[S.bubbleRow, isMe && { justifyContent: "flex-end" }, lastOfGroup && { marginBottom: 10 }]}>
          <View style={[S.bubble, isMe ? S.mine : S.theirs, lastOfGroup && (isMe ? S.tailMine : S.tailTheirs)]}>
            {isGroup && !isMe && (showDate || prev?.fromClerkUserId !== item.fromClerkUserId) && (
              <View style={S.senderRow}>
                <Text style={S.sender}>{item.senderName}</Text>
                {item.isHost && <Text style={S.hostTag}>Host</Text>}
              </View>
            )}
            <Text style={[S.bubbleText, isMe && { color: palette.white }]}>{item.text}</Text>
            {lastOfGroup && (
              <View style={[S.meta, isMe && { justifyContent: "flex-end" }]}>
                <Text style={[S.time, isMe && { color: palette.violet200 }]}>{fmtTime(item.createdAt)}</Text>
                {isMe && (
                  <Ionicons
                    name={isTemp ? "time-outline" : item.status === "read" ? "checkmark-done" : "checkmark"}
                    size={13} color={palette.violet200}
                  />
                )}
              </View>
            )}
          </View>
        </View>
      </>
    );
  };

  const TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;
  const viewProfile = (id: string, name: string, imageUrl: string) =>
    router.push({ pathname: "/profile/[clerkUserId]" as any, params: { clerkUserId: id, name, imageUrl } });
  const openProfile = () => isGroup ? setShowMembers(true) : viewProfile(otherId, otherName, otherAvatar);

  return (
    <View style={[S.screen, { paddingTop: TOP }]}>
      <StatusBar barStyle="dark-content" />

      <View style={S.header}>
        <TouchableOpacity onPress={() => router.back()} style={S.back} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={palette.slate900} />
        </TouchableOpacity>
        <Pressable onPress={openProfile} style={S.headerProfile}>
          {isGroup ? (
            <View style={[S.headerAvatar, { alignItems: "center", justifyContent: "center" }]}>
              <Ionicons name="people" size={22} color={palette.violet600} />
            </View>
          ) : (
            <Image source={{ uri: otherAvatar || fallbackUri }} style={S.headerAvatar} />
          )}
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={S.headerName} numberOfLines={1}>{otherName}</Text>
              {params.isVerified === "true" && <Ionicons name="checkmark-circle" size={15} color={palette.violet600} />}
            </View>
            <Text style={S.headerSub}>{!isGroup ? "View profile" : members.length ? `${members.length} ${members.length === 1 ? "member" : "members"} · Tap to view` : "Event group"}</Text>
          </View>
        </Pressable>
      </View>

      <Modal visible={showMembers} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setShowMembers(false)}>
        <View style={S.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setShowMembers(false)} accessibilityLabel="Close" />
          <View style={S.sheet}>
            <Text style={S.sheetTitle}>{members.length} {members.length === 1 ? "member" : "members"}</Text>
            <FlatList
              data={members}
              keyExtractor={(m) => m.id}
              renderItem={({ item: m }) => (
                <TouchableOpacity style={S.member} onPress={() => { setShowMembers(false); viewProfile(m.id, m.name, m.avatar); }}>
                  <Image source={{ uri: m.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(m.name)}&background=6366F1&color=fff&size=80` }} style={S.headerAvatar} />
                  <Text style={S.memberName} numberOfLines={1}>{m.id === userId ? "You" : m.name}</Text>
                  {m.isHost && <Text style={S.hostTag}>Host</Text>}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {event && (
        <TouchableOpacity style={S.eventBar} onPress={() => router.push({ pathname: "/newApp/event-detail", params: { eventId: event.id, title: event.title } } as any)}>
          <View style={S.eventIcon}><Text style={{ fontSize: 18 }}>{event.emoji || "📍"}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={S.eventTitle} numberOfLines={1}>{event.title}</Text>
            <Text style={S.headerSub}>{[event.date && new Date(`${event.date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }), event.time].filter(Boolean).join(" · ")}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.violet600} />
        </TouchableOpacity>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {loading ? (
          <View style={S.center}><ActivityIndicator size="large" color={palette.violet600} /></View>
        ) : messages.length === 0 ? (
          <View style={S.center}>
            <View style={S.emptyIcon}><Ionicons name="chatbubble-ellipses-outline" size={34} color={palette.violet600} /></View>
            <Text style={S.emptyTitle}>Start the conversation</Text>
            {!isLocked && (
              <View style={S.quickRow}>
                {["Hi 👋", "What time should I reach?", "Anything to bring?"].map((q) => (
                  <TouchableOpacity key={q} style={S.quick} onPress={() => setText(q)}>
                    <Text style={S.quickText}>{q}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ) : (
          <FlatList
            ref={flatRef} data={messages}
            keyExtractor={(item) => item._id}
            renderItem={renderItem}
            contentContainerStyle={S.list}
            showsVerticalScrollIndicator={false}
            onLayout={() => flatRef.current?.scrollToEnd({ animated: false })}
            scrollEventThrottle={100}
            onScroll={({ nativeEvent: n }) => setShowJump(n.contentSize.height - n.contentOffset.y - n.layoutMeasurement.height > 200)}
          />
        )}

        {showJump && (
          <View style={{ height: 0, alignItems: "flex-end", zIndex: 5 }}>
            <TouchableOpacity style={S.jump} onPress={() => flatRef.current?.scrollToEnd({ animated: true })} accessibilityLabel="Jump to latest">
              <Ionicons name="chevron-down" size={20} color={palette.violet600} />
            </TouchableOpacity>
          </View>
        )}

        {!isLocked && !text && messages.length > 0 && (
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={S.replies}>
              {["Sounds good 👍", "I'm on my way", "Running a bit late", "Where exactly?", "Thank you!"].map((q) => (
                <TouchableOpacity key={q} style={S.quick} onPress={() => setText(q)}>
                  <Text style={S.quickText}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {isLocked ? (
          <View style={S.locked}>
            <Ionicons name="lock-closed" size={18} color={palette.slate500} />
            <Text style={S.lockedText}>
              {lockReason === "no_confirmed_booking"
                ? "Confirm your booking to start chatting."
                : lockReason === "event_ended"
                  ? "This event has ended, so the chat is closed."
                  : "This chat has been archived."}
            </Text>
          </View>
        ) : (
          <View style={S.inputBar}>
            <TextInput
              style={S.input}
              placeholder="Message"
              placeholderTextColor={palette.slate400}
              value={text}
              onChangeText={setText}
              multiline maxLength={1000}
            />
            <TouchableOpacity
              onPress={sendMessage}
              disabled={!text.trim() || sending}
              style={[S.send, (!text.trim() || sending) && { backgroundColor: palette.slate300 }]}
              accessibilityLabel="Send"
            >
              {sending ? <ActivityIndicator color={palette.white} size="small" /> : <Ionicons name="send" size={18} color={palette.white} />}
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "flex-end" },
  sheet: { maxHeight: "70%", backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 28 },
  sheetTitle: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900, marginBottom: 8 },
  member: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  memberName: { flex: 1, fontSize: 15, fontFamily: "Figtree_600SemiBold", color: palette.slate900 },
  header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerProfile: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  headerAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: palette.violet100 },
  headerName: { flexShrink: 1, fontSize: 16, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  headerSub: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  list: { paddingHorizontal: 14, paddingBottom: 8 },
  dateSep: { alignSelf: "center", marginVertical: 14, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: palette.slate100 },
  dateText: { fontSize: 11, fontFamily: "Figtree_600SemiBold", color: palette.slate500 },
  bubbleRow: { flexDirection: "row", marginBottom: 3 },
  bubble: { maxWidth: "78%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18 },
  mine: { backgroundColor: palette.violet600 },
  theirs: { backgroundColor: palette.slate100 },
  tailMine: { borderBottomRightRadius: 5 },
  tailTheirs: { borderBottomLeftRadius: 5 },
  bubbleText: { fontSize: 15, lineHeight: 21, fontFamily: "Figtree_500Medium", color: palette.slate900 },
  senderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 2 },
  sender: { flexShrink: 1, fontSize: 12, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  hostTag: { fontSize: 10, fontFamily: "Figtree_600SemiBold", color: palette.violet600, backgroundColor: palette.violet100, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: "hidden" },
  meta: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 3 },
  time: { fontSize: 10, fontFamily: "Figtree_600SemiBold", color: palette.slate400 },
  locked: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 18, borderTopWidth: 1, borderTopColor: palette.slate100, backgroundColor: palette.slate50 },
  lockedText: { flexShrink: 1, fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: palette.slate100 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 23, fontSize: 15, fontFamily: "Figtree_500Medium", color: palette.slate900, backgroundColor: palette.slate100 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet600 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  emptyIcon: { width: 76, height: 76, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  emptyTitle: { marginTop: 14, fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  quickRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 16 },
  quick: { paddingHorizontal: 14, height: 38, borderRadius: 999, justifyContent: "center", backgroundColor: palette.violet50 },
  replies: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  eventBar: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 12, marginTop: 8, padding: 10, borderRadius: 16, backgroundColor: palette.violet50 },
  eventIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.white },
  eventTitle: { fontSize: 14, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  jump: { position: "absolute", right: 14, bottom: 8, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: palette.white, elevation: 4 },
  quickText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
});
