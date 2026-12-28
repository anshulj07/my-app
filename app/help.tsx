// Help and support: tickets, reports, account notices, new complaint and FAQs.
import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import { Screen, Group, Row } from "../components/profile/SettingsUI";
import { apiFetch } from "../lib/apiFetch";
import { openReport } from "../lib/reports";

export default function HelpScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const [unread, setUnread] = useState(0);
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const res = await apiFetch(`${API_BASE}/api/notices?count=1`, { headers: { Authorization: `Bearer ${await tokenRef.current()}` } });
        if (res.ok) setUnread((await res.json()).unread);
      } catch {}
    })();
  }, [API_BASE]));

  const go = (path: string) => () => router.push(path as any);

  return (
    <Screen title="Help and support">
      <Group>
        <Row icon="chatbubbles-outline" label="My support tickets" hint="Chats with our team" onPress={go("/support-inbox")} />
        <Row icon="document-text-outline" label="My reports" hint="Track your complaints" onPress={go("/reports")} />
        <Row icon="notifications-outline" label="Account notices" hint="Warnings, decisions and appeals" value={unread ? `${unread} New` : undefined} onPress={go("/notices")} />
        <Row icon="flag-outline" label="Submit a complaint" hint="Host, event, user or payment" onPress={() => openReport()} />
        <Row icon="help-circle-outline" label="FAQs" onPress={go("/faqs")} last />
      </Group>
    </Screen>
  );
}
