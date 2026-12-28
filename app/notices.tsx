// Account notices: what happened, why, when, and the appeal.
import React, { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import { Screen, Field, Button, Loading, ErrorText, S as UI, F } from "../components/profile/SettingsUI";
import { apiFetch } from "../lib/apiFetch";
import { palette } from "../constants/theme";

type Notice = { id: string; type: string; message: string; eventTitle: string; ticketId: string; createdAt: string; isNew: boolean; appeal: { text: string; decision: string } | null };

const TITLE: Record<string, string> = {
  under_review: "Complaint under review", warning: "Warning issued", suspended: "Account suspended",
  case_closed: "Case closed", appeal_decision: "Appeal decision",
};

export default function NoticesScreen() {
  const { getToken } = useAuth();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [appealing, setAppealing] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  const request = useCallback(async (init?: RequestInit) => {
    const res = await apiFetch(`${API_BASE}/api/notices`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await tokenRef.current()}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Something went wrong");
    return json;
  }, [API_BASE]);

  const load = useCallback(async () => {
    try {
      setNotices((await request()).notices);
      setError("");
    } catch {
      setNotices((n) => n ?? []);
      setError("Could not load your notices. Check your connection.");
    }
  }, [request]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const send = async () => {
    setBusy(true);
    try {
      await request({ method: "POST", body: JSON.stringify({ id: appealing, text }) });
      setAppealing("");
      setText("");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Account notices">
      {notices === null ? <Loading /> : notices.map((n) => {
        const serious = n.type === "warning" || n.type === "suspended";
        return (
          <View key={n.id} style={[L.card, serious && L.serious]}>
            <View style={L.head}>
              <Text style={[L.title, serious && { color: palette.red600 }]}>{TITLE[n.type] ?? "Notice"}</Text>
              {n.isNew && <Text style={L.new}>New</Text>}
            </View>
            {!!n.eventTitle && <Text style={UI.hint}>Event: {n.eventTitle}</Text>}
            <Text style={L.message}>{n.message}</Text>
            <Text style={L.date}>{new Date(n.createdAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}{n.ticketId ? ` · ${n.ticketId}` : ""}</Text>
            {n.appeal && <Text style={UI.hint}>Your appeal: {n.appeal.text} ({n.appeal.decision || "waiting for a decision"})</Text>}
            {serious && !n.appeal && appealing !== n.id && <Button label="Appeal" onPress={() => { setAppealing(n.id); setText(""); }} />}
            {appealing === n.id && (
              <>
                <Field label="Why should we change this?" value={text} onChangeText={setText} multiline maxLength={1000} />
                <Button label="Send appeal" onPress={send} busy={busy} disabled={text.trim().length < 10} />
              </>
            )}
          </View>
        );
      })}
      {notices?.length === 0 && !error && <Text style={UI.hint}>No notices. Your account is in good standing.</Text>}
      <ErrorText text={error} />
    </Screen>
  );
}

const L = StyleSheet.create({
  card: { padding: 14, gap: 6, marginBottom: 12, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  serious: { borderColor: palette.red600 },
  head: { flexDirection: "row", justifyContent: "space-between" },
  title: { fontFamily: F.x, fontSize: 15, color: palette.slate900 },
  new: { fontFamily: F.x, fontSize: 12, color: palette.violet600 },
  message: { fontFamily: F.m, fontSize: 13, lineHeight: 19, color: palette.slate900 },
  date: { fontFamily: F.m, fontSize: 11, color: palette.slate400 },
});
