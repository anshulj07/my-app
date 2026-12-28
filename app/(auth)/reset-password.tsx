// app/(auth)/reset-password.tsx — email, then code, then new password
import { palette } from "../../constants/theme";
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSignIn } from "@clerk/clerk-expo";
import Ionicons from "@expo/vector-icons/Ionicons";

type Step = "email" | "code" | "password";

const MIN_PASSWORD = 6;

const COPY: Record<Step, { title: string; button: string }> = {
  email: { title: "Forgot password?", button: "Send code" },
  code: { title: "Check your email", button: "Verify code" },
  password: { title: "New password", button: "Save password" },
};

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { signIn, setActive, isLoaded } = useSignIn();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const ready =
    !busy &&
    (step === "email" ? email.trim().includes("@")
      : step === "code" ? code.length === 6
      : password.length >= MIN_PASSWORD);

  // Runs one Clerk call with the spinner and shows its error message
  const run = async (action: () => Promise<void>) => {
    if (!isLoaded) return;
    setBusy(true);
    setErr(null);
    try {
      await action();
    } catch (e: any) {
      setErr(e?.errors?.[0]?.longMessage || e?.errors?.[0]?.message || e?.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      await signIn!.create({ strategy: "reset_password_email_code", identifier: email.trim() });
      setCode("");
      setStep("code");
    });

  const verifyCode = () =>
    run(async () => {
      const res = await signIn!.attemptFirstFactor({ strategy: "reset_password_email_code", code });
      if (res.status === "needs_new_password") setStep("password");
      else setErr(`Could not verify the code (status: ${res.status}).`);
    });

  const savePassword = () =>
    run(async () => {
      const res = await signIn!.resetPassword({ password, signOutOfOtherSessions: true });
      if (res.status !== "complete") {
        setErr(`Password reset not complete (status: ${res.status}).`);
        return;
      }
      await setActive!({ session: res.createdSessionId });
      router.replace("/");
    });

  const submit = step === "email" ? sendCode : step === "code" ? verifyCode : savePassword;
  const goBack = () => {
    setErr(null);
    if (step === "email") router.back();
    else setStep("email");
  };

  const field = [styles.field, focused && styles.fieldOn];
  const focusProps = { onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
  const subtitle =
    step === "email" ? "Enter your email and we'll send you a code."
      : step === "code" ? `Enter the 6-digit code we sent to ${email.trim()}.`
      : "Choose a new password for your account.";

  return (
    <View style={styles.safe}>
      <LinearGradient colors={[palette.violet100, palette.white, palette.white]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
            <TouchableOpacity style={styles.backBtn} onPress={goBack} hitSlop={10} accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={20} color={palette.slate950} />
            </TouchableOpacity>

            <Text style={styles.title}>{COPY[step].title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>

            <View style={field}>
              <View style={styles.iconTile}>
                <Ionicons
                  name={step === "email" ? "mail-outline" : step === "code" ? "keypad-outline" : "lock-closed-outline"}
                  size={18}
                  color={palette.violet600}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>
                  {step === "email" ? "Email address" : step === "code" ? "6-digit code" : "New password"}
                </Text>
                {step === "email" ? (
                  <TextInput key="email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
                    keyboardType="email-address" placeholder="you@email.com" placeholderTextColor={palette.slate400}
                    style={styles.input} {...focusProps} />
                ) : step === "code" ? (
                  <TextInput key="code" autoFocus value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
                    keyboardType="number-pad" maxLength={6} placeholder="123456" placeholderTextColor={palette.slate400}
                    style={[styles.input, styles.code]} {...focusProps} />
                ) : (
                  <TextInput key="password" autoFocus value={password} onChangeText={setPassword} secureTextEntry={!showPw}
                    autoCapitalize="none" placeholder={`${MIN_PASSWORD} characters or more`}
                    placeholderTextColor={palette.slate400} style={styles.input} {...focusProps} />
                )}
              </View>
              {step === "password" && (
                <TouchableOpacity onPress={() => setShowPw((v) => !v)} hitSlop={12} accessibilityLabel={showPw ? "Hide password" : "Show password"}>
                  <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={20} color={palette.slate500} />
                </TouchableOpacity>
              )}
            </View>

            {step === "code" && (
              <TouchableOpacity onPress={sendCode} disabled={busy} style={styles.resend} hitSlop={8}>
                <Text style={styles.resendText}>Resend code</Text>
              </TouchableOpacity>
            )}

            {!!err && (
              <View style={styles.errBox}>
                <Ionicons name="alert-circle" size={18} color={palette.red600} />
                <Text style={styles.errText}>{err}</Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity onPress={submit} disabled={!ready} style={[styles.submitBtn, !ready && { opacity: 0.45 }]} activeOpacity={0.85}>
              {busy ? <ActivityIndicator color={palette.white} /> : <Text style={styles.submitText}>{COPY[step].button}</Text>}
            </TouchableOpacity>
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
  code: { letterSpacing: 8 },
  resend: { alignSelf: "flex-start", marginTop: 14, paddingHorizontal: 6 },
  resendText: { fontSize: 14, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  errBox: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: palette.red400, backgroundColor: palette.white },
  errText: { flex: 1, color: palette.red600, fontSize: 13, fontFamily: "Figtree_500Medium" },
  footer: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 12 },
  submitBtn: { height: 56, borderRadius: 18, backgroundColor: palette.violet600, alignItems: "center", justifyContent: "center" },
  submitText: { color: palette.white, fontFamily: "Figtree_600SemiBold", fontSize: 16 },
});
