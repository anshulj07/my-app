// Themed replacement for the system alert box. Every existing Alert.alert(...) call shows this instead.
import React, { useEffect, useState } from "react";
import { Alert, AlertButton, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { palette } from "../constants/theme";

type Item = { title: string; message?: string; buttons: AlertButton[] };

let push: ((item: Item) => void) | null = null;
export const nativeAlert = Alert.alert.bind(Alert); // for where the phone's own dialog is wanted

// iOS keeps the system alert: it cannot reliably show a second modal above an open sheet.
if (Platform.OS === "android") {
  Alert.alert = (title, message, buttons, options) => {
    if (!push) return nativeAlert(title, message, buttons, options);
    push({ title: title ?? "", message: message ?? undefined, buttons: buttons?.length ? buttons : [{ text: "OK" }] });
  };
}

function look(item: Item) {
  const text = item.title.toLowerCase();
  const tone = (icon: React.ComponentProps<typeof Ionicons>["name"], color: string, bg: string) => ({ icon, color, bg });
  if (/log ?out|sign ?out/.test(text)) return tone("log-out-outline", palette.red600, palette.red50);
  if (item.buttons.some(b => b.style === "destructive")) return tone("trash-outline", palette.red600, palette.red50);
  if (/publish|success|saved|sent|done|verified/.test(text)) return tone("checkmark-circle", palette.green700, palette.green50);
  if (/error|fail|invalid|couldn|denied|required|missing/.test(text)) return tone("alert-circle-outline", palette.red600, palette.red50);
  if (/review|pending|wait/.test(text)) return tone("time-outline", palette.violet600, palette.violet50);
  return tone("information-circle-outline", palette.violet600, palette.violet50);
}

export default function AppAlertHost() {
  const [queue, setQueue] = useState<Item[]>([]);
  useEffect(() => {
    push = item => setQueue(q => [...q, item]);
    return () => { push = null; };
  }, []);

  const item = queue[0];
  if (!item) return null;
  const { icon, color, bg } = look(item);
  const cancel = item.buttons.find(b => b.style === "cancel");
  const press = (b?: AlertButton) => {
    setQueue(q => q.slice(1));
    b?.onPress?.();
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent
      onRequestClose={() => press(cancel ?? (item.buttons.length === 1 ? item.buttons[0] : undefined))}>
      <View style={S.scrim}>
        <View style={S.card} accessibilityViewIsModal>
          <View style={[S.halo, { backgroundColor: bg }]}>
            <Ionicons name={icon} size={38} color={color} />
          </View>
          <Text style={S.title}>{item.title}</Text>
          {!!item.message && <Text style={S.message}>{item.message}</Text>}
          <View style={[S.actions, item.buttons.length > 2 && { flexDirection: "column" }]}>
            {item.buttons.map((b, i) => {
              const quiet = b.style === "cancel";
              return (
                <Pressable key={i} accessibilityRole="button" onPress={() => press(b)}
                  style={({ pressed }) => [
                    S.btn, item.buttons.length <= 2 && { flex: 1 },
                    quiet ? S.quiet : { backgroundColor: b.style === "destructive" ? palette.red600 : palette.violet600 },
                    pressed && { opacity: 0.85 },
                  ]}>
                  <Text style={[S.btnText, quiet && { color: palette.slate700 }]}>{b.text || "OK"}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(15,23,42,0.6)", justifyContent: "center", padding: 28 },
  card: { backgroundColor: palette.white, borderRadius: 28, padding: 22, alignItems: "center" },
  halo: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  title: { fontFamily: "Figtree_700Bold", fontSize: 21, color: palette.slate900, textAlign: "center" },
  message: { fontFamily: "Figtree_500Medium", fontSize: 14.5, lineHeight: 21, color: palette.slate500, textAlign: "center", marginTop: 8 },
  actions: { flexDirection: "row", alignSelf: "stretch", gap: 10, marginTop: 22 },
  btn: { minHeight: 50, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  quiet: { backgroundColor: palette.slate100 },
  btnText: { fontFamily: "Figtree_700Bold", fontSize: 15, color: palette.white },
});
