// Picks the place whose events Explore shows: a searched city/area, or the phone's own location.
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { palette } from "../../constants/theme";
import { fetchPlaceDetails, fetchAutocomplete } from "../AddEventModal/google/places";

import type { Place } from "../../lib/chosenPlace";
type Suggestion = { id: string; main: string; secondary?: string };

export default function LocationSheet({ visible, onClose, onPick }: {
  visible: boolean; onClose: () => void;
  onPick: (place: Place | null) => void; // null = current location
}) {
  const insets = useSafeAreaInsets();
  const key = (Constants.expoConfig?.extra as any)?.googleMapsKey as string | undefined;
  const [q, setQ] = useState("");
  const [list, setList] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) { setQ(""); setList([]); setError(null); }
  }, [visible]);

  useEffect(() => {
    if (!key || q.trim().length < 2) { setList([]); return; }
    let stale = false; // an older, slower answer must not replace a newer one
    const timer = setTimeout(() => {
      fetchAutocomplete({
        key, q: q.trim(), setLoading,
        setList: (v) => { if (!stale) setList(v); },
        setErr: setError,
      });
    }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [q, key]);

  const pick = async (s: Suggestion) => {
    setLoading(true);
    try {
      const details = await fetchPlaceDetails(key!, s.id);
      if (!details?.latLng) throw new Error("no coordinates");
      onPick({ name: s.main, ...details.latLng });
      onClose();
    } catch {
      setError("Could not open that place. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[S.screen, { paddingTop: insets.top + 8 }]}>
        <View style={S.header}>
          <TouchableOpacity onPress={onClose} style={S.back} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={22} color={palette.slate900} />
          </TouchableOpacity>
          <Text style={S.title}>Change location</Text>
        </View>
        <TextInput
          style={S.input}
          value={q}
          onChangeText={(v) => { setQ(v); setError(null); }}
          placeholder="Search city or area, e.g. Delhi"
          placeholderTextColor={palette.slate400}
          autoFocus
        />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
          <TouchableOpacity style={S.row} onPress={() => { onPick(null); onClose(); }} accessibilityRole="button">
            <Ionicons name="navigate-outline" size={20} color={palette.violet600} />
            <Text style={[S.main, { color: palette.violet600 }]}>Use my current location</Text>
          </TouchableOpacity>
          {loading && <ActivityIndicator color={palette.violet600} style={{ marginTop: 12 }} />}
          {!!error && <Text style={S.error}>{error}</Text>}
          {list.map((s) => (
            <TouchableOpacity key={s.id} style={S.row} onPress={() => pick(s)} accessibilityRole="button">
              <Ionicons name="location-outline" size={20} color={palette.slate500} />
              <View style={{ flex: 1 }}>
                <Text style={S.main} numberOfLines={1}>{s.main}</Text>
                {!!s.secondary && <Text style={S.sub} numberOfLines={1}>{s.secondary}</Text>}
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.white, paddingHorizontal: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 4 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  input: { height: 50, marginVertical: 8, paddingHorizontal: 16, borderRadius: 16, backgroundColor: palette.slate100, fontSize: 15, fontFamily: "Figtree_500Medium", color: palette.slate900 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  main: { fontSize: 15, fontFamily: "Figtree_600SemiBold", color: palette.slate900 },
  sub: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  error: { marginTop: 10, fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.red600 },
});
