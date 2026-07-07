import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Expense } from "@/src/api";
import { ExpenseListItem } from "@/src/expense-item";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, EmptyState, FilterChipsRow, PrimaryButton, ScreenHeader } from "@/src/ui";

type StatusFilter = "pending" | "approved" | "rejected" | "paid" | "all";

export default function ManagerApprovals() {
  const { colors } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<Expense[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const path = filter === "all" ? "/expenses" : `/expenses?status=${filter}`;
    const rows = await api.get<Expense[]>(path);
    setItems(rows);
    setSelected(new Set());
  }, [filter]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const toggle = (id: string, v: boolean) => {
    const next = new Set(selected);
    if (v) next.add(id);
    else next.delete(id);
    setSelected(next);
  };

  const bulkApprove = async () => {
    if (selected.size === 0) return;
    setBusy(true);
    try {
      await api.post("/expenses/bulk-approve", { expense_ids: Array.from(selected) });
      await load();
    } finally {
      setBusy(false);
    }
  };

  const filtered = (items || []).filter((i) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (i.employee_name || "").toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      (i.description || "").toLowerCase().includes(q)
    );
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="Approve Expenses" />

      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <TextInput
          testID="approvals-search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search employee or category"
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
            padding: spacing.md, color: colors.onSurface,
            borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
          }}
        />
      </View>

      <FilterChipsRow<StatusFilter>
        testID="approvals-filter-row"
        value={filter}
        onChange={setFilter}
        options={[
          { key: "pending", label: "Pending" },
          { key: "approved", label: "Approved" },
          { key: "paid", label: "Paid" },
          { key: "rejected", label: "Rejected" },
          { key: "all", label: "All" },
        ]}
      />

      {items === null ? (
        <CenteredLoader />
      ) : filtered.length === 0 ? (
        <EmptyState
          testID="empty-approvals"
          icon="checkmark-done-outline"
          title="All caught up!"
          subtitle="No expenses to review"
        />
      ) : (
        <FlatList
          testID="approvals-list"
          data={filtered}
          keyExtractor={(e) => e.expense_id}
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
          renderItem={({ item }) => (
            <ExpenseListItem
              testID={`approve-item-${item.expense_id}`}
              expense={item}
              showEmployee
              checked={selected.has(item.expense_id)}
              onCheck={filter === "pending" ? (v) => toggle(item.expense_id, v) : undefined}
              onPress={() => router.push({ pathname: "/expense/[id]", params: { id: item.expense_id } })}
            />
          )}
        />
      )}

      {selected.size > 0 && (
        <View
          testID="bulk-action-bar"
          style={{
            position: "absolute",
            left: spacing.lg,
            right: spacing.lg,
            bottom: spacing.lg,
            backgroundColor: colors.surfaceInverse,
            borderRadius: radius.lg,
            padding: spacing.md,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
          }}
        >
          <Ionicons name="checkmark-circle" size={22} color={colors.brandSecondary} />
          <Text style={{ color: colors.onSurfaceInverse, fontSize: fontSize.md, fontWeight: "700", flex: 1 }}>
            {selected.size} selected
          </Text>
          <PrimaryButton
            testID="bulk-approve-btn"
            label={`Approve ${selected.size}`}
            variant="success"
            loading={busy}
            onPress={bulkApprove}
          />
        </View>
      )}
    </SafeAreaView>
  );
}
