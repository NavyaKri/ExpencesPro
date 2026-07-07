import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { Avatar, CenteredLoader, Divider, EmptyState, KVRow, PrimaryButton, ScreenHeader, StatusPill, formatINR } from "@/src/ui";

type Settlement = {
  employee_id: string;
  employee_name: string;
  employee_email: string;
  phone?: string | null;
  upi_id?: string | null;
  approved_amount: number;
  paid_amount: number;
  expense_count: number;
  status: "pending" | "paid";
};

type Resp = { month: string; settlements: Settlement[] };

function monthOptions() {
  const arr: { key: string; label: string }[] = [];
  const d = new Date();
  for (let i = 0; i < 6; i++) {
    const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}`;
    const label = dd.toLocaleString("en-US", { month: "long", year: "numeric" });
    arr.push({ key, label });
  }
  return arr;
}

export default function ManagerSettlement() {
  const { colors } = useTheme();
  const [data, setData] = useState<Resp | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [month, setMonth] = useState(monthOptions()[0].key);
  const [selected, setSelected] = useState<Settlement | null>(null);
  const [stage, setStage] = useState<"idle" | "redirect" | "confirm">("idle");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await api.get<Resp>(`/settlement?month=${month}`);
    setData(d);
  }, [month]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const startPayment = async (s: Settlement) => {
    setSelected(s);
    setStage("redirect");
    setRemarks(`Reimbursement for ${monthOptions().find((m) => m.key === month)?.label || month}`);

    // Attempt UPI intent → fallback to PhonePe deep link
    const upi = s.upi_id;
    const upiUrl = upi
      ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(s.employee_name)}&am=${s.approved_amount}&cu=INR&tn=${encodeURIComponent("Reimbursement " + month)}`
      : null;

    try {
      if (upiUrl && (await Linking.canOpenURL(upiUrl))) {
        await Linking.openURL(upiUrl);
      } else if (Platform.OS === "android") {
        // Try PhonePe intent as fallback
        await Linking.openURL("phonepe://").catch(() => {});
      }
    } catch {}
    // Show confirm sheet regardless (user completes payment externally)
    setTimeout(() => setStage("confirm"), 300);
  };

  const confirmPaid = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await api.post("/settlement/pay", {
        employee_id: selected.employee_id,
        month,
        remarks,
      });
      setStage("idle");
      setSelected(null);
      await load();
    } catch (e) {
      // fall through
    } finally {
      setBusy(false);
    }
  };

  const cancelPaid = () => {
    setStage("idle");
    setSelected(null);
  };

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><CenteredLoader /></SafeAreaView>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="Monthly Settlement" subtitle={`Review and pay approved expenses`} />

      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md, flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        {monthOptions().slice(0, 3).map((m) => {
          const active = m.key === month;
          return (
            <Pressable
              key={m.key}
              testID={`month-${m.key}`}
              onPress={() => setMonth(m.key)}
              style={{
                paddingHorizontal: spacing.md, paddingVertical: 8,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: active ? colors.brandPrimary : colors.border,
                backgroundColor: active ? colors.brandPrimary : colors.surfaceSecondary,
              }}
            >
              <Text style={{ color: active ? "#FFFFFF" : colors.onSurface, fontSize: fontSize.sm, fontWeight: "700" }}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {data.settlements.length === 0 ? (
        <EmptyState
          testID="empty-settlement"
          icon="cash-outline"
          title="No settlements"
          subtitle="No approved expenses awaiting payment for this month"
        />
      ) : (
        <FlatList
          testID="settlement-list"
          data={data.settlements}
          keyExtractor={(s) => s.employee_id}
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
          renderItem={({ item }) => (
            <View
              testID={`settlement-item-${item.employee_id}`}
              style={{
                marginHorizontal: spacing.lg,
                marginBottom: spacing.md,
                padding: spacing.lg,
                backgroundColor: colors.surfaceSecondary,
                borderRadius: radius.lg,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Avatar name={item.employee_name} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800" }}>
                    {item.employee_name}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>
                    {item.phone || "No phone"} · {item.upi_id || "No UPI"}
                  </Text>
                </View>
              </View>
              <Divider />
              <KVRow label="Approved" value={formatINR(item.approved_amount)} />
              <KVRow label="Already paid" value={formatINR(item.paid_amount)} />
              <KVRow label="Expenses" value={String(item.expense_count)} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md }}>
                <StatusPill status={item.status} />
                <View style={{ flex: 1 }} />
                {item.approved_amount > 0 ? (
                  <PrimaryButton
                    testID={`pay-btn-${item.employee_id}`}
                    label={`Pay ${formatINR(item.approved_amount)}`}
                    icon="card-outline"
                    onPress={() => startPayment(item)}
                  />
                ) : (
                  <View
                    style={{
                      flexDirection: "row", alignItems: "center", gap: 4,
                      paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
                      backgroundColor: colors.successSoft, borderRadius: radius.md,
                    }}
                  >
                    <Ionicons name="checkmark" size={16} color={colors.success} />
                    <Text style={{ color: colors.success, fontWeight: "700" }}>Settled</Text>
                  </View>
                )}
              </View>
            </View>
          )}
        />
      )}

      {/* Redirect + Confirmation modal */}
      <Modal
        visible={stage !== "idle"}
        transparent
        animationType="fade"
        testID="payment-modal"
        onRequestClose={cancelPaid}
      >
        <View style={{ flex: 1, backgroundColor: "#00000099", alignItems: "center", justifyContent: "center", padding: spacing.lg }}>
          <View
            style={{
              backgroundColor: colors.surfaceSecondary,
              borderRadius: radius.lg,
              padding: spacing.xl,
              width: "100%",
              maxWidth: 420,
              gap: spacing.md,
            }}
          >
            {stage === "redirect" ? (
              <View style={{ alignItems: "center", gap: spacing.md }}>
                <View
                  style={{
                    width: 72, height: 72, borderRadius: 36,
                    backgroundColor: "#5F259F",
                    alignItems: "center", justifyContent: "center",
                  }}
                >
                  <Ionicons name="phone-portrait-outline" size={36} color="#FFFFFF" />
                </View>
                <Text style={{ color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "800", textAlign: "center" }}>
                  Redirecting to Payment
                </Text>
                <Text style={{ color: colors.muted, fontSize: fontSize.sm, textAlign: "center" }}>
                  Complete the transfer of {formatINR(selected?.approved_amount || 0)} to {selected?.employee_name} in your UPI app.
                </Text>
              </View>
            ) : (
              <View style={{ gap: spacing.md }}>
                <View style={{ alignItems: "center", gap: spacing.sm }}>
                  <View
                    style={{
                      width: 60, height: 60, borderRadius: 30,
                      backgroundColor: colors.successSoft,
                      alignItems: "center", justifyContent: "center",
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={40} color={colors.success} />
                  </View>
                  <Text style={{ color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "800", textAlign: "center" }}>
                    Did you successfully complete the payment?
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: fontSize.sm, textAlign: "center" }}>
                    {formatINR(selected?.approved_amount || 0)} to {selected?.employee_name}
                  </Text>
                </View>
                <TextInput
                  testID="payment-remarks-input"
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder="Remarks (optional)"
                  placeholderTextColor={colors.muted}
                  style={{
                    backgroundColor: colors.surface, borderRadius: radius.md,
                    padding: spacing.md, color: colors.onSurface,
                    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
                  }}
                />
                <View style={{ flexDirection: "row", gap: spacing.md, marginTop: spacing.sm }}>
                  <PrimaryButton testID="payment-no-btn" label="No" variant="secondary" onPress={cancelPaid} style={{ flex: 1 }} />
                  <PrimaryButton testID="payment-yes-btn" label="Yes, Mark Paid" variant="success" loading={busy} onPress={confirmPaid} style={{ flex: 1 }} />
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
