import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth-context";
import { api } from "@/src/api";
import { fontSize, spacing, useTheme } from "@/src/theme";
import { BarChart, CenteredLoader, ScreenHeader, SectionCard, StatCard, formatINR } from "@/src/ui";

type Dash = {
  total_users: number;
  total_managers: number;
  total_departments: number;
  total_expenses_amount: number;
  total_expenses_count: number;
  chart: { month: string; total: number }[];
};

export default function AdminDashboard() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [data, setData] = useState<Dash | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const d = await api.get<Dash>("/dashboard/admin");
    setData(d);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><CenteredLoader /></SafeAreaView>;

  const chartData = data.chart.map((c) => ({ label: c.month.split("-")[1], value: c.total }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
      >
        <ScreenHeader title="Admin Dashboard" subtitle={`Welcome, ${user?.name || ""}`} />

        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <StatCard testID="stat-users" label="Total Users" value={String(data.total_users)} icon="people-outline" />
            <StatCard testID="stat-managers" label="Managers" value={String(data.total_managers)} icon="briefcase-outline" accent={colors.brandSecondary} />
          </View>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <StatCard testID="stat-departments" label="Departments" value={String(data.total_departments)} icon="git-branch-outline" accent={colors.info} />
            <StatCard testID="stat-expenses" label="Expenses" value={formatINR(data.total_expenses_amount)} icon="cash-outline" accent={colors.success} />
          </View>
        </View>

        <View style={{ padding: spacing.lg }}>
          <SectionCard testID="admin-chart-card">
            <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
              Monthly Trend
            </Text>
            <BarChart data={chartData} color={colors.brandPrimary} testID="admin-chart" />
          </SectionCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
