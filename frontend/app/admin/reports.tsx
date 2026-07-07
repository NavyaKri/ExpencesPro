import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, FilterChipsRow, KVRow, ScreenHeader, SectionCard, formatINR } from "@/src/ui";

type Report = {
  report_type: string;
  month: string;
  total_amount: number;
  total_count: number;
  by_status: Record<string, number>;
  by_category: Record<string, number>;
  employees: { user_id: string; name: string; email: string; amount: number; count: number }[];
};

type ReportType = "monthly" | "pending" | "paid";

function monthOptions() {
  const arr: { key: string; label: string }[] = [];
  const d = new Date();
  for (let i = 0; i < 6; i++) {
    const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}`;
    arr.push({ key, label: dd.toLocaleString("en-US", { month: "short", year: "2-digit" }) });
  }
  return arr;
}

export default function AdminReports() {
  const { colors } = useTheme();
  const [type, setType] = useState<ReportType>("monthly");
  const [month, setMonth] = useState(monthOptions()[0].key);
  const [data, setData] = useState<Report | null>(null);

  const load = useCallback(async () => {
    const r = await api.get<Report>(`/reports/summary?report_type=${type}&month=${month}`);
    setData(r);
  }, [type, month]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><CenteredLoader /></SafeAreaView>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="Reports" subtitle={`${data.total_count} expenses · ${formatINR(data.total_amount)}`} />

      <FilterChipsRow<ReportType>
        testID="report-type-row"
        value={type}
        onChange={setType}
        options={[
          { key: "monthly", label: "Monthly" },
          { key: "pending", label: "Pending" },
          { key: "paid", label: "Paid" },
        ]}
      />

      <FilterChipsRow<string>
        testID="report-month-row"
        value={month}
        onChange={setMonth}
        options={monthOptions()}
      />

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SectionCard testID="report-status-card">
          <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
            By Status
          </Text>
          {Object.entries(data.by_status).map(([k, v]) => (
            <KVRow key={k} label={k.charAt(0).toUpperCase() + k.slice(1)} value={formatINR(v)} />
          ))}
        </SectionCard>

        <SectionCard testID="report-category-card">
          <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
            By Category
          </Text>
          {Object.keys(data.by_category).length === 0 ? (
            <Text style={{ color: colors.muted }}>No data</Text>
          ) : (
            Object.entries(data.by_category)
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => <KVRow key={k} label={k} value={formatINR(v)} />)
          )}
        </SectionCard>

        <SectionCard testID="report-employees-card">
          <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
            By Employee
          </Text>
          {data.employees.length === 0 ? (
            <Text style={{ color: colors.muted }}>No data</Text>
          ) : (
            data.employees.map((e) => (
              <View
                key={e.user_id}
                style={{
                  flexDirection: "row", justifyContent: "space-between",
                  paddingVertical: spacing.sm,
                  borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.onSurface, fontSize: fontSize.sm, fontWeight: "700" }}>{e.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>{e.count} expenses</Text>
                </View>
                <Text style={{ color: colors.onSurface, fontSize: fontSize.sm, fontWeight: "700" }}>
                  {formatINR(e.amount)}
                </Text>
              </View>
            ))
          )}
        </SectionCard>

        <Text style={{ color: colors.muted, textAlign: "center", fontSize: fontSize.xs, marginTop: spacing.md }}>
          Export to Excel / PDF coming after deployment
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
