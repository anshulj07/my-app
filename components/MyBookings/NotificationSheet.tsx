// components/MyBookings/NotificationSheet.tsx
import React, { useState } from "react";
import {
  View, Text, ScrollView, SectionList, TouchableOpacity, StyleSheet, Modal,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "../../constants/theme";
import { NotifItem, useNotifications } from "../../context/NotificationContext";
import { timeAgo } from "../Reviews/timeAgo";

type Filter = "All" | "Requests" | "Activity" | "Listings";
const TYPE: Record<Exclude<Filter, "All">, NotifItem["type"]> = { Requests: "pending", Activity: "joined", Listings: "bot_alert" };

function sections(items: NotifItem[]) {
  const today = new Date().setHours(0, 0, 0, 0);
  const groups: Record<string, NotifItem[]> = { "Needs your action": [], Today: [], "This week": [], Earlier: [] };
  for (const i of items) {
    const t = new Date(i.timestamp).getTime();
    if (i.type === "pending") groups["Needs your action"].push(i);
    else if (t >= today) groups.Today.push(i);
    else if (t >= today - 6 * 864e5) groups["This week"].push(i);
    else groups.Earlier.push(i);
  }
  return Object.entries(groups)
    .filter(([, data]) => data.length)
    .map(([title, data]) => ({ title, data: data.sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp)) }));
}

// How each review result looks and reads. Older alerts only carry isApproved.
const OUTCOME = {
  approved: { icon: "checkmark", color: palette.green700, text: " was approved" },
  rejected: { icon: "close", color: palette.red600, text: " was rejected" },
  changes_requested: { icon: "create", color: palette.amber700, text: " needs changes" },
  review: { icon: "time", color: palette.violet600, text: " is in review" },
  report: { icon: "flag", color: palette.violet600, text: " was updated" },
  notice: { icon: "shield", color: palette.red600, text: "" },
};
const outcomeOf = (i: NotifItem) => OUTCOME[i.outcome ?? (i.isApproved ? "approved" : "rejected")];

