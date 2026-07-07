import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Expense } from "@/src/api";
import { ExpenseListItem } from "@/src/expense-item";
import { radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, EmptyState, FilterChipsRow, ScreenHeader } from "@/src/ui";

function monthOptions() {
  const arr: { key: string; label: string }[] = [];
  const d = new Date();
  for (let i = 0; i < 6; i++) {
    const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}`;
    const label = i === 0 ? "This month" : dd.toLocaleString("en-US", { month: "short", year: "numeric" });
    arr.push({ key, label });
  }
  arr.push({ key: "all", label: "All time" });
  return arr;
}

export default function EmployeeHistory() {
  const { colors } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<Expense[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [month, setMonth] = useState<string>(monthOptions()[0].key);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    const q = month === "all" ? "/expenses?scope=mine" : `/expenses?scope=mine&month=${month}`;
    const rows = await api.get<Expense[]>(q);
    setItems(rows);
  }, [month]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const filtered = (items || []).filter((i) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return i.category.toLowerCase().includes(q) || (i.description || "").toLowerCase().includes(q);
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="History" subtitle="Filter by month or search" />

      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <TextInput
          testID="history-search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search"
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

      <FilterChipsRow<string>
        testID="month-filter-row"
        value={month}
        onChange={setMonth}
        options={monthOptions()}
      />

      {items === null ? (
        <CenteredLoader />
      ) : filtered.length === 0 ? (
        <EmptyState testID="empty-history" title="No expenses" subtitle="Try a different period" icon="calendar-outline" />
      ) : (
        <FlatList
          testID="history-list"
          data={filtered}
          keyExtractor={(e) => e.expense_id}
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
          renderItem={({ item }) => (
            <ExpenseListItem
              testID={`history-item-${item.expense_id}`}
              expense={item}
              onPress={() => router.push({ pathname: "/expense/[id]", params: { id: item.expense_id } })}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}
