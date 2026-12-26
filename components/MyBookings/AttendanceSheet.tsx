import { palette } from "../../constants/theme";
import React, { useState } from "react";
import { timeAgo } from "../Reviews/timeAgo";
import {
  View, Text, TouchableOpacity, ScrollView, Image,
  Modal, StyleSheet, Dimensions, TextInput
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";

const { height: SH } = Dimensions.get("window");

const C = {
  bg:          palette.slate50,
  white:       palette.white,
  ink:         palette.slate900,
  muted:       palette.slate500,
  accent:      palette.violet600,
  border:      palette.slate200,
};

interface AttendanceSheetProps {
  visible: boolean;
  onClose: () => void;
  attendees: any[];
  title?: string;
  /** Host sees check-in status and filters. Guests only see who is coming. */
  hostView?: boolean;
  /** Runs before a profile opens, to close whatever modal sits underneath. */
  onOpenProfile?: () => void;
}

export default function AttendanceSheet({ visible, onClose, attendees, title, hostView = true, onOpenProfile }: AttendanceSheetProps) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [onlyIn, setOnlyIn] = useState<boolean | null>(null); // null = all

  const inCount = attendees.filter((a) => a.checkedIn).length;
  const q = query.trim().toLowerCase();
  const list = attendees
    .filter((a) => (onlyIn === null || !!a.checkedIn === onlyIn) && (!q || String(a.name || "guest").toLowerCase().includes(q)))
    .sort((a, b) => new Date(b.joinedAt || 0).getTime() - new Date(a.joinedAt || 0).getTime());

  const openProfile = (att: any) => {
    const id = att.clerkId || att.clerkUserId;
    if (!id) return;
    onClose();
    onOpenProfile?.();
    router.push(`/profile/${id}`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={S.overlay}>
        <TouchableOpacity style={S.dismissArea} activeOpacity={1} onPress={onClose} />
        <View style={S.sheet}>
          <View style={S.handle} />

          <View style={S.header}>
            <View style={{ flex: 1 }}>
              <Text style={S.headerTitle}>{title || (hostView ? "Attendance" : "Who's going")}</Text>
              <Text style={S.status}>
                {attendees.length} going{hostView ? ` · ${inCount} checked in` : ""}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={S.closeBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={C.ink} />
            </TouchableOpacity>
          </View>

          <View style={S.search}>
            <Ionicons name="search" size={18} color={C.muted} />
            <TextInput
              style={S.searchInput}
              placeholder="Search by name"
              placeholderTextColor={C.muted}
              value={query}
              onChangeText={setQuery}
            />
          </View>

          {hostView && (
            <View style={S.chips}>
              {([["All", null, attendees.length], ["Checked in", true, inCount], ["Pending", false, attendees.length - inCount]] as const).map(
                ([label, value, n]) => (
                  <TouchableOpacity key={label} style={[S.chip, onlyIn === value && S.chipOn]} onPress={() => setOnlyIn(value)}>
                    <Text style={[S.chipText, onlyIn === value && { color: C.white }]}>{label} ({n})</Text>
                  </TouchableOpacity>
                )
              )}
            </View>
          )}

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={S.listContent}
          >
            {list.length > 0 ? list.map((att, i) => (
              <TouchableOpacity key={att.clerkId || i} style={S.attendeeItem} activeOpacity={0.7} onPress={() => openProfile(att)}>
                {att.imageUrl ? (
                  <Image source={{ uri: att.imageUrl }} style={S.avatar} />
                ) : (
                  <View style={[S.avatar, S.initialBox]}>
                    <Text style={S.initial}>{String(att.name || "G")[0].toUpperCase()}</Text>
                  </View>
                )}
                <View style={S.info}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={S.name} numberOfLines={1}>{att.name || "Guest"}</Text>
                    {att.isVerified && <Ionicons name="checkmark-circle" size={16} color={palette.violet600} />}
                  </View>
                  <Text style={S.status}>Joined {timeAgo(att.joinedAt).toLowerCase()}</Text>
                </View>
                {hostView && (
                  <View style={[S.badge, att.checkedIn && { backgroundColor: palette.green50 }]}>
                    <Text style={[S.badgeText, att.checkedIn && { color: palette.green700 }]}>
                      {att.checkedIn ? "Checked in" : "Pending"}
                    </Text>
                  </View>
                )}
                <Ionicons name="chevron-forward" size={18} color={C.muted} style={{ marginLeft: 6 }} />
              </TouchableOpacity>
            )) : (
              <View style={S.empty}>
                <Ionicons name="people-outline" size={48} color={C.border} />
                <Text style={S.emptyText}>{attendees.length ? "No one matches" : "No attendees yet"}</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  overlay: { 
    flex: 1, 
    backgroundColor: "rgba(0,0,0,0.5)", 
    justifyContent: "flex-end" 
  },
  dismissArea: { 
    flex: 1 
  },
  sheet: { 
    backgroundColor: C.white, 
    borderTopLeftRadius: 32, 
    borderTopRightRadius: 32, 
    height: SH * 0.8,
    paddingTop: 12,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: C.border,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 10,
  },
  header: { 
    flexDirection: "row", 
    alignItems: "center", 
    justifyContent: "space-between", 
    paddingHorizontal: 25, 
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  headerTitle: { 
    fontSize: 20, 
    fontFamily: "Outfit_800ExtraBold", 
    color: C.ink 
  },
  closeBtn: { 
    width: 40, 
    height: 40, 
    alignItems: "center", 
    justifyContent: "center" 
  },
  listContent: { 
    paddingHorizontal: 25, 
    paddingBottom: 40,
    paddingTop: 10,
  },
  attendeeItem: { 
    flexDirection: "row", 
    alignItems: "center", 
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: palette.slate100,
  },
  avatar: { 
    width: 48, 
    height: 48, 
    borderRadius: 24, 
    backgroundColor: palette.slate100 
  },
  info: { 
    flex: 1, 
    marginLeft: 15 
  },
  name: { 
    fontSize: 16, 
    fontFamily: "Outfit_800ExtraBold", 
    color: C.ink 
  },
  status: { 
    fontSize: 13, 
    color: C.muted, 
    marginTop: 2,
    fontFamily: "Outfit_500Medium"
  },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, marginHorizontal: 20, marginTop: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: palette.slate100 },
  searchInput: { flex: 1, padding: 0, fontSize: 14, fontFamily: "Outfit_500Medium", color: C.ink },
  chips: { flexDirection: "row", gap: 8, marginHorizontal: 20, marginTop: 10 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: palette.slate100 },
  chipOn: { backgroundColor: C.accent },
  chipText: { fontSize: 12, fontFamily: "Outfit_700Bold", color: palette.slate700 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: palette.slate100 },
  badgeText: { fontSize: 11, fontFamily: "Outfit_700Bold", color: C.muted },
  initialBox: { alignItems: "center", justifyContent: "center", backgroundColor: palette.violet100 },
  initial: { fontSize: 18, fontFamily: "Outfit_800ExtraBold", color: C.accent },
  empty: { 
    alignItems: "center", 
    justifyContent: "center", 
    marginTop: 60,
    gap: 15 
  },
  emptyText: { 
    fontSize: 16, 
    color: C.muted, 
    fontFamily: "Outfit_600SemiBold" 
  },
});
