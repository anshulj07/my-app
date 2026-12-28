import React, { useState } from "react";
import { symbolOf } from "../../lib/currency";
import { lastEventDate } from "../../lib/eventLimits";
import { View, Text, TextInput, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert, Keyboard, Platform } from "react-native";
import { Modalize } from "react-native-modalize";
import { WebView } from "react-native-webview";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { Suggestion, ListingKind } from "../AddEventModal/types";
import { formatTime12h } from "../AddEventModal/utils/time";
import { BannerImageSection } from "../AddEventModal/AddEventFields";
import { Field, Chip, Button, Group, Row, ErrorText, S as UI, F } from "../profile/SettingsUI";
import { palette } from "../../constants/theme";
import { FixNote, FixSummary, type Fix } from "../moderation/FixNote";

type ModalizeHandle = { open: () => void; close: () => void; };

export default function EditEventModalView(props: {
  sheetRef: React.RefObject<ModalizeHandle | null>;
  onClosed: () => void;
  modalHeight: number;
  isCreator: boolean;
  canSave: boolean;
  fixes: Fix[];
  title: string; setTitle: (v: string) => void;
  description: string; setDescription: (v: string) => void;
  kind: ListingKind; setKind: (v: ListingKind) => void;
  priceText: string; setPriceText: (v: string) => void;
  country?: string;
  dateISO: string; setDateISO: (v: string) => void;
  time24: string; setTime24: (v: string) => void;
  bannerUri: string | null; setBannerUri: (v: string | null) => void;
  meetupPoint: string; setMeetupPoint: (v: string) => void;
  query: string; setQuery: (v: string) => void;
  suggestions: Suggestion[]; loadingSug: boolean;
  onPickSuggestion: (s: Suggestion) => void;
  selectedAddress: string;
  mapRef: React.RefObject<WebView | null>;
  mapHtml: string;
  onMapMessage: (e: any) => void;
  GOOGLE_KEY?: string;
  err: string | null;
  submitting: boolean; deleting: boolean;
  limitEnabled: boolean; setLimitEnabled: (v: boolean) => void;
  capacityText: string; setCapacityText: (v: string) => void;
  onClosePress: () => void; onSave: () => void; onDelete: () => void;
}) {
  const [picker, setPicker] = useState<"date" | "time" | null>(null);

  const date = props.dateISO ? new Date(`${props.dateISO}T12:00:00`) : new Date();
  const time = new Date();
  const [hh, mm] = (props.time24 || "").split(":").map((x) => parseInt(x, 10));
  if (Number.isFinite(hh)) time.setHours(hh, Number.isFinite(mm) ? mm : 0, 0, 0);
  const paid = props.kind === "event_paid";

  const confirmDelete = () =>
    Alert.alert("Delete this event?", "It will be removed for everyone. This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: props.onDelete },
    ]);

  return (
    <Modalize
      ref={props.sheetRef}
      onClosed={props.onClosed}
      modalHeight={props.modalHeight}
      modalStyle={L.modal}
      withHandle={false}
      overlayStyle={{ backgroundColor: "rgba(15,23,42,0.5)" }}
      scrollViewProps={{ keyboardShouldPersistTaps: "always", showsVerticalScrollIndicator: false, scrollEnabled: false }}
      panGestureEnabled={false}
      withReactModal
      reactModalProps={{ presentationStyle: "overFullScreen", transparent: true, statusBarTranslucent: true, onRequestClose: props.onClosePress }}
    >
      <View style={{ height: props.modalHeight }}>
        <View style={L.header}>
          <Pressable onPress={props.onClosePress} style={L.round} accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={palette.slate900} />
          </Pressable>
          <Text style={UI.title}>Edit event</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={L.body} nestedScrollEnabled keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
          {props.fixes.length > 0 && <View style={{ marginTop: -10, marginBottom: 10 }}><FixSummary fixes={props.fixes} /></View>}
          <Text style={UI.fieldLabel}>Cover photo</Text>
          <View style={{ marginBottom: 16 }}>
            <BannerImageSection bannerUri={props.bannerUri} setBannerUri={props.setBannerUri} />
          </View>
          <FixNote fixes={props.fixes} field="banner" />

          <Field label="Event title" value={props.title} onChangeText={props.setTitle} placeholder="Event title" />
          <FixNote fixes={props.fixes} field="title" />
          <Field label="Description" value={props.description} onChangeText={props.setDescription} placeholder="Agenda, meeting point, what to bring" multiline />
          <FixNote fixes={props.fixes} field="description" />

          <Text style={UI.fieldLabel}>Ticket</Text>
          <View style={[UI.chipWrap, { marginBottom: 16 }]}>
            <Chip label="Free" active={!paid} onPress={() => props.setKind("event_free")} />
            <Chip label="Paid" active={paid} onPress={() => props.setKind("event_paid")} />
          </View>
          {paid && <Field label={`Price per person (${symbolOf(props.country).trim()})`} value={props.priceText} onChangeText={props.setPriceText} keyboardType="number-pad" placeholder="299" />}
          <FixNote fixes={props.fixes} field="price" />

          <Group title="When">
            <Row icon="calendar-outline" label="Date" value={props.dateISO ? date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Choose"} onPress={() => setPicker("date")} />
            <Row icon="time-outline" label="Start time" value={Number.isFinite(hh) ? formatTime12h(hh, mm) : "Choose"} onPress={() => setPicker("time")} last />
          </Group>
          <FixNote fixes={props.fixes} field="date" />

          <Field label="Location" value={props.query} onChangeText={props.setQuery} placeholder="Search address or venue"
            right={!!props.query ? (
              <Pressable hitSlop={12} onPress={() => props.setQuery("")} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={palette.slate400} />
              </Pressable>
            ) : <Ionicons name="search" size={18} color={palette.slate400} />} />
          {(props.loadingSug || props.suggestions.length > 0) && !props.selectedAddress && (
            <Group>
              {props.loadingSug ? <ActivityIndicator style={{ padding: 16 }} color={palette.violet600} /> : props.suggestions.map((s, i) => (
                <Row key={s.id} icon="location-outline" label={s.main} hint={s.secondary} last={i === props.suggestions.length - 1}
                  onPress={() => { Keyboard.dismiss(); props.onPickSuggestion(s); }} />
              ))}
            </Group>
          )}
          {!!props.GOOGLE_KEY && (
            <View style={L.map}>
              <WebView<{}> ref={props.mapRef} style={{ flex: 1 }} originWhitelist={["*"]}
                source={{ html: props.mapHtml, baseUrl: "https://localhost" }} onMessage={props.onMapMessage} />
            </View>
          )}
          <Text style={[UI.hint, { marginBottom: 22 }]}>{props.selectedAddress || "Search, or tap the map to drop a pin."}</Text>
          <FixNote fixes={props.fixes} field="location" />

          <Field label="Meetup point / landmark" value={props.meetupPoint} onChangeText={props.setMeetupPoint} placeholder="e.g. Main gate, next to the clock tower" />

          <Text style={UI.fieldLabel}>Guest limit</Text>
          <View style={[UI.chipWrap, { marginBottom: 16 }]}>
            <Chip label="Unlimited" active={!props.limitEnabled} onPress={() => props.setLimitEnabled(false)} />
            <Chip label="Set a limit" active={props.limitEnabled} onPress={() => props.setLimitEnabled(true)} />
          </View>
          {props.limitEnabled && <Field label="Max people" value={props.capacityText} onChangeText={(t) => props.setCapacityText(t.replace(/[^\d]/g, ""))} keyboardType="number-pad" placeholder="20" />}
          <FixNote fixes={props.fixes} field="capacity" />

          {props.isCreator && (
            <Group>
              <Row icon="trash-outline" label={props.deleting ? "Deleting…" : "Delete event"} danger last onPress={props.deleting ? undefined : confirmDelete} />
            </Group>
          )}
          {!props.isCreator && <Text style={UI.hint}>Only the creator can edit this event.</Text>}
        </ScrollView>

        <View style={L.footer}>
          <ErrorText text={props.err} />
          <Button label="Save changes" onPress={props.onSave} busy={props.submitting} disabled={!props.canSave} />
        </View>

        {picker && (
          <DateTimePicker
            value={picker === "date" ? date : time}
            mode={picker}
            maximumDate={picker === "date" ? lastEventDate() : undefined}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={(event, d) => {
              setPicker(null);
              if (event.type === "dismissed" || !d) return;
              const two = (n: number) => String(n).padStart(2, "0");
              if (picker === "date") props.setDateISO(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`);
              else props.setTime24(`${two(d.getHours())}:${two(d.getMinutes())}`);
            }}
          />
        )}
      </View>
    </Modalize>
  );
}

const L = StyleSheet.create({
  modal: { borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: palette.slate50, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: palette.slate200 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.slate200, alignItems: "center", justifyContent: "center" },
  body: { padding: 16, paddingBottom: 32 },
  map: { height: 220, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: palette.slate200, marginBottom: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, borderTopWidth: 1, borderTopColor: palette.slate200, backgroundColor: palette.white },
});