function Avatar({ item }: { item: NotifItem }) {
  const listing = item.type === "bot_alert";
  const badge = listing
    ? outcomeOf(item)
    : item.type === "pending"
      ? { icon: "person-add", color: palette.amber500 }
      : { icon: "ticket", color: palette.violet600 };
  return (
    <View>
      <View style={S.avatar}>
        {!listing && item.userImageUrl
          ? <Image source={{ uri: item.userImageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
          : <Text style={S.initial}>{listing ? item.eventEmoji || "📍" : (item.userName || "?")[0].toUpperCase()}</Text>}
      </View>
      <View style={[S.typeBadge, { backgroundColor: badge.color }]}>
        <Ionicons name={badge.icon as any} size={10} color={palette.white} />
      </View>
    </View>
  );
}

export default function NotificationSheet({
  visible, onClose, items, loading, admitBusy, onAdmit, onReject, onPressEvent, onPressUser, onMarkRead
}: {
  visible: boolean;
  onClose: () => void;
  items: NotifItem[];
  loading: boolean;
  admitBusy: Record<string, boolean>;
  onAdmit: (item: NotifItem) => void;
  onReject: (item: NotifItem) => void;
  onPressEvent: (eventId: string) => void;
  onPressUser: (clerkUserId: string) => void;
  onMarkRead: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { refresh, unreadCount } = useNotifications();
  const [filter, setFilter] = useState<Filter>("All");

  const countOf = (f: Filter) => (f === "All" ? items.length : items.filter((i) => i.type === TYPE[f]).length);
  const list = filter === "All" ? items : items.filter((i) => i.type === TYPE[filter]);

  // Close first, otherwise the page opens behind this modal.
  const openEvent = (id: string) => { onClose(); onPressEvent(id); };
  const openPage = (path: string) => { onClose(); router.push(path as any); };
  const openUser = (id: string) => { onClose(); onPressUser(id); };

  const renderItem = ({ item }: { item: NotifItem }) => {
    const admitting = !!admitBusy[`${item.id}-admit`];
    const rejecting = !!admitBusy[`${item.id}-reject`];
    const busy = admitting || rejecting;
    const listing = item.type === "bot_alert";
    return (
      <TouchableOpacity style={[S.row, item.type === "pending" && S.actionCard]} activeOpacity={0.7} onPress={() => (item.outcome === "report" ? openPage("/reports") : item.outcome === "notice" ? openPage("/notices") : openEvent(item.eventId))}>
        <TouchableOpacity disabled={listing} onPress={() => openUser(item.userClerkId)}>
          <Avatar item={item} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={S.text}>
            {listing ? (item.outcome === "report" ? "Your complaint " : item.outcome === "notice" ? "Account notice: " : "Your listing ") : <Text style={S.bold}>{item.userName} </Text>}
            {listing ? "" : item.type === "pending" ? "wants to join " : "joined "}
            <Text style={S.event}>{item.eventTitle}</Text>
            {listing ? outcomeOf(item).text : ""}
          </Text>
          <Text style={S.time}>{timeAgo(item.timestamp)}</Text>
          {!!item.message && <Text style={S.message}>{item.message}</Text>}

          {item.type === "pending" && (
            <View style={S.actions}>
              <TouchableOpacity style={[S.button, busy && S.off]} disabled={busy} onPress={() => onReject(item)}>
                {rejecting ? <ActivityIndicator size="small" color={palette.slate500} /> : <Text style={S.buttonText}>Decline</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={[S.button, S.primary, busy && S.off]} disabled={busy} onPress={() => onAdmit(item)}>
                {admitting ? <ActivityIndicator size="small" color={palette.white} /> : <Text style={[S.buttonText, { color: palette.white }]}>Admit</Text>}
              </TouchableOpacity>
            </View>
          )}
          {listing && !item.isApproved && item.outcome !== "review" && item.outcome !== "report" && item.outcome !== "notice" && (
            <TouchableOpacity style={[S.button, S.fix]} onPress={() => openEvent(item.eventId)}>
              <Text style={[S.buttonText, { color: palette.red600 }]}>Fix issues</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={S.root}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} accessibilityLabel="Close notifications" />
        <View style={S.sheet}>
          <View style={S.grabber} />
          <View style={S.header}>
            <View style={{ flex: 1 }}>
              <Text style={S.title}>Notifications</Text>
              <Text style={S.sub}>{unreadCount ? `${unreadCount} new` : "You're all caught up"}</Text>
            </View>
            {unreadCount > 0 && (
              <TouchableOpacity style={S.mark} onPress={onMarkRead}>
                <Ionicons name="checkmark-done" size={15} color={palette.violet600} />
                <Text style={S.markText}>Mark read</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={S.close} onPress={onClose} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={palette.slate900} />
            </TouchableOpacity>
          </View>

          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.chips}>
              {(["All", "Requests", "Activity", "Listings"] as const).map((f) => (
                <TouchableOpacity key={f} style={[S.chip, filter === f && S.chipOn]} onPress={() => setFilter(f)}>
                  <Text style={[S.chipText, filter === f && { color: palette.white }]}>
                    {f}{countOf(f) ? ` ${countOf(f)}` : ""}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <SectionList
            sections={sections(list)}
            keyExtractor={(i) => i.id}
            renderItem={renderItem}
            renderSectionHeader={({ section }) => <Text style={S.section}>{section.title}</Text>}
            stickySectionHeadersEnabled={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={palette.violet600} colors={[palette.violet600]} />}
            ListEmptyComponent={loading ? undefined : (
              <View style={S.empty}>
                <View style={S.emptyIcon}><Ionicons name="notifications-outline" size={34} color={palette.violet600} /></View>
                <Text style={S.emptyTitle}>Nothing here yet</Text>
                <Text style={S.emptySub}>Join requests, new bookings and listing updates show up here.</Text>
              </View>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)" },
  sheet: { height: "88%", backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: palette.slate300 },
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingTop: 12 },
  title: { fontSize: 22, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  sub: { marginTop: 1, fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate500 },
  mark: { flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 12, borderRadius: 12, backgroundColor: palette.violet50 },
  markText: { fontSize: 12, fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: palette.slate100 },
  chips: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: palette.slate100 },
  chipOn: { backgroundColor: palette.violet600 },
  chipText: { fontSize: 13, fontFamily: "Figtree_600SemiBold", color: palette.slate700 },
  section: { marginTop: 12, marginBottom: 6, fontSize: 14, fontFamily: "Figtree_700Bold", color: palette.slate500 },
  row: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.slate100 },
  actionCard: { marginBottom: 8, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: palette.violet200, borderBottomColor: palette.violet200, backgroundColor: palette.violet50 },
  avatar: { width: 46, height: 46, borderRadius: 23, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: palette.violet100 },
  initial: { fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.violet600 },
  typeBadge: { position: "absolute", right: -2, bottom: -2, width: 19, height: 19, borderRadius: 10, borderWidth: 2, borderColor: palette.white, alignItems: "center", justifyContent: "center" },
  text: { fontSize: 14, lineHeight: 20, fontFamily: "Figtree_500Medium", color: palette.slate700 },
  bold: { fontFamily: "Figtree_700Bold", color: palette.slate900 },
  event: { fontFamily: "Figtree_600SemiBold", color: palette.violet600 },
  time: { marginTop: 3, fontSize: 12, fontFamily: "Figtree_500Medium", color: palette.slate400 },
  message: { marginTop: 8, padding: 10, borderRadius: 12, overflow: "hidden", fontSize: 13, fontFamily: "Figtree_500Medium", color: palette.slate700, backgroundColor: palette.slate50 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  button: { flex: 1, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200 },
  primary: { backgroundColor: palette.violet600, borderColor: palette.violet600 },
  fix: { flex: 0, alignSelf: "flex-start", marginTop: 10, paddingHorizontal: 16, backgroundColor: palette.red50, borderColor: palette.red50 },
  off: { opacity: 0.5 },
  buttonText: { fontSize: 13, fontFamily: "Figtree_700Bold", color: palette.slate700 },
  empty: { alignItems: "center", paddingTop: 70, paddingHorizontal: 30 },
  emptyIcon: { width: 80, height: 80, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: palette.violet50 },
  emptyTitle: { marginTop: 14, fontSize: 18, fontFamily: "Figtree_700Bold", color: palette.slate900 },
  emptySub: { marginTop: 6, textAlign: "center", fontSize: 13, lineHeight: 19, fontFamily: "Figtree_500Medium", color: palette.slate500 },
});
