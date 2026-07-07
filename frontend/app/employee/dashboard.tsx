import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth-context";
import { api, Expense } from "@/src/api";
import { ExpenseListItem } from "@/src/expense-item";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, EmptyState, PrimaryButton, ScreenHeader, StatCard, formatINR } from "@/src/ui";

type Dash = {
  month: string;
  totals: { total: number; pending: number; approved: number; paid: number; rejected: number; count: number };
  recent: Expense[];
};

export default function EmployeeDashboard() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<Dash | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const d = await api.get<Dash>("/dashboard/employee");
    setData(d);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><CenteredLoader /></SafeAreaView>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
        testID="employee-dashboard-scroll"
      >
        <ScreenHeader
          title={`Hello, ${user?.name.split(" ")[0] || "there"}`}
          subtitle="Welcome back!"
          right={
            <View
              style={{
                width: 44, height: 44, borderRadius: 22,
                backgroundColor: colors.brandTertiary,
                alignItems: "center", justifyContent: "center",
              }}
            >
              <Text style={{ color: colors.onBrandTertiary, fontWeight: "800", fontSize: fontSize.md }}>
                {(user?.name || "?").slice(0, 1).toUpperCase()}
              </Text>
            </View>
          }
        />

        {/* Hero card */}
        <View
          testID="employee-hero-card"
          style={{
            marginHorizontal: spacing.lg,
            padding: spacing.xl,
            borderRadius: radius.lg,
            backgroundColor: colors.brandPrimary,
            gap: spacing.md,
          }}
        >
          <Text style={{ color: "#FFFFFFAA", fontSize: fontSize.sm, fontWeight: "600" }}>
            This Month Overview
          </Text>
          <Text style={{ color: "#FFFFFF", fontSize: 36, fontWeight: "800" }}>
            {formatINR(data.totals.total)}
          </Text>
          <Text style={{ color: "#FFFFFFAA", fontSize: fontSize.xs }}>
            Total Expenses · {data.totals.count} items
          </Text>
        </View>

        {/* Status stat chips */}
        <View style={{ flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg, marginTop: spacing.lg }}>
          <StatCard testID="stat-pending" label="Pending" value={formatINR(data.totals.pending)} accent={colors.warning} icon="hourglass-outline" />
          <StatCard testID="stat-approved" label="Approved" value={formatINR(data.totals.approved)} accent={colors.success} icon="checkmark-circle-outline" />
          <StatCard testID="stat-paid" label="Paid" value={formatINR(data.totals.paid)} accent={colors.info} icon="cash-outline" />
        </View>

        {/* Recent expenses */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.md }}>
          <Text style={{ color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "800" }}>
            Recent Expenses
          </Text>
          <Text
            testID="view-all-expenses"
            onPress={() => router.push("/employee/expenses")}
            style={{ color: colors.brandPrimary, fontSize: fontSize.sm, fontWeight: "700" }}
          >
            View All
          </Text>
        </View>

        {data.recent.length === 0 ? (
          <EmptyState
            testID="empty-recent"
            icon="receipt-outline"
            title="No expenses yet"
            subtitle="Tap the + button to log your first expense"
            action={
              <PrimaryButton
                testID="empty-add-btn"
                label="Add Expense"
                icon="add"
                onPress={() => router.push("/employee/add")}
              />
            }
          />
        ) : (
          data.recent.map((e) => (
            <ExpenseListItem
              key={e.expense_id}
              testID={`expense-item-${e.expense_id}`}
              expense={e}
              onPress={() => router.push({ pathname: "/expense/[id]", params: { id: e.expense_id } })}
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
