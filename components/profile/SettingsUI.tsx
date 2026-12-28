// Shared building blocks for the settings screens.
import React from "react";
import {
  View, Text, TextInput, StyleSheet, Pressable, ScrollView, ActivityIndicator,
  KeyboardAvoidingView, Platform, TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { palette } from "../../constants/theme";

export type Icon = React.ComponentProps<typeof Ionicons>["name"];
export const F = { m: "Figtree_500Medium", s: "Figtree_500Medium", b: "Figtree_600SemiBold", x: "Figtree_700Bold" };

export function useApi() {
  const extra = (Constants.expoConfig?.extra ?? {}) as { apiBaseUrl?: string; eventApiKey?: string };
  const base = (extra.apiBaseUrl ?? "").replace(/\/$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(extra.eventApiKey ? { "x-api-key": extra.eventApiKey } : {}) };
  return { base, headers };
}

export function Screen({ title, children, footer, scroll = true }: {
  title: string; children: React.ReactNode; footer?: React.ReactNode; scroll?: boolean;
}) {
  const router = useRouter();
  return (
    <SafeAreaView style={S.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={S.header}>
          <Pressable onPress={() => router.back()} hitSlop={10} style={S.back} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={20} color={palette.slate900} />
          </Pressable>
          <Text style={S.title}>{title}</Text>
          <View style={{ width: 40 }} />
        </View>
        {scroll ? (
          <ScrollView contentContainerStyle={S.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : children}
        {!!footer && <View style={S.footer}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 22 }}>
      {!!title && <Text style={S.groupTitle}>{title}</Text>}
      <View style={S.group}>{children}</View>
    </View>
  );
}

export function Row({ icon, label, hint, value, onPress, right, danger, last }: {
  icon: Icon; label: string; hint?: string; value?: string; onPress?: () => void;
  right?: React.ReactNode; danger?: boolean; last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [S.row, !last && S.rowLine, pressed && { backgroundColor: palette.slate50 }]}
      accessibilityRole={onPress ? "button" : undefined}
    >
      <View style={[S.rowIcon, danger && { backgroundColor: palette.red50 }]}>
        <Ionicons name={icon} size={18} color={danger ? palette.red600 : palette.violet600} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[S.rowLabel, danger && { color: palette.red600 }]}>{label}</Text>
        {!!hint && <Text style={S.hint}>{hint}</Text>}
      </View>
      {!!value && <Text style={S.value}>{value}</Text>}
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={16} color={palette.slate400} /> : null)}
    </Pressable>
  );
}

export function Field({ label, note, right, multiline, style, ...input }: TextInputProps & {
  label: string; note?: string; right?: React.ReactNode;
}) {
  const [focused, setFocused] = React.useState(false);
  const locked = input.editable === false;
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={S.fieldLabel}>{label}</Text>
      <View style={[S.input, focused && S.inputFocus, locked && { backgroundColor: palette.slate100 }]}>
        <TextInput
          {...input}
          multiline={multiline}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholderTextColor={palette.slate400}
          selectionColor={palette.violet600}
          style={[S.textInput, multiline && S.textArea, locked && { color: palette.slate500 }, style]}
        />
        {right}
      </View>
      {!!note && <Text style={[S.hint, { marginTop: 6 }]}>{note}</Text>}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[S.chip, active && S.chipActive]} accessibilityState={{ selected: active }}>
      {active && <Ionicons name="checkmark" size={14} color={palette.white} />}
      <Text style={[S.chipText, active && { color: palette.white }]}>{label}</Text>
    </Pressable>
  );
}

export function Button({ label, onPress, busy, disabled }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [S.button, (pressed || busy || disabled) && { opacity: 0.6 }]}
      accessibilityRole="button"
    >
      {busy ? <ActivityIndicator color={palette.white} /> : <Text style={S.buttonText}>{label}</Text>}
    </Pressable>
  );
}

export const Loading = () => <ActivityIndicator color={palette.violet600} style={{ marginTop: 48 }} />;

export const ErrorText = ({ text }: { text?: string | null }) =>
  text ? <Text style={S.error} accessibilityLiveRegion="polite">{text}</Text> : null;

export const S = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.slate50 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center", fontFamily: F.x, fontSize: 17, color: palette.slate900 },
  body: { padding: 16, paddingBottom: 40 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: palette.slate200, backgroundColor: palette.white },
  groupTitle: { fontFamily: F.b, fontSize: 13, color: palette.slate500, marginBottom: 8, marginLeft: 4 },
  group: { backgroundColor: palette.white, borderRadius: 18, borderWidth: 1, borderColor: palette.slate200, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  rowIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontFamily: F.b, fontSize: 15, color: palette.slate900 },
  hint: { fontFamily: F.m, fontSize: 12.5, color: palette.slate500, lineHeight: 18 },
  value: { fontFamily: F.b, fontSize: 13, color: palette.slate500 },
  fieldLabel: { fontFamily: F.b, fontSize: 13.5, color: palette.slate900, marginBottom: 8 },
  input: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: palette.white, borderWidth: 1.5, borderColor: palette.slate200, borderRadius: 14, paddingHorizontal: 14, minHeight: 52 },
  inputFocus: { borderColor: palette.violet600 },
  textInput: { flex: 1, fontFamily: F.s, fontSize: 15, color: palette.slate900, paddingVertical: 12 },
  textArea: { minHeight: 160, textAlignVertical: "top", fontFamily: F.m, lineHeight: 22 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 15, minHeight: 40, borderRadius: 999, borderWidth: 1.5, borderColor: palette.slate200, backgroundColor: palette.white },
  chipActive: { backgroundColor: palette.violet600, borderColor: palette.violet600 },
  chipText: { fontFamily: F.b, fontSize: 13, color: palette.slate700 },
  button: { height: 52, borderRadius: 16, backgroundColor: palette.violet600, alignItems: "center", justifyContent: "center" },
  buttonText: { fontFamily: F.x, fontSize: 15.5, color: palette.white },
  error: { fontFamily: F.s, fontSize: 13, color: palette.red600, marginBottom: 12, textAlign: "center" },
});
