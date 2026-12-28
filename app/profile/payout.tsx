// Where a host's earnings are paid. The server says which fields each country needs.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@clerk/clerk-expo";
import { apiFetch } from "../../lib/apiFetch";
import { palette } from "../../constants/theme";
import { Screen, Group, Row, Field, Button, Loading, ErrorText, useApi, S } from "../../components/profile/SettingsUI";

type FormField = { key: string; label: string; placeholder?: string; digits?: boolean; account?: boolean; optional?: boolean };
type Country = { code: string; name: string; fields: FormField[] };
type Saved = { country: string; holderName: string; last4: string };

export default function PayoutDetails() {
  const { base } = useApi();
  const { getToken } = useAuth();
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const insets = useSafeAreaInsets();

  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState("IN");
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState<Saved | null>(null);
  const [holderName, setHolderName] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const request = useCallback(async (init?: RequestInit) => {
    const res = await apiFetch(`${base}/api/payouts`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await tokenRef.current()}` },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || "Something went wrong. Please try again.");
    return json;
  }, [base]);

  const load = useCallback(async () => {
    try {
      const { account, countries: list } = await request();
      setCountries(list);
      setSaved(account);
      if (account) { setHolderName(account.holderName); setCountry(account.country); }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setError("");
    setDone(false);
    const account = fields.find((f) => f.account);
    if (account && (values[account.key] || "").replace(/\s/g, "") !== confirm.replace(/\s/g, "")) return setError("The two account numbers do not match.");
    setBusy(true);
    try {
      await request({ method: "PUT", body: JSON.stringify({ country, holderName, values }) });
      setValues({});
      setConfirm("");
      setDone(true);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const selected = countries.find((c) => c.code === country);
  const fields = selected?.fields || [];
  const complete = !!holderName && !!confirm && fields.every((f) => f.optional || values[f.key]);

  const choose = (code: string) => {
    setCountry(code);
    setValues({}); // the old country's fields do not carry over
    setConfirm("");
    setError("");
    setDone(false);
    setPicking(false);
    setSearch("");
  };

  return (
    <Screen title="Payout details">
      {loading ? <Loading /> : (
        <>
          {saved && (
            <Group title="Saved account">
              <Row icon="card-outline" label={`•••• ${saved.last4}`} hint={`${saved.holderName} · ${countries.find((c) => c.code === saved.country)?.name || saved.country}`} last />
            </Group>
          )}
          {!selected ? <ErrorText text={error} /> : (
            <>
              <Group title="Country of your bank account">
                <Row icon="globe-outline" label={selected.name} hint="Tap to change" onPress={() => setPicking(true)} last />
              </Group>
              <Field label="Account holder name" value={holderName} onChangeText={setHolderName} placeholder="As written in the bank" autoCapitalize="words" />
              {fields.map((f) => (
                <React.Fragment key={`${country}-${f.key}`}>
                  <Field
                    label={`${saved && f.account ? "New " : ""}${f.label}${f.optional ? " (optional)" : ""}`}
                    value={values[f.key] || ""}
                    onChangeText={(v) => setValues((old) => ({ ...old, [f.key]: v }))}
                    placeholder={f.placeholder}
                    keyboardType={f.digits ? "number-pad" : "default"}
                    autoCapitalize={["bankName", "address", "countryName"].includes(f.key) ? "words" : "characters"}
                    secureTextEntry={f.account}
                  />
                  {f.account && (
                    <Field label={`Re-enter ${f.label.toLowerCase()}`} value={confirm} onChangeText={setConfirm} keyboardType={f.digits ? "number-pad" : "default"} autoCapitalize="characters" />
                  )}
                </React.Fragment>
              ))}
              <ErrorText text={error} />
              {done && <Text style={[S.hint, { marginBottom: 12, textAlign: "center" }]}>Payout details saved.</Text>}
              <Button label={saved ? "Update details" : "Save details"} onPress={save} busy={busy} disabled={!complete} />
            </>
          )}

          <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
            <View style={{ flex: 1, backgroundColor: palette.slate50, paddingTop: insets.top + 12, paddingHorizontal: 16 }}>
              <Field label="Choose your country" value={search} onChangeText={setSearch} placeholder="Search" />
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
                <Group>
                  {countries
                    .filter((c) => c.code === "OTHER" || c.name.toLowerCase().includes(search.trim().toLowerCase()))
                    .map((c, i, list) => <Row key={c.code} icon={c.code === country ? "radio-button-on" : "radio-button-off"} label={c.name} onPress={() => choose(c.code)} last={i === list.length - 1} />)}
                </Group>
              </ScrollView>
            </View>
          </Modal>
        </>
      )}
    </Screen>
  );
}
