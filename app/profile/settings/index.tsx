import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, Pressable, Share, Alert, Linking } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useUser, useClerk, useAuth } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { apiFetch } from "../../../lib/apiFetch";
import { palette } from "../../../constants/theme";
import { Screen, Group, Row, useApi, F } from "../../../components/profile/SettingsUI";

export default function SettingsIndex() {
  const router = useRouter();
  const { user } = useUser();
  const { userId } = useAuth();
  const { signOut } = useClerk();
  const { base, headers } = useApi();
  const [profile, setProfile] = useState<any>(null);

  // Refetch on focus so edits made on the inner screens show up here.
  useFocusEffect(useCallback(() => {
    if (!base || !userId) return;
    apiFetch(`${base}/api/profile?clerkUserId=${encodeURIComponent(userId)}`, { headers })
      .then(async (res) => { if (res.ok) setProfile(await res.json()); })
      .catch((err) => console.log("Settings fetch error:", err));
  }, [base, userId]));

  const name = profile?.name || user?.fullName || "Your name";
  const email = profile?.email || user?.primaryEmailAddress?.emailAddress || "";
  const avatar = profile?.avatar || user?.imageUrl;
  const count = (list: unknown) => (Array.isArray(list) && list.length ? String(list.length) : undefined);
  const open = (name: string) => () => router.push(`/profile/settings/${name}` as any);

  const invite = () => {
    Share.share({ message: "I'm using Meetup to discover local events. Join me!\n\nhttps://meetup.app/invite" })
      .catch(() => Alert.alert("Couldn't share", "Please try again."));
  };

  const logout = () => {
    Alert.alert("Log out?", "You will need to sign in again.", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => { await signOut(); router.replace("/(auth)/sign-in"); } },
    ]);
  };

  return (
    <Screen title="Settings">
      <Pressable style={L.card} onPress={open("PersonalInfo")} accessibilityLabel="Edit profile">
        {avatar ? <Image source={{ uri: avatar }} style={L.avatar} /> : (
          <View style={[L.avatar, L.avatarEmpty]}><Ionicons name="person" size={26} color={palette.white} /></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={L.name} numberOfLines={1}>{name}</Text>
          {!!email && <Text style={L.email} numberOfLines={1}>{email}</Text>}
        </View>
        <View style={L.edit}><Text style={L.editText}>Edit</Text></View>
      </Pressable>

      <Group title="Profile">
        <Row icon="person-outline" label="Personal details" hint="Name, phone and city" onPress={open("PersonalInfo")} />
        <Row icon="chatbox-ellipses-outline" label="About me" hint="Your short bio" onPress={open("AboutMe")} />
        <Row icon="heart-outline" label="Interests" value={count(profile?.interests)} onPress={open("Interests")} />
        <Row icon="language-outline" label="Languages" value={count(profile?.languages)} onPress={open("Languages")} last />
      </Group>

      <Group title="Account">
        <Row icon="lock-closed-outline" label="Privacy and account" hint="Private profile, delete account" onPress={open("AccountSettings")} />
        <Row icon="shield-checkmark-outline" label="Security" hint="Password and signed-in devices" onPress={open("Security")} />
        <Row icon="time-outline" label="History" hint="Events you joined or hosted" onPress={open("History")} last />
      </Group>

      <Group>
        <Row icon="gift-outline" label="Invite friends" onPress={invite} />
        <Row icon="headset-outline" label="Help and support" hint="Chat with us on WhatsApp" onPress={() => Linking.openURL("https://wa.me/918103822670").catch(() => Alert.alert("WhatsApp", "Could not open WhatsApp."))} />
        <Row icon="log-out-outline" label="Log out" onPress={logout} danger last />
      </Group>
    </Screen>
  );
}

const L = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, marginBottom: 22 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: palette.slate100 },
  avatarEmpty: { backgroundColor: palette.violet600, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: F.x, fontSize: 18, color: palette.slate900 },
  email: { fontFamily: F.m, fontSize: 13, color: palette.slate500, marginTop: 2 },
  edit: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: palette.violet50 },
  editText: { fontFamily: F.x, fontSize: 13, color: palette.violet600 },
});
