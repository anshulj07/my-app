import React, { useEffect, useState } from "react";
import { View, Text, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { apiFetch } from "../../../lib/apiFetch";
import { Screen, Field, Chip, Button, Loading, useApi, S } from "../../../components/profile/SettingsUI";

const STORAGE_KEY = "user_profile";
const GENDERS = ["Male", "Female", "Other"];

export default function PersonalInfo() {
  const router = useRouter();
  const { userId } = useAuth();
  const { user } = useUser();
  const { base, headers } = useApi();
  const [form, setForm] = useState({ name: "", email: "", phone: "", gender: "", city: "", country: "" });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) setForm((f) => ({ ...f, ...JSON.parse(stored) }));
        if (base && userId) {
          const res = await apiFetch(`${base}/api/profile?clerkUserId=${encodeURIComponent(userId)}`, { headers });
          if (res.ok) {
            const src = await res.json();
            setForm({ name: src?.name || "", email: src?.email || "", phone: src?.phone || "", gender: src?.gender || "", city: src?.city || "", country: src?.country || "" });
          }
        }
      } catch {}
      setLoading(false);
    })();
  }, [base, userId]);

  const save = async () => {
    if (!form.name.trim()) { Alert.alert("Name needed", "Please enter your name."); return; }
    if (!base || !userId) return;
    setSaving(true);
    try {
      const parts = form.name.trim().split(/\s+/);
      const res = await apiFetch(`${base}/api/profile`, {
        method: "PATCH", headers,
        body: JSON.stringify({
          clerkUserId: userId,
          firstName: parts[0] || "", lastName: parts.slice(1).join(" ") || "",
          phone: form.phone.trim() || undefined, gender: form.gender.trim() || undefined,
          city: form.city.trim() || undefined, country: form.country.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error((await res.text().catch(() => "")) || `Failed (${res.status})`);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(form));
      router.back();
    } catch (e: any) {
      Alert.alert("Couldn't save", e?.message || "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="Personal details" footer={<Button label="Save changes" onPress={save} busy={saving} disabled={loading} />}>
      {loading ? <Loading /> : (
        <>
          <Field label="Full name" value={form.name} onChangeText={set("name")} placeholder="Your name" />
          <Field label="Email" value={form.email || user?.primaryEmailAddress?.emailAddress || ""} editable={false} note="Your sign-in email can't be changed here." />
          <Field label="Phone number" value={form.phone} onChangeText={set("phone")} placeholder="Include country code" keyboardType="phone-pad" />
          <Text style={S.fieldLabel}>Gender</Text>
          <View style={[S.chipWrap, { marginBottom: 16 }]}>
            {GENDERS.map((g) => <Chip key={g} label={g} active={form.gender.toLowerCase() === g.toLowerCase()} onPress={() => set("gender")(g)} />)}
          </View>
          <Field label="City" value={form.city} onChangeText={set("city")} placeholder="City" />
          <Field label="Country" value={form.country} onChangeText={set("country")} placeholder="Country" />
        </>
      )}
    </Screen>
  );
}
