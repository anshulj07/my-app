// One screen for picking interests or languages and saving them to the profile.
import React, { useEffect, useState } from "react";
import { View, Text } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { apiFetch } from "../../lib/apiFetch";
import { palette } from "../../constants/theme";
import { Screen, Field, Chip, Button, Loading, ErrorText, useApi, S } from "./SettingsUI";

const MAX = 20;

export default function TagPicker({ title, field, groups }: {
  title: string; field: "interests" | "languages"; groups: { name: string; items: string[] }[];
}) {
  const router = useRouter();
  const { userId } = useAuth();
  const { base, headers } = useApi();
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!base || !userId) { setLoading(false); return; }
    (async () => {
      try {
        const res = await apiFetch(`${base}/api/profile?clerkUserId=${encodeURIComponent(userId)}`, { headers });
        if (!res.ok) throw new Error(`Couldn't load your ${field} (${res.status})`);
        const list = (await res.json())?.[field];
        setSelected(Array.isArray(list) ? list.filter((x: any) => typeof x === "string" && x.trim()).map((x: string) => x.trim()) : []);
        setLoaded(true);
      } catch (e: any) {
        setError(e?.message || `Couldn't load your ${field}.`);
      }
      setLoading(false);
    })();
  }, [base, userId, field]);

  const toggle = (value: string) =>
    setSelected((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : prev.length >= MAX ? prev : [...prev, value]));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(`${base}/api/profile`, { method: "PATCH", headers, body: JSON.stringify({ clerkUserId: userId, [field]: selected }) });
      if (!res.ok) throw new Error(`Couldn't save (${res.status})`);
      router.back();
    } catch (e: any) {
      setError(e?.message || "Couldn't save.");
    } finally {
      setSaving(false);
    }
  };

  // Values saved earlier that are not in the preset lists stay visible and removable.
  const known = new Set(groups.flatMap((g) => g.items));
  const extra = selected.filter((x) => !known.has(x));
  const all = extra.length ? [{ name: "Also selected", items: extra }, ...groups] : groups;
  const q = query.trim().toLowerCase();
  const shown = all.map((g) => ({ ...g, items: g.items.filter((i) => i.toLowerCase().includes(q)) })).filter((g) => g.items.length);

  return (
    <Screen title={title} footer={<Button label={`Save (${selected.length}/${MAX})`} onPress={save} busy={saving} disabled={!loaded} />}>
      <ErrorText text={error} />
      <Field label="Search" value={query} onChangeText={setQuery} placeholder={`Search ${field}`} right={<Ionicons name="search" size={18} color={palette.slate400} />} />
      {loading ? <Loading /> : shown.map((g) => (
        <View key={g.name} style={{ marginBottom: 20 }}>
          <Text style={S.groupTitle}>{g.name}</Text>
          <View style={S.chipWrap}>
            {g.items.map((i) => <Chip key={i} label={i} active={selected.includes(i)} onPress={() => toggle(i)} />)}
          </View>
        </View>
      ))}
      {!loading && !shown.length && <Text style={[S.hint, { textAlign: "center" }]}>No match for “{query.trim()}”.</Text>}
    </Screen>
  );
}
