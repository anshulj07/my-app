// Complaint form: category, what happened, and an optional photo or video.
import React, { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import * as ImagePicker from "expo-image-picker";
import Constants from "expo-constants";
import { Screen, Field, Button, Group, Row, ErrorText, S as UI } from "../components/profile/SettingsUI";
import { CATEGORY_LABEL, type ReportCategory } from "../lib/reports";

export default function ReportScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const params = useLocalSearchParams<{ category?: ReportCategory; eventId?: string; targetUserId?: string; subject?: string }>();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;

  const [category, setCategory] = useState<ReportCategory | undefined>(params.category);
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ticketId, setTicketId] = useState("");

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.7 });
    if (!res.canceled) setFile(res.assets[0]);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("category", category!);
      form.append("description", description.trim());
      if (params.eventId) form.append("eventId", params.eventId);
      if (params.targetUserId) form.append("targetUserId", params.targetUserId);
      if (file) {
        const video = file.type === "video";
        form.append("file", { uri: file.uri, name: file.fileName || (video ? "evidence.mp4" : "evidence.jpg"), type: file.mimeType || (video ? "video/mp4" : "image/jpeg") } as any);
      }
      const token = await getToken();
      // XMLHttpRequest, because Expo's fetch cannot send a file picked by its uri
      const json = await new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${API_BASE}/api/reports`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.setRequestHeader("ngrok-skip-browser-warning", "1");
        xhr.onload = () => {
          let body: any = {};
          try { body = JSON.parse(xhr.responseText); } catch {}
          if (xhr.status === 201) resolve(body);
          else reject(new Error(body.error || "Could not send the report"));
        };
        xhr.onerror = () => reject(new Error("No connection. Please try again."));
        xhr.send(form);
      });
      setTicketId(json.ticketId);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (ticketId) {
    return (
      <Screen title="Report sent">
        <Group title="Your ticket">
          <Row icon="ticket-outline" label={ticketId} hint="Status: Submitted" last />
        </Group>
        <Button label="Track complaint" onPress={() => router.replace("/reports" as any)} />
      </Screen>
    );
  }

  return (
    <Screen title="Report a problem">
      <Group title="Category">
        {(Object.keys(CATEGORY_LABEL) as ReportCategory[]).map((c, i, all) => (
          <Row key={c} icon={category === c ? "radio-button-on" : "radio-button-off"} label={CATEGORY_LABEL[c]} onPress={() => setCategory(c)} last={i === all.length - 1} />
        ))}
      </Group>
      {!!params.subject && <Text style={[UI.hint, { marginBottom: 16 }]}>Attached: {params.subject}</Text>}
      <Field label="What happened?" value={description} onChangeText={setDescription} placeholder="Tell us what happened, and when" multiline maxLength={2000} />
      <Group title="Screenshot, photo or video (optional)">
        <Row icon="attach-outline" label={file ? file.fileName || "1 file attached" : "Attach a file"} hint={file ? "Tap to change" : "Up to 16 MB"} onPress={pick} last={!file} />
        {file && <Row icon="close-circle-outline" label="Remove file" onPress={() => setFile(null)} danger last />}
      </Group>
      <View>
        <ErrorText text={error} />
        <Button label="Submit report" onPress={submit} busy={busy} disabled={!category || description.trim().length < 10} />
      </View>
    </Screen>
  );
}
