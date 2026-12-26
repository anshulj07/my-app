import { palette } from "../../constants/theme";
import React, { useState } from "react";
import {
  View, Text, TextInput, Pressable, ScrollView,
  Modal, StyleSheet, KeyboardAvoidingView, Platform, Alert
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../lib/apiFetch";
import Constants from "expo-constants";
import { Button } from "../profile/SettingsUI";

const MAX = 500;
const TEMPLATES = [
  { label: "Reminder", text: "Reminder: our event is coming up. See you there!" },
  { label: "Meeting point", text: "Meeting point: please meet me at the main entrance." },
  { label: "Time change", text: "Heads up: the start time has changed. New time: " },
  { label: "Thank you", text: "Thank you for joining! It was great to have you." },
];

interface BroadcastModalProps {
  visible: boolean;
  onClose: () => void;
  eventId: string;
  hostClerkUserId: string;
  onSuccess?: () => void;
  /** number of guests, shown on the send button when known */
  count?: number;
}

export default function BroadcastModal({ visible, onClose, eventId, hostClerkUserId, onSuccess, count }: BroadcastModalProps) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey;

  const handleSend = async () => {
    if (!message.trim()) {
      Alert.alert("Empty Message", "Please write a message to broadcast.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/events/broadcast`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "x-api-key": EVENT_API_KEY || ""
        },
        body: JSON.stringify({
          eventId,
          fromClerkUserId: hostClerkUserId,
          text: message.trim(),
        }),
      });

      let data: any = {};
      let textResponse = "";
      try {
        textResponse = await res.text();
        data = JSON.parse(textResponse);
      } catch (e) {
        console.log("Failed to parse JSON. Raw response:", textResponse);
      }

      if (res.ok) {
        Alert.alert("Success", data.message || `Broadcast sent to ${data.count || 0} attendees.`);
        setMessage("");
        onClose();
        if (onSuccess) onSuccess();
      } else {
        const errorMsg = data.error || `HTTP ${res.status}: ${textResponse.slice(0, 100)}`;
        Alert.alert("Error", errorMsg || "Failed to send broadcast");
      }
    } catch (e: any) {
      console.error(e);
      Alert.alert("Error", e.message || "Something went wrong while sending the broadcast.");
    } finally {
      setLoading(false);
    }
  };

  const who = count ? `${count} ${count === 1 ? "guest" : "guests"}` : "all guests";

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={S.overlay} behavior="padding">
        <Pressable style={S.flex} onPress={onClose} accessibilityLabel="Close" />

        <View style={S.sheet}>
          <View style={S.grabber} />
          <View style={S.header}>
            <View style={S.icon}>
              <Ionicons name="megaphone-outline" size={22} color={palette.violet600} />
            </View>
            <View style={S.flex}>
              <Text style={S.title}>Message all</Text>
              <Text style={S.subtitle}>Goes to each guest as a private chat.</Text>
            </View>
            <Pressable onPress={onClose} style={S.close} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={palette.slate900} />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={S.templates}>
            {TEMPLATES.map(t => (
              <Pressable key={t.label} style={S.template} onPress={() => setMessage(t.text)}>
                <Text style={S.templateText}>{t.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <TextInput
            style={S.input}
            placeholder="Write your message"
            placeholderTextColor={palette.slate400}
            multiline
            maxLength={MAX}
            value={message}
            onChangeText={setMessage}
          />
          <Text style={S.counter}>{message.length}/{MAX}</Text>

          <Button label={`Send to ${who}`} onPress={handleSend} busy={loading} disabled={!message.trim()} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const S = StyleSheet.create({
  flex: { flex: 1 },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Platform.OS === "ios" ? 40 : 24 },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: palette.slate300, alignSelf: "center", marginBottom: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 19, fontFamily: "Outfit_800ExtraBold", color: palette.slate900 },
  subtitle: { fontSize: 13, fontFamily: "Outfit_500Medium", color: palette.slate500 },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.slate50, alignItems: "center", justifyContent: "center" },
  templates: { gap: 8, paddingBottom: 12 },
  template: { height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: palette.slate200, justifyContent: "center" },
  templateText: { fontSize: 13, fontFamily: "Outfit_700Bold", color: palette.slate700 },
  input: { minHeight: 120, maxHeight: 180, borderRadius: 16, borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.slate50, padding: 14, fontSize: 15, fontFamily: "Outfit_500Medium", color: palette.slate900, textAlignVertical: "top" },
  counter: { alignSelf: "flex-end", fontSize: 12, fontFamily: "Outfit_500Medium", color: palette.slate500, marginTop: 6, marginBottom: 12 },
});
