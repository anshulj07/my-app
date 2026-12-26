import React, { useState } from "react";
import { View, Text, Alert, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { useUser } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { palette } from "../../../constants/theme";
import { Screen, Field, Button, ErrorText, S } from "../../../components/profile/SettingsUI";

function Rule({ ok, text }: { ok: boolean; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
      <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={16} color={ok ? palette.green700 : palette.slate400} />
      <Text style={[S.hint, ok && { color: palette.green700 }]}>{text}</Text>
    </View>
  );
}

export default function ChangePassword() {
  const router = useRouter();
  const { user } = useUser();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const longEnough = next.length >= 8;
  const matches = next.length > 0 && next === confirm;
  const different = next.length > 0 && next !== current;
  const ready = !!current && longEnough && matches && different;

  const save = async () => {
    setError(null);
    setLoading(true);
    try {
      if (!user) throw new Error("User not found");
      await user.updatePassword({ currentPassword: current, newPassword: next, signOutOfOtherSessions: false });
      Alert.alert("Password updated", "Use your new password next time you sign in.", [{ text: "OK", onPress: () => router.back() }]);
    } catch (e: any) {
      setError(e?.errors?.[0]?.message || e?.message || "Failed to update password.");
    } finally {
      setLoading(false);
    }
  };

  const eye = (
    <Pressable onPress={() => setShow((v) => !v)} hitSlop={12} accessibilityLabel={show ? "Hide passwords" : "Show passwords"}>
      <Ionicons name={show ? "eye-off-outline" : "eye-outline"} size={18} color={palette.slate500} />
    </Pressable>
  );
  const common = { secureTextEntry: !show, autoCapitalize: "none" as const, right: eye };

  return (
    <Screen title="Change password" footer={<Button label="Update password" onPress={save} busy={loading} disabled={!ready} />}>
      <ErrorText text={error} />
      <Field label="Current password" value={current} onChangeText={setCurrent} placeholder="Current password" {...common} />
      <Field label="New password" value={next} onChangeText={setNext} placeholder="At least 8 characters" {...common} />
      <Field label="Confirm new password" value={confirm} onChangeText={setConfirm} placeholder="Repeat new password" {...common} />
      <Rule ok={longEnough} text="At least 8 characters" />
      <Rule ok={different} text="Different from current password" />
      <Rule ok={matches} text="Passwords match" />
    </Screen>
  );
}
