// app/(onboarding)/dateOfBirth.tsx — Step 2 of 6
import { palette } from "../../constants/theme";
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  ScrollView,
  Image,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useUser } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import DateTimePicker from "@react-native-community/datetimepicker";

import heroImage from "../../assets/IMG_0016.png";

const STEP = 2;
const TOTAL = 6;

function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function prettyDate(d: Date) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function calcAge(dob: Date) {
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}

export default function DateOfBirthScreen() {
  const router = useRouter();
  const { isLoaded, user } = useUser();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const HEADER_FULL = height * 0.32;

  const [dob, setDob] = useState<Date>(new Date(2000, 0, 1));
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const age = useMemo(() => calcAge(dob), [dob]);
  const under18 = age < 18;
  const canContinue = !under18 && !saving;

  const onChangeDate = (_: any, selected?: Date) => {
    if (Platform.OS === "android") setShowPicker(false);
    if (selected) setDob(selected);
  };

  const onNext = async () => {
    if (!isLoaded || !user || under18) return;
    setSaving(true);
    setErr(null);
    try {
      await user.update({ unsafeMetadata: { ...user.unsafeMetadata, dob: toISODate(dob), age } });
      router.push("/(onboarding)/gender");
    } catch (e: any) {
      setErr(e?.message || "Failed to save date of birth.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={[]}>

      {/* Header with hero image */}
      <View style={[styles.header, { height: HEADER_FULL }]}>
        <Image source={heroImage} style={{ width, height: HEADER_FULL }} resizeMode="cover" />
        <View style={[styles.headerInner, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="chevron-back" size={20} color={palette.white} />
          </TouchableOpacity>
        </View>
      </View>

      {/* White content */}
      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentInner, { paddingBottom: 100 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepLabel}>STEP {STEP} OF {TOTAL}</Text>
        <Text style={styles.title}>When were you born?</Text>
        <Text style={styles.subtitle}>We use this only to confirm you're 18+. It won't be shown publicly.</Text>

        {/* Date card */}
        <TouchableOpacity
          onPress={() => setShowPicker(v => !v)}
          activeOpacity={0.85}
          style={[styles.dateCard, showPicker && styles.dateCardOpen]}
        >
          <View style={styles.dateCardLeft}>
            <View style={styles.dateIconBox}>
              <Ionicons name="calendar-outline" size={20} color={palette.violet600} />
            </View>
            <View>
              <Text style={styles.dateCardLabel}>Date of Birth</Text>
              <Text style={styles.dateCardValue}>{prettyDate(dob)}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={[styles.ageBadge, under18 && styles.ageBadgeWarn]}>
              <Text style={[styles.ageBadgeText, under18 && { color: palette.red600 }]}>{age} yrs</Text>
            </View>
            <Ionicons name={showPicker ? "chevron-up" : "chevron-down"} size={16} color={palette.slate400} />
          </View>
        </TouchableOpacity>

        {showPicker && (
          <View style={styles.pickerWrap}>
            <DateTimePicker
              value={dob}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onChange={onChangeDate}
              maximumDate={new Date()}
              textColor={palette.slate950}
              style={styles.picker}
            />
            {Platform.OS === "ios" && (
              <TouchableOpacity onPress={() => setShowPicker(false)} style={styles.doneBtn}>
                <Text style={styles.doneBtnText}>Done</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {under18 && (
          <View style={styles.warnBox}>
            <Ionicons name="information-circle-outline" size={16} color={palette.red600} />
            <Text style={styles.warnText}>You must be at least 18 years old to continue.</Text>
          </View>
        )}

        {!!err && <Text style={styles.errText}>{err}</Text>}
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          onPress={onNext}
          disabled={!canContinue}
          style={[styles.cta, !canContinue && styles.ctaDisabled]}
        >
          {saving
            ? <ActivityIndicator color={palette.white} />
            : <Text style={styles.ctaText}>Continue</Text>
          }
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push("/(onboarding)/gender")} style={styles.skipBtn}>
          <Text style={styles.skipText}>Skip for now</Text>
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.violet900 },

  header: {
    overflow: "hidden",
    position: "relative",
  },
  headerInner: {
    paddingHorizontal: 20,
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },

  content: {
    flex: 1,
    backgroundColor: palette.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -20,
  },
  contentInner: {
    paddingHorizontal: 24,
    paddingTop: 28,
  },

  stepLabel: {
    fontSize: 11,
    fontFamily: "Outfit_800ExtraBold",
    color: palette.violet600,
    letterSpacing: 1.5,
    marginBottom: 10,
  },
  title: {
    fontSize: 26,
    fontFamily: "Outfit_800ExtraBold",
    color: palette.slate950,
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: palette.slate600,
    lineHeight: 21,
    marginBottom: 24,
  },

  dateCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: palette.slate50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: palette.violet100,
    padding: 16,
  },
  dateCardOpen: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: 0,
  },
  dateCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dateIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: palette.violet100,
    alignItems: "center",
    justifyContent: "center",
  },
  dateCardLabel: {
    fontSize: 11,
    color: palette.slate400,
    fontFamily: "Outfit_600SemiBold",
    marginBottom: 2,
  },
  dateCardValue: {
    fontSize: 17,
    fontFamily: "Outfit_800ExtraBold",
    color: palette.slate950,
    letterSpacing: -0.3,
  },
  ageBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: palette.violet100,
  },
  ageBadgeWarn: { backgroundColor: palette.red100 },
  ageBadgeText: {
    fontSize: 12,
    fontFamily: "Outfit_700Bold",
    color: palette.violet600,
  },

  pickerWrap: {
    backgroundColor: palette.slate50,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: palette.violet100,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    overflow: "hidden",
    paddingBottom: 8,
  },
  picker: { width: "100%" },
  doneBtn: {
    marginHorizontal: 16,
    marginTop: 4,
    height: 42,
    borderRadius: 12,
    backgroundColor: palette.violet700,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: { color: palette.white, fontFamily: "Outfit_700Bold", fontSize: 15 },

  warnBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: palette.red50,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: palette.red400,
  },
  warnText: { fontSize: 13, color: palette.red600, flex: 1, lineHeight: 18 },

  errText: { color: palette.red600, fontSize: 13, marginTop: 12 },

  footer: {
    backgroundColor: palette.white,
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.violet100,
  },
  cta: {
    height: 54,
    borderRadius: 14,
    backgroundColor: palette.violet700,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  ctaDisabled: { backgroundColor: palette.violet300 },
  ctaText: { color: palette.white, fontFamily: "Outfit_800ExtraBold", fontSize: 16 },
  skipBtn: { alignItems: "center", paddingVertical: 6 },
  skipText: { color: palette.slate400, fontSize: 14, fontFamily: "Outfit_600SemiBold" },
});
