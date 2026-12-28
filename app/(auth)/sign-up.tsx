// app/(auth)/sign-up.tsx
import { palette } from "../../constants/theme";
import React, { useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useSignUp } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, setActive, isLoaded } = useSignUp();

  const [fullName, setFullName] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [ageChecked, setAgeChecked] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [code, setCode] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const pwRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const emailOk = useMemo(() => emailAddress.trim().includes("@"), [emailAddress]);
  const pwStrength = useMemo(() => {
    const len = password.length;
    if (len === 0) return 0;
    if (len < 6) return 1;
    if (len < 8) return 2;
    if (len < 10) return 3;
    return 4;
  }, [password]);
  const pwOk = password.length >= 6;

  const canSubmitSignUp =
    !!fullName.trim() &&
    !!emailAddress.trim() &&
    emailOk &&
    pwOk &&
    ageChecked &&
    !submitting;

  const codeDigits = useMemo(() => code.replace(/\D/g, ""), [code]);
  const canSubmitVerify = codeDigits.length === 6 && !submitting;

  const pickErr = (e: any, fallback: string) =>
    e?.errors?.[0]?.longMessage || e?.errors?.[0]?.message || e?.message || fallback;

  const onSignUpPress = async () => {
    if (!isLoaded || !signUp) return;
    setSubmitting(true);
    setErr(null);
    try {
      const nameParts = fullName.trim().split(" ");
      const firstName = nameParts[0] || "";
      const lastName = nameParts.slice(1).join(" ") || "";
      await signUp.create({
        emailAddress: emailAddress.trim(),
        password,
        firstName,
        lastName,
      });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setPendingVerification(true);
    } catch (e: any) {
      setErr(pickErr(e, "Failed to sign up."));
    } finally {
      setSubmitting(false);
    }
  };

  const onVerifyPress = async () => {
    if (!isLoaded || !signUp || !setActive) return;
    setSubmitting(true);
    setErr(null);
    try {
      const attempt = await signUp.attemptEmailAddressVerification({ code: codeDigits });
      if (attempt.status === "complete") {
        await setActive({ session: attempt.createdSessionId });
        router.replace("/(onboarding)/username");
        return;
      }
      if (attempt.status === "missing_requirements") {
        const missing = (attempt as any)?.missingFields;
        if (Array.isArray(missing) && missing.length) {
          setErr(`Missing required fields: ${missing.join(", ")}`);
        } else {
          setErr("Missing required fields. Check Clerk dashboard settings.");
        }
        return;
      }
      setErr(`Verification not complete (status: ${attempt.status}).`);
    } catch (e: any) {
      setErr(pickErr(e, "Failed to verify code."));
    } finally {
      setSubmitting(false);
    }
  };

  const strengthColors = [palette.slate300, palette.red400, palette.amber500, palette.amber500, palette.green700];
  const strengthLabels = ["", "Short", "OK", "Good", "Strong"];

  const goBack = () =>
    pendingVerification
      ? (setPendingVerification(false), setCode(""), setErr(null))
      : router.back();

  const field = (key: string) => [styles.field, focus === key && styles.fieldOn];
  const focusProps = (key: string) => ({ onFocus: () => setFocus(key), onBlur: () => setFocus(null) });
  const canSubmit = pendingVerification ? canSubmitVerify : canSubmitSignUp;

  return (
    <View style={styles.safe}>
      <LinearGradient colors={[palette.violet100, palette.white, palette.white]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            contentContainerStyle={styles.page}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <TouchableOpacity style={styles.backBtn} onPress={goBack} hitSlop={10} accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={20} color={palette.slate950} />
            </TouchableOpacity>

            <Text style={styles.title}>{pendingVerification ? "Check your email" : "Create your account"}</Text>
            <Text style={styles.subtitle}>
              {pendingVerification
                ? `Enter the 6-digit code we sent to ${emailAddress.trim()}.`
                : "Find events near you and meet new people."}
            </Text>

            {pendingVerification ? (
              <>
                <TouchableOpacity activeOpacity={1} style={styles.codeRow} onPress={() => codeRef.current?.focus()}>
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <View key={i} style={[styles.codeBox, i === Math.min(codeDigits.length, 5) && styles.fieldOn]}>
                      <Text style={styles.codeDigit}>{codeDigits[i] || ""}</Text>
                    </View>
                  ))}
                </TouchableOpacity>
                <TextInput
                  ref={codeRef}
                  autoFocus
                  value={codeDigits}
                  onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  caretHidden
                  style={styles.hiddenInput}
                  accessibilityLabel="6-digit code"
                />
                <Text style={styles.helper}>Check spam or promotions if you don't see it.</Text>
              </>
            ) : (
              <>
                <View style={field("name")}>
                  <View style={styles.iconTile}><Ionicons name="person-outline" size={18} color={palette.violet600} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Full name</Text>
                    <TextInput
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Your name"
                      placeholderTextColor={palette.slate400}
                      style={styles.input}
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => emailRef.current?.focus()}
                      {...focusProps("name")}
                    />
                  </View>
                </View>
                <Text style={styles.helper}>Shown publicly on your profile.</Text>

                <View style={field("email")}>
                  <View style={styles.iconTile}><Ionicons name="mail-outline" size={18} color={palette.violet600} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Email address</Text>
                    <TextInput
                      ref={emailRef}
                      value={emailAddress}
                      onChangeText={setEmailAddress}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="you@email.com"
                      placeholderTextColor={palette.slate400}
                      style={styles.input}
                      returnKeyType="next"
                      onSubmitEditing={() => pwRef.current?.focus()}
                      {...focusProps("email")}
                    />
                  </View>
                  {emailOk && <Ionicons name="checkmark-circle" size={20} color={palette.green700} />}
                </View>
                <Text style={styles.helper}>We'll send a code here to verify you.</Text>

                <View style={field("pw")}>
                  <View style={styles.iconTile}><Ionicons name="lock-closed-outline" size={18} color={palette.violet600} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Password</Text>
                    <TextInput
                      ref={pwRef}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPw}
                      autoCapitalize="none"
                      placeholder="6 characters or more"
                      placeholderTextColor={palette.slate400}
                      style={styles.input}
                      {...focusProps("pw")}
                    />
                  </View>
                  <TouchableOpacity onPress={() => setShowPw((v) => !v)} hitSlop={12} accessibilityLabel={showPw ? "Hide password" : "Show password"}>
                    <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={20} color={palette.slate500} />
                  </TouchableOpacity>
                </View>
                <View style={styles.strengthRow}>
                  {[1, 2, 3, 4].map((n) => (
                    <View
                      key={n}
                      style={[styles.strengthBar, { backgroundColor: pwStrength >= n ? strengthColors[pwStrength] : palette.slate200 }]}
                    />
                  ))}
                  <Text style={[styles.strengthLabel, { color: strengthColors[pwStrength] }]}>{strengthLabels[pwStrength]}</Text>
                </View>

                <TouchableOpacity
                  style={[styles.ageRow, ageChecked && styles.ageRowOn]}
                  onPress={() => setAgeChecked((v) => !v)}
                  activeOpacity={0.85}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: ageChecked }}
                >
                  <View style={[styles.checkbox, ageChecked && styles.checkboxOn]}>
                    {ageChecked && <Ionicons name="checkmark" size={15} color={palette.white} />}
                  </View>
                  <Text style={styles.ageText}>I am 18 years of age or older</Text>
                </TouchableOpacity>
              </>
            )}

            {!!err && (
              <View style={styles.errBox}>
                <Ionicons name="alert-circle" size={18} color={palette.red600} />
                <Text style={styles.errText}>{err}</Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={pendingVerification ? onVerifyPress : onSignUpPress}
              disabled={!canSubmit}
              style={[styles.submitBtn, !canSubmit && styles.submitOff]}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color={palette.white} />
              ) : (
                <>
                  <Text style={styles.submitText}>{pendingVerification ? "Verify and continue" : "Create account"}</Text>
                  <Ionicons name="arrow-forward" size={18} color={palette.white} />
                </>
              )}
            </TouchableOpacity>
            {!pendingVerification && (
              <TouchableOpacity onPress={() => router.back()} style={styles.loginLink} hitSlop={8}>
                <Text style={styles.loginText}>
                  Already have an account? <Text style={styles.loginBold}>Log in</Text>
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.white },
  page: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 24 },
  backBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: palette.white,
    borderWidth: 1, borderColor: palette.slate200,
    alignItems: "center", justifyContent: "center", marginBottom: 24,
  },
  title: { fontSize: 30, fontFamily: "Figtree_700Bold", color: palette.slate950, letterSpacing: -0.6 },
  subtitle: { fontSize: 15, fontFamily: "Figtree_500Medium", color: palette.slate600, marginTop: 6, marginBottom: 28, lineHeight: 22 },

  field: {
    flexDirection: "row", alignItems: "center", gap: 12,
    borderRadius: 20, borderWidth: 1.5, borderColor: palette.slate200,
    backgroundColor: palette.white, paddingHorizontal: 12, paddingVertical: 12,
  },
  fieldOn: { borderColor: palette.violet600 },
  iconTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: palette.violet50, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  input: { padding: 0, marginTop: 2, fontSize: 16, fontFamily: "Figtree_500Medium", color: palette.slate950 },
  helper: { fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate500, marginTop: 7, marginBottom: 16, paddingHorizontal: 6 },

  strengthRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, marginBottom: 18, paddingHorizontal: 4 },
  strengthBar: { flex: 1, height: 4, borderRadius: 2 },
  strengthLabel: { width: 48, textAlign: "right", fontSize: 12, fontFamily: "Figtree_600SemiBold" },

  ageRow: {
    flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56,
    borderRadius: 18, borderWidth: 1.5, borderColor: palette.slate200,
    backgroundColor: palette.white, paddingHorizontal: 16,
  },
  ageRowOn: { borderColor: palette.violet600, backgroundColor: palette.violet50 },
  checkbox: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: palette.slate300,
    backgroundColor: palette.white, alignItems: "center", justifyContent: "center",
  },
  checkboxOn: { backgroundColor: palette.violet600, borderColor: palette.violet600 },
  ageText: { flex: 1, fontSize: 14, fontFamily: "Figtree_500Medium", color: palette.slate800 },

  codeRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  codeBox: {
    flex: 1, height: 60, borderRadius: 16, borderWidth: 1.5, borderColor: palette.slate200,
    backgroundColor: palette.white, alignItems: "center", justifyContent: "center",
  },
  codeDigit: { fontSize: 24, fontFamily: "Figtree_700Bold", color: palette.slate950 },
  hiddenInput: { position: "absolute", opacity: 0, width: 1, height: 1 },

  errBox: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: palette.red400, backgroundColor: palette.white },
  errText: { flex: 1, color: palette.red600, fontSize: 13, fontFamily: "Figtree_500Medium" },

  footer: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: palette.slate100, backgroundColor: palette.white },
  submitBtn: {
    height: 56, borderRadius: 18, backgroundColor: palette.violet600,
    flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
  },
  submitOff: { opacity: 0.45 },
  submitText: { color: palette.white, fontFamily: "Figtree_600SemiBold", fontSize: 16 },
  loginLink: { alignItems: "center", paddingTop: 12, paddingBottom: 2 },
  loginText: { fontSize: 14, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  loginBold: { color: palette.violet600, fontFamily: "Figtree_600SemiBold" },
});
