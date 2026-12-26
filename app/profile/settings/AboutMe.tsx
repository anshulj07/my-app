// import React, { useEffect, useState } from "react";
// import { View, Text, StyleSheet, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform } from "react-native";
// import Ionicons from "@expo/vector-icons/Ionicons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { useRouter } from "expo-router";
// import { useAuth } from "@clerk/clerk-expo";
// import Constants from "expo-constants";
// import { apiFetch } from "../../../lib/apiFetch";

// const ABOUT_KEY = "profile.aboutMe";
// const ACCENT = "#E11D48"; // match your profile accent if you want to change it

// export default function AboutMe() {
//   const router = useRouter();
//   const { userId } = useAuth();
//   const [text, setText] = useState("");
//   const [saving, setSaving] = useState(false);

//   const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
//   const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

//   useEffect(() => {
//     (async () => {
//       const v = await AsyncStorage.getItem(ABOUT_KEY);
//       if (typeof v === "string") setText(v);

//       if (!API_BASE || !userId) return;
//       try {
//         const base = API_BASE.replace(/\/$/, "");
//         const res = await apiFetch(`${base}/api/profile?clerkUserId=${encodeURIComponent(userId)}`, {
//           method: "GET",
//           headers: {
//             ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
//           },
//         });
//         if (!res.ok) return;
//         const j = await res.json().catch(() => ({} as any));
//         const about = typeof j?.about === "string" ? j.about : "";
//         if (about.trim()) setText(about);
//       } catch {}
//     })();
//   }, [API_BASE, EVENT_API_KEY, userId]);

//   const onSave = async () => {
//     try {
//       setSaving(true);
//       await AsyncStorage.setItem(ABOUT_KEY, text); // accepts any string incl emojis/special chars

//       if (API_BASE && userId) {
//         const base = API_BASE.replace(/\/$/, "");
//         const res = await apiFetch(`${base}/api/profile`, {
//           method: "PATCH",
//           headers: {
//             "Content-Type": "application/json",
//             ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
//           },
//           body: JSON.stringify({ clerkUserId: userId, about: text }),
//         });

//         if (!res.ok) {
//           const t = await res.text().catch(() => "");
//           throw new Error(t || `Failed to save about (${res.status})`);
//         }
//       }

//       router.back(); // returns to Profile
//     } finally {
//       setSaving(false);
//     }
//   };

//   return (
//     <KeyboardAvoidingView
//       style={{ flex: 1, backgroundColor: "#fff" }}
//       behavior={Platform.select({ ios: "padding", android: undefined })}
//     >
//       {/* Top bar */}
//       <View style={styles.header}>
//         <TouchableOpacity onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
//           <Ionicons name="chevron-back" size={22} color="#111" />
//         </TouchableOpacity>
//         <Text style={styles.headerTitle}>About Me</Text>
//         <View style={{ width: 40 }} />
//       </View>

//       <View style={styles.content}>
//         <Text style={styles.label}>Write something about you</Text>

//         <View style={styles.inputWrap}>
//           <TextInput
//             value={text}
//             onChangeText={setText}
//             placeholder="I love travelling..."
//             placeholderTextColor="#9CA3AF"
//             style={styles.input}
//             multiline
//             textAlignVertical="top"
//             autoCorrect
//           />
//         </View>

//         <TouchableOpacity
//           onPress={onSave}
//           disabled={saving}
//           activeOpacity={0.9}
//           style={[styles.saveBtn, saving && { opacity: 0.7 }]}
//         >
//           <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
//         </TouchableOpacity>
//       </View>
//     </KeyboardAvoidingView>
//   );
// }

// const styles = StyleSheet.create({
//   header: {
//     height: 54,
//     paddingHorizontal: 14,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     borderBottomWidth: StyleSheet.hairlineWidth,
//     borderBottomColor: "#E5E7EB",
//   },
//   backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
//   headerTitle: { fontSize: 18, fontWeight: "700", color: "#111" },

//   content: { padding: 16 },
//   label: { fontSize: 14, fontWeight: "600", color: "#374151", marginBottom: 10 },

//   inputWrap: {
//     borderRadius: 16,
//     backgroundColor: "#F9FAFB",
//     borderWidth: 1,
//     borderColor: "#E5E7EB",
//     padding: 12,
//     minHeight: 160,
//   },
//   input: { fontSize: 16, color: "#111", minHeight: 140 },

//   saveBtn: {
//     marginTop: 16,
//     height: 50,
//     borderRadius: 16,
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#E11D48",
//   },
//   saveText: { color: "#fff", fontSize: 16, fontWeight: "800" },
// });

import React, { useEffect, useState } from "react";
import { View, Text, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import { apiFetch } from "../../../lib/apiFetch";
import { Screen, Field, Chip, Button, useApi, S } from "../../../components/profile/SettingsUI";

const ABOUT_KEY = "profile.aboutMe";
const STARTERS = ["I love meeting new people.", "On weekends you'll find me ", "Ask me about ", "I'm new in town and "];

export default function AboutMe() {
  const router = useRouter();
  const { userId } = useAuth();
  const { base, headers } = useApi();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const v = await AsyncStorage.getItem(ABOUT_KEY);
      if (typeof v === "string") setText(v);
      if (!base || !userId) return;
      try {
        const res = await apiFetch(`${base}/api/profile?clerkUserId=${encodeURIComponent(userId)}`, { headers });
        if (!res.ok) return;
        const j = await res.json();
        if (typeof j?.about === "string" && j.about.trim()) setText(j.about);
      } catch {}
    })();
  }, [base, userId]);

  const save = async () => {
    setSaving(true);
    try {
      await AsyncStorage.setItem(ABOUT_KEY, text);
      if (base && userId) {
        const res = await apiFetch(`${base}/api/profile`, { method: "PATCH", headers, body: JSON.stringify({ clerkUserId: userId, about: text }) });
        if (!res.ok) throw new Error(`Failed to save (${res.status})`);
      }
      router.back();
    } catch (e: any) {
      Alert.alert("Couldn't save", e?.message || "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="About me" footer={<Button label="Save" onPress={save} busy={saving} />}>
      <Field label="Your bio" value={text} onChangeText={setText} multiline placeholder="What should people know about you?" note={`${text.length} characters. A good bio helps people connect with you at events.`} />
      <Text style={S.fieldLabel}>Need a starting line?</Text>
      <View style={S.chipWrap}>
        {STARTERS.map((s) => <Chip key={s} label={s.trim()} active={false} onPress={() => setText((t) => (t.trim() ? `${t.trim()} ${s}` : s))} />)}
      </View>
    </Screen>
  );
}
