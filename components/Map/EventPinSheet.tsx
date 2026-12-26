// Map pin drawer: opens at half height, drag up and the same sheet becomes the full event page.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EventDetail, type EventDetailParams } from "../../app/newApp/event-detail";
import { palette } from "../../constants/theme";
import type { EventPin } from "./MapView";

const HALF = 0.55;

function toDetailParams(pin: any): EventDetailParams {
  return {
    eventId: pin._id,
    title: pin.title,
    emoji: pin.emoji,
    bannerUri: pin.bannerUri || pin.bannerImage || "",
    date: pin.date || "",
    time: pin.time || "",
    formattedAddress: pin.address || "",
    creatorName: pin.creatorName || "",
    creatorAvatar: pin.creatorAvatar || "",
    creatorClerkId: pin.creatorClerkId || "",
    kind: pin.kind || "event",
    priceCents: String(pin.priceCents ?? 0),
    joinPolicy: pin.joinPolicy || "anyone_can_join",
    isRecurring: String(pin.isRecurring === true),
    eventStr: JSON.stringify(pin),
  };
}

export default function EventPinSheet({ pin, onClose, onExpandedChange }: {
  pin: EventPin | null; onClose: () => void; onExpandedChange?: (expanded: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(0); // available height, measured
  const [expanded, setExpanded] = useState(false);
  const height = useRef(new Animated.Value(0)).current;
  const expandedRef = useRef(false);
  const fullRef = useRef(0);
  fullRef.current = full;

  const animateTo = (to: number, done?: () => void) =>
    Animated.timing(height, { toValue: to, duration: 220, useNativeDriver: false }).start(done);

  const snap = (open: boolean) => {
    expandedRef.current = open;
    setExpanded(open);
    animateTo(fullRef.current * (open ? 1 : HALF));
  };

  const close = () => animateTo(0, () => {
    expandedRef.current = false;
    setExpanded(false);
    onClose();
  });

  useEffect(() => {
    if (!pin || !full) return;
    height.setValue(0);
    snap(false);
  }, [pin?._id, full]);

  const { handle, body } = useMemo(() => {
    const base = () => fullRef.current * (expandedRef.current ? 1 : HALF);
    const drag = {
      onPanResponderMove: (_: unknown, g: { dy: number }) =>
        height.setValue(Math.min(fullRef.current, Math.max(0, base() - g.dy))),
      onPanResponderRelease: (_: unknown, g: { dy: number; vy: number }) => {
        if (g.dy < -50 || g.vy < -0.5) snap(true);
        else if (g.dy > 70 || g.vy > 0.8) expandedRef.current ? snap(false) : close();
        else snap(expandedRef.current);
      },
      onPanResponderTerminationRequest: () => false,
    };
    const vertical = (g: { dx: number; dy: number }) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx);
    return {
      handle: PanResponder.create({ onStartShouldSetPanResponder: () => true, ...drag }),
      // At half height a swipe anywhere moves the sheet; at full height the page scrolls.
      body: PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => !expandedRef.current && vertical(g),
        ...drag,
      }),
    };
  }, [onClose]);

  // Home hides its top bar while the drawer is full screen.
  useEffect(() => { onExpandedChange?.(!!pin && expanded); }, [pin, expanded]);

  if (!pin) return null;

  return (
    <View style={S.overlay} pointerEvents="box-none" onLayout={(e) => setFull(e.nativeEvent.layout.height)}>
      {/* Dims the map at half height so the drawer reads as its own layer. Touches pass through. */}
      {!expanded && <View style={S.scrim} pointerEvents="none" />}
      <Animated.View style={[S.sheet, !expanded && S.rounded, { height }]} {...body.panHandlers}>
        <EventDetail
          key={pin._id}
          params={toDetailParams(pin)}
          embedded={{ expanded, onBack: () => (expandedRef.current ? snap(false) : close()) }}
        />
        <View style={[S.handle, { top: expanded ? insets.top - 6 : 0 }]} {...handle.panHandlers}>
          <View style={[S.grabber, !expanded && S.grabberOnWhite]} />
        </View>
      </Animated.View>
    </View>
  );
}

const S = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", zIndex: 10000, elevation: 40 }, // above the map search header
  sheet: { backgroundColor: palette.white, overflow: "hidden", elevation: 40 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15,23,42,0.28)" },
  // White strip above the banner keeps the photo from running into the map.
  rounded: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 14 },
  handle: { position: "absolute", alignSelf: "center", width: 120, height: 32, alignItems: "center", paddingTop: 8, zIndex: 200, elevation: 40 },
  grabberOnWhite: { backgroundColor: palette.slate300, borderWidth: 0, marginTop: -3 },
  grabber: {
    width: 44, height: 5, borderRadius: 3, backgroundColor: palette.white,
    borderWidth: StyleSheet.hairlineWidth, borderColor: palette.slate400,
  },
});
