import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, TextInput, View, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Expense } from "@/src/api";
import { ExpenseListItem } from "@/src/expense-item";
import { radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, EmptyState, FilterChipsRow, ScreenHeader } from "@/src/ui";

type StatusFilter = "all" | "pending" | "approved" | "paid" | "rejected";

export default function EmployeeExpenses() {
  const { colors } = useTheme();
  const router = useRouter();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Expense[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const path = filter === "all" ? "/expenses?scope=mine" : `/expenses?scope=mine&status=${filter}`;
    const rows = await api.get<Expense[]>(path);
    setItems(rows);
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) =>
      i.category.toLowerCase().includes(q) || (i.description || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="My Expenses" subtitle="Track and manage your submissions" />

      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <TextInput
          testID="search-input"
          value={search}
          onChangeText={setSearch}
          placeholder="Search expenses..."
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.surfaceSecondary,
            borderRadius: radius.md,
            padding: spacing.md,
            color: colors.onSurface,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
          }}
        />
      </View>

      <FilterChipsRow<StatusFilter>
        testID="status-filter-row"
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All" },
          { key: "pending", label: "Pending" },
          { key: "approved", label: "Approved" },
          { key: "paid", label: "Paid" },
          { key: "rejected", label: "Rejected" },
        ]}
      />

      {items === null ? (
        <CenteredLoader />
      ) : filtered.length === 0 ? (
        <EmptyState
          testID="empty-expenses"
          icon="receipt-outline"
          title="No expenses found"
          subtitle={search ? "Try a different search" : "No expenses yet"}
        />
      ) : (
        <FlatList
          testID="expenses-list"
          data={filtered}
          keyExtractor={(e) => e.expense_id}
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
          renderItem={({ item }) => (
            <ExpenseListItem
              testID={`expense-item-${item.expense_id}`}
              expense={item}
              onPress={() => router.push({ pathname: "/expense/[id]", params: { id: item.expense_id } })}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}
