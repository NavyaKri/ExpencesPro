import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth-context";
import { api, Expense } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, Divider, KVRow, PrimaryButton, ScreenHeader, SectionCard, StatusPill, categoryIcon, formatINR } from "@/src/ui";

export default function ExpenseDetails() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [expense, setExpense] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    const e = await api.get<Expense>(`/expenses/${id}`);
    setExpense(e);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const isOwner = expense && user && expense.user_id === user.user_id;
  const canModerate = user && (user.role === "manager" || user.role === "admin") && expense?.status === "pending";
  const canEdit = isOwner && expense?.status === "pending";

  const previewUri = useMemo(() => {
    if (!expense?.receipt_base64) return null;
    return `data:${expense.receipt_mime || "image/jpeg"};base64,${expense.receipt_base64}`;
  }, [expense]);

  const approve = async () => {
    if (!expense) return;
    setBusy(true); setError(null);
    try {
      await api.post(`/expenses/${expense.expense_id}/approve`, {});
      await load();
    } catch (e: any) { setError(e?.message || "Failed"); }
    finally { setBusy(false); }
  };

  const reject = async () => {
    if (!expense) return;
    if (!reason.trim()) { setError("Reason required"); return; }
    setBusy(true); setError(null);
    try {
      await api.post(`/expenses/${expense.expense_id}/reject`, { reason });
      setRejectMode(false); setReason("");
      await load();
    } catch (e: any) { setError(e?.message || "Failed"); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!expense) return;
    setBusy(true); setError(null);
    try {
      await api.del(`/expenses/${expense.expense_id}`);
      router.back();
    } catch (e: any) { setError(e?.message || "Failed"); setBusy(false); }
  };

  if (!expense) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
        <ScreenHeader title="Expense" onBack={() => router.back()} />
        <CenteredLoader />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "bottom"]}>
      <ScreenHeader title="Expense Details" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SectionCard testID="expense-summary">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View
              style={{
                width: 52, height: 52, borderRadius: radius.md,
                backgroundColor: colors.brandTertiary,
                alignItems: "center", justifyContent: "center",
              }}
            >
              <Ionicons name={categoryIcon(expense.category)} size={26} color={colors.onBrandTertiary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.muted, fontSize: fontSize.sm }}>{expense.employee_name}</Text>
              <Text style={{ color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "800" }}>
                {expense.category}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <Text style={{ color: colors.onSurface, fontSize: fontSize.xxl, fontWeight: "800" }}>
                {formatINR(expense.amount)}
              </Text>
              <StatusPill status={expense.status} />
            </View>
          </View>
          <Divider />
          <KVRow label="Date" value={expense.date} />
          <KVRow label="Category" value={expense.category} />
          {expense.description ? <KVRow label="Description" value={expense.description} /> : null}
          {expense.employee_phone ? <KVRow label="Phone" value={expense.employee_phone} /> : null}
        </SectionCard>

        {previewUri ? (
          <SectionCard>
            <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "700", marginBottom: spacing.sm }}>
              Receipt
            </Text>
            <Image testID="receipt-image" source={{ uri: previewUri }} style={{ width: "100%", height: 300, borderRadius: radius.md }} resizeMode="contain" />
          </SectionCard>
        ) : (
          <SectionCard>
            <View style={{ alignItems: "center", padding: spacing.lg }}>
              <Ionicons name="document-outline" size={32} color={colors.muted} />
              <Text style={{ color: colors.muted, marginTop: spacing.xs }}>No receipt attached</Text>
            </View>
          </SectionCard>
        )}

        {(expense.status === "approved" || expense.status === "paid") && expense.approved_by_name && (
          <SectionCard>
            <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "700", marginBottom: spacing.sm }}>
              History
            </Text>
            <KVRow label="Approved by" value={expense.approved_by_name} />
            {expense.paid_by_name && <KVRow label="Paid by" value={expense.paid_by_name} />}
            {expense.payment_remarks && <KVRow label="Remarks" value={expense.payment_remarks} />}
          </SectionCard>
        )}

        {expense.status === "rejected" && (
          <SectionCard>
            <Text style={{ color: colors.error, fontSize: fontSize.md, fontWeight: "700" }}>
              Rejected
            </Text>
            {expense.rejection_reason && (
              <Text style={{ color: colors.onSurface, fontSize: fontSize.sm, marginTop: spacing.xs }}>
                Reason: {expense.rejection_reason}
              </Text>
            )}
          </SectionCard>
        )}

        {error && <Text testID="details-error" style={{ color: colors.error, textAlign: "center" }}>{error}</Text>}

        {rejectMode ? (
          <View style={{ gap: spacing.md }}>
            <TextInput
              testID="reject-reason-input"
              value={reason}
              onChangeText={setReason}
              placeholder="Reason for rejection"
              placeholderTextColor={colors.muted}
              multiline
              style={{
                backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
                padding: spacing.md, minHeight: 80, textAlignVertical: "top",
                color: colors.onSurface,
                borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
              }}
            />
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <PrimaryButton testID="cancel-reject-btn" label="Cancel" variant="secondary" onPress={() => setRejectMode(false)} style={{ flex: 1 }} />
              <PrimaryButton testID="confirm-reject-btn" label="Confirm Reject" variant="danger" loading={busy} onPress={reject} style={{ flex: 1 }} />
            </View>
          </View>
        ) : canModerate ? (
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <PrimaryButton testID="reject-btn" label="Reject" variant="danger" onPress={() => setRejectMode(true)} style={{ flex: 1 }} />
            <PrimaryButton testID="approve-btn" label="Approve" variant="success" loading={busy} onPress={approve} style={{ flex: 1 }} />
          </View>
        ) : canEdit ? (
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <PrimaryButton
              testID="edit-expense-btn"
              label="Edit"
              variant="secondary"
              icon="create-outline"
              onPress={() => router.push({ pathname: "/employee/add", params: { id: expense.expense_id } })}
              style={{ flex: 1 }}
            />
            <PrimaryButton testID="delete-expense-btn" label="Delete" variant="danger" icon="trash-outline" onPress={remove} loading={busy} style={{ flex: 1 }} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
