// Track complaint: every report the user has sent, with its ticket ID and status.
import React, { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import { Screen, Button, Loading, ErrorText, S as UI, F } from "../components/profile/SettingsUI";
import { apiFetch } from "../lib/apiFetch";
import { CATEGORY_LABEL, STATUS_LABEL, openReport, type ReportCategory } from "../lib/reports";
import { palette } from "../constants/theme";

type Report = { ticketId: string; category: ReportCategory; description: string; status: string; eventTitle: string; reply: string; createdAt: string };

const STEPS = ["submitted", "under_review", "resolved"];

export default function ReportsScreen() {
  const { getToken } = useAuth();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState("");
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const res = await apiFetch(`${API_BASE}/api/reports`, { headers: { Authorization: `Bearer ${await tokenRef.current()}` } });
        if (!res.ok) throw new Error();
        setReports((await res.json()).reports);
        setError("");
      } catch {
        setReports((r) => r ?? []);
        setError("Could not load your reports. Check your connection.");
      }
    })();
  }, [API_BASE]));

  return (
    <Screen title="My reports">
      {reports === null ? <Loading /> : reports.map((r) => {
        const step = r.status === "action_taken" ? 2 : STEPS.indexOf(r.status);
        return (
          <View key={r.ticketId} style={L.card}>
            <View style={L.head}>
              <Text style={L.ticket}>{r.ticketId}</Text>
              <Text style={L.status}>{STATUS_LABEL[r.status] ?? r.status}</Text>
            </View>
            <Text style={L.title}>{CATEGORY_LABEL[r.category]}{r.eventTitle ? ` · ${r.eventTitle}` : ""}</Text>
            <Text style={UI.hint}>{r.description}</Text>
            <View style={L.track}>
              {STEPS.map((s, i) => <View key={s} style={[L.bar, i <= step && L.done]} />)}
            </View>
            {!!r.reply && <Text style={L.reply}>Team: {r.reply}</Text>}
            <Text style={L.date}>{new Date(r.createdAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</Text>
          </View>
        );
      })}
      {reports?.length === 0 && !error && <Text style={[UI.hint, { marginBottom: 16 }]}>You have not sent any reports.</Text>}
      <ErrorText text={error} />
      <Button label="New report" onPress={() => openReport()} />
    </Screen>
  );
}

const L = StyleSheet.create({
  card: { padding: 14, gap: 6, marginBottom: 12, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  head: { flexDirection: "row", justifyContent: "space-between" },
  ticket: { fontFamily: F.x, fontSize: 13, color: palette.slate500 },
  status: { fontFamily: F.x, fontSize: 13, color: palette.violet600 },
  title: { fontFamily: F.x, fontSize: 15, color: palette.slate900 },
  track: { flexDirection: "row", gap: 4, marginTop: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: palette.slate200 },
  done: { backgroundColor: palette.violet600 },
  reply: { fontFamily: F.m, fontSize: 13, color: palette.slate900 },
  date: { fontFamily: F.m, fontSize: 11, color: palette.slate400 },
});
