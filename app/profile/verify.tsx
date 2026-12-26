import { palette } from "../../constants/theme";
import React, { useState, useEffect, useRef } from "react";
import { View, Text, StyleSheet, Alert } from "react-native";
import { Screen, Button, F } from "../../components/profile/SettingsUI";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useAuth } from "@clerk/clerk-expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { apiFetch } from "../../lib/apiFetch";

const STORAGE_KEY = "@profile";

export default function VerifyScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const API_BASE = (Constants.expoConfig?.extra as any)?.apiBaseUrl as string | undefined;
  const EVENT_API_KEY = (Constants.expoConfig?.extra as any)?.eventApiKey as string | undefined;

  const [status, setStatus] = useState<"unverified" | "pending" | "verified" | "rejected">("unverified");
  const [loading, setLoading] = useState(false);
  
  // Camera specific state
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const profile = JSON.parse(raw);
          setStatus(profile.verificationStatus || "unverified");
        }
      } catch (e) {
        // ignore
      }
    })();
  }, []);

  // Fake "scanning" effect
  const handleCapture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      if (photo && photo.uri) {
        await uploadSelfie(photo.uri, "selfie.jpg", "image/jpeg");
      }
    } catch (e) {
      Alert.alert("Camera Error", "Failed to capture image.");
    }
  };

  const uploadSelfie = async (uri: string, fileName?: string | null, mimeType?: string) => {
    if (!API_BASE || !userId) {
      Alert.alert("Error", "Missing API Base or User ID");
      return;
    }

    setLoading(true);
    try {
      const url = `${API_BASE.replace(/\/$/, "")}/api/profile/verify?clerkUserId=${encodeURIComponent(userId)}`;
      const form = new FormData();
      form.append("file", {
        uri,
        name: fileName?.trim() || `selfie_${Date.now()}.jpg`,
        type: mimeType || "image/jpeg",
      } as any);

      const res = await apiFetch(url, {
        method: "POST",
        headers: {
          ...(EVENT_API_KEY ? { "x-api-key": EVENT_API_KEY } : {}),
        },
        body: form as any,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Failed with status ${res.status}`);
      }

      // Update local storage status
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const profile = JSON.parse(raw);
        profile.verificationStatus = "pending";
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      }

      setStatus("pending");
      Alert.alert("Success", "Your verification selfie has been submitted and is pending review.");
    } catch (e: any) {
      console.log(e);
      Alert.alert("Upload Failed", e.message || "Failed to upload your selfie.");
    } finally {
      setLoading(false);
    }
  };

  const state = (icon: React.ComponentProps<typeof Ionicons>["name"], color: string, title: string, sub: string) => (
    <View style={styles.center}>
      <View style={styles.stateIcon}><Ionicons name={icon} size={44} color={color} /></View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{sub}</Text>
    </View>
  );
  const canCapture = status === "unverified" || status === "rejected";

  return (
    <Screen
      title="Verification"
      footer={canCapture && permission ? (
        permission.granted
          ? <Button label="Take selfie" onPress={handleCapture} busy={loading} disabled={!cameraReady} />
          : <Button label="Allow camera" onPress={requestPermission} />
      ) : undefined}
    >
      {status === "verified" && state("shield-checkmark", palette.green700, "You're verified", "Your profile shows a verified badge, and you can host events anywhere.")}
      {status === "pending" && state("time-outline", palette.violet600, "Review in progress", "We're checking your selfie. This usually takes 24 to 48 hours.")}
      {canCapture && !!permission && !permission.granted && state("camera-outline", palette.violet600, "Camera access needed", "We take one selfie to confirm you're a real person.")}
      {canCapture && !!permission?.granted && (
        <View style={styles.center}>
          <Text style={styles.title}>Take a selfie</Text>
          <Text style={styles.subtitle}>
            {status === "rejected" ? "Your last selfie was rejected. Make sure your face is clearly visible." : "Put your face inside the circle."}
          </Text>
          <View style={styles.cameraContainer}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" onCameraReady={() => setCameraReady(true)} />
          </View>
          <Text style={styles.tip}>Use good light and remove hats or sunglasses. A reviewer checks every selfie.</Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", paddingTop: 24, paddingHorizontal: 8 },
  stateIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, alignItems: "center", justifyContent: "center", marginTop: 32, marginBottom: 20 },
  title: { fontFamily: F.x, fontSize: 22, color: palette.slate900, textAlign: "center" },
  subtitle: { fontFamily: F.m, fontSize: 14, color: palette.slate500, textAlign: "center", lineHeight: 20, marginTop: 6 },
  cameraContainer: { width: 280, height: 280, borderRadius: 140, overflow: "hidden", borderWidth: 4, borderColor: palette.violet600, marginVertical: 28, backgroundColor: palette.slate200 },
  tip: { fontFamily: F.m, fontSize: 12.5, color: palette.slate500, textAlign: "center", lineHeight: 18 },
});
