import { palette } from "../../constants/theme";
import React, { useEffect, useState } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import { apiFetch } from "../../lib/apiFetch";
import EditRecurringModal from "../../components/EditRecurringModal/EditRecurring";

export default function EditRecurringPage() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const router = useRouter();
  const deleted = React.useRef(false);
  const { userId } = useAuth();
  const [eventData, setEventData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey;

  useEffect(() => {
    if (!eventId || !API_BASE) return;

    async function load() {
      try {
        const res = await apiFetch(`${API_BASE}/api/events/${eventId}`, {
          headers: { "x-api-key": EVENT_API_KEY || "" }
        });
        const json = await res.json();
        if (json.ok) {
          setEventData(json.event);
        }
      } catch (err) {
        console.error("Failed to load recurring event for editing:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId, API_BASE]);

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={palette.green700} />
      </View>
    );
  }

  return (
    <View style={s.container}>
      <EditRecurringModal
        visible={true}
        event={eventData}
        // closing after a delete must not go back to the deleted event's page
        onClose={() => (deleted.current ? router.replace("/newApp/mybookings") : router.back())}
        onUpdated={() => {
          // You might want to refresh state or just go back
          router.back();
        }}
        onDeleted={() => { deleted.current = true; }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.white },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: palette.white }
});
