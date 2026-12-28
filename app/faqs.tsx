import React, { useState } from "react";
import { Text } from "react-native";
import { Screen, Group, Row, S as UI } from "../components/profile/SettingsUI";

const FAQS: [string, string][] = [
  ["Where is my check-in code?", "My Bookings, Going, Show OTP. It unlocks 60 minutes before the event."],
  ["How do I cancel?", "Guests cancel from the event page. Hosts cancel from the Manage screen."],
  ["How long does a refund take?", "The team reviews it in 3 to 5 working days. An approved refund usually takes 5 to 7 more working days to reach your bank."],
  ["Why is my event not live?", "New and edited events are reviewed first. If changes are needed, open the event and tap Edit and fix."],
  ["Will the person I report know it was me?", "Your name is not shown in the notice they get."],
  ["Can I appeal a warning or suspension?", "Yes, once for each notice. Open Account notices and tap Appeal."],
];

export default function FaqsScreen() {
  const [open, setOpen] = useState(-1);
  return (
    <Screen title="FAQs">
      <Group>
        {FAQS.map(([q, a], i) => (
          <React.Fragment key={q}>
            <Row icon={open === i ? "chevron-down" : "help-outline"} label={q} onPress={() => setOpen(open === i ? -1 : i)} last={i === FAQS.length - 1 && open !== i} />
            {open === i && <Text style={[UI.hint, { paddingHorizontal: 16, paddingBottom: 14 }]}>{a}</Text>}
          </React.Fragment>
        ))}
      </Group>
    </Screen>
  );
}
