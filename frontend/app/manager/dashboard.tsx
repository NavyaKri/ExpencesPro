import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth-context";
import { api } from "@/src/api";
import { fontSize, spacing, useTheme } from "@/src/theme";
import { BarChart, CenteredLoader, ScreenHeader, SectionCard, StatCard, formatINR } from "@/src/ui";

type Dash = {
  employees_count: number;
  pending_count: number;
  pending_amount: number;
  approved_amount: number;
  paid_amount: number;
  chart: { month: string; total: number }[];
};

export default function ManagerDashboard() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [data, setData] = useState<Dash | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const d = await api.get<Dash>("/dashboard/manager");
    setData(d);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><CenteredLoader /></SafeAreaView>;

  const chartData = data.chart.map((c) => ({
    label: c.month.split("-")[1],
    value: c.total,
  }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
      >
        <ScreenHeader title="Manager Dashboard" subtitle={`Welcome, ${user?.name || ""}`} />

        <View style={{ flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg }}>
          <StatCard testID="stat-employees" label="Team Size" value={String(data.employees_count)} icon="people-outline" />
          <StatCard testID="stat-pending" label="Pending" value={String(data.pending_count)} icon="hourglass-outline" accent={colors.warning} />
        </View>

        <View style={{ flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg, marginTop: spacing.md }}>
          <StatCard testID="stat-approved-amt" label="Approved" value={formatINR(data.approved_amount)} icon="checkmark-circle-outline" accent={colors.success} />
          <StatCard testID="stat-paid-amt" label="Paid" value={formatINR(data.paid_amount)} icon="cash-outline" accent={colors.info} />
        </View>

        <View style={{ padding: spacing.lg }}>
          <SectionCard testID="chart-card">
            <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
              Expenses Overview
            </Text>
            <BarChart data={chartData} color={colors.brandPrimary} testID="expenses-chart" />
          </SectionCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
