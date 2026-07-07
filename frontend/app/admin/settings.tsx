import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Department, Settings } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { CenteredLoader, Divider, KVRow, PrimaryButton, ScreenHeader, SectionCard } from "@/src/ui";

export default function AdminSettings() {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [depts, setDepts] = useState<Department[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [newDept, setNewDept] = useState("");
  const [showLogs, setShowLogs] = useState(false);

  const load = useCallback(async () => {
    const [s, d, l] = await Promise.all([
      api.get<Settings>("/settings"),
      api.get<Department[]>("/departments"),
      api.get<any[]>("/audit-logs?limit=50"),
    ]);
    setSettings(s);
    setDepts(d);
    setLogs(l);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const updateSettings = async (patch: Partial<Settings>) => {
    setBusy(true); setMsg(null);
    try {
      const updated = await api.put<Settings>("/settings", patch);
      setSettings(updated);
      setMsg("Saved");
    } catch (e: any) { setMsg(e?.message || "Failed"); }
    finally { setBusy(false); }
  };

  const addDept = async () => {
    if (!newDept.trim()) return;
    setBusy(true);
    try {
      await api.post("/departments", { name: newDept.trim() });
      setNewDept("");
      await load();
    } finally { setBusy(false); }
  };

  const delDept = async (id: string) => {
    await api.del(`/departments/${id}`);
    await load();
  };

  if (!settings) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><CenteredLoader /></SafeAreaView>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="Settings" subtitle="Manage system configuration" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SectionCard testID="settlement-settings-card">
          <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
            Settlement Configuration
          </Text>
          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>SETTLEMENT DAY OF MONTH</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginVertical: spacing.sm, flexWrap: "wrap" }}>
            {[1, 4, 7, 10, 15, 20, 25, 28].map((d) => (
              <Pressable
                key={d}
                testID={`settlement-day-${d}`}
                onPress={() => updateSettings({ settlement_day: d })}
                style={{
                  width: 42, height: 42, borderRadius: radius.md,
                  alignItems: "center", justifyContent: "center",
                  backgroundColor: settings.settlement_day === d ? colors.brandPrimary : colors.surfaceSecondary,
                  borderWidth: 1, borderColor: settings.settlement_day === d ? colors.brandPrimary : colors.border,
                }}
              >
                <Text style={{ color: settings.settlement_day === d ? "#FFFFFF" : colors.onSurface, fontWeight: "700" }}>{d}</Text>
              </Pressable>
            ))}
          </View>

          <Divider />

          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>REMINDER DAYS BEFORE</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginVertical: spacing.sm }}>
            {[1, 2, 3, 5, 7].map((d) => (
              <Pressable
                key={d}
                testID={`reminder-days-${d}`}
                onPress={() => updateSettings({ reminder_days_before: d })}
                style={{
                  flex: 1, height: 42, borderRadius: radius.md,
                  alignItems: "center", justifyContent: "center",
                  backgroundColor: settings.reminder_days_before === d ? colors.brandPrimary : colors.surfaceSecondary,
                  borderWidth: 1, borderColor: settings.reminder_days_before === d ? colors.brandPrimary : colors.border,
                }}
              >
                <Text style={{ color: settings.reminder_days_before === d ? "#FFFFFF" : colors.onSurface, fontWeight: "700" }}>
                  {d}d
                </Text>
              </Pressable>
            ))}
          </View>

          <Divider />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.xs }}>
            <Text style={{ color: colors.onSurface, fontSize: fontSize.sm }}>Notify Managers</Text>
            <Switch
              testID="notify-managers-switch"
              value={settings.notify_managers}
              onValueChange={(v) => updateSettings({ notify_managers: v })}
              trackColor={{ true: colors.brandPrimary }}
            />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.xs }}>
            <Text style={{ color: colors.onSurface, fontSize: fontSize.sm }}>Notify Employees</Text>
            <Switch
              testID="notify-employees-switch"
              value={settings.notify_employees}
              onValueChange={(v) => updateSettings({ notify_employees: v })}
              trackColor={{ true: colors.brandPrimary }}
            />
          </View>
          {msg && <Text style={{ color: colors.success, marginTop: spacing.sm }}>{msg}</Text>}
        </SectionCard>

        <SectionCard testID="departments-card">
          <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
            Departments
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <TextInput
              testID="new-dept-input"
              value={newDept}
              onChangeText={setNewDept}
              placeholder="New department name"
              placeholderTextColor={colors.muted}
              style={{
                flex: 1,
                backgroundColor: colors.surface, borderRadius: radius.md,
                padding: spacing.md, color: colors.onSurface,
                borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
              }}
            />
            <PrimaryButton testID="add-dept-btn" label="Add" onPress={addDept} loading={busy} />
          </View>
          <Divider />
          {depts.length === 0 ? (
            <Text style={{ color: colors.muted }}>No departments</Text>
          ) : (
            depts.map((d) => (
              <View
                key={d.department_id}
                style={{
                  flexDirection: "row", alignItems: "center",
                  paddingVertical: spacing.sm,
                  borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
                }}
              >
                <Ionicons name="git-branch-outline" size={18} color={colors.brandPrimary} />
                <Text style={{ flex: 1, color: colors.onSurface, fontSize: fontSize.md, marginLeft: spacing.sm }}>{d.name}</Text>
                <Pressable testID={`del-dept-${d.department_id}`} onPress={() => delDept(d.department_id)}>
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                </Pressable>
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard testID="audit-logs-card">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800" }}>Audit Logs</Text>
            <Pressable testID="view-logs-btn" onPress={() => setShowLogs(true)}>
              <Text style={{ color: colors.brandPrimary, fontWeight: "700" }}>View</Text>
            </Pressable>
          </View>
          <KVRow label="Total events" value={String(logs.length)} />
        </SectionCard>
      </ScrollView>

      <Modal visible={showLogs} animationType="slide" onRequestClose={() => setShowLogs(false)} testID="audit-modal">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
          <ScreenHeader title="Audit Logs" onBack={() => setShowLogs(false)} />
          <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
            {logs.map((l) => (
              <View
                key={l.audit_id}
                style={{
                  backgroundColor: colors.surfaceSecondary,
                  padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.sm,
                  borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.onSurface, fontWeight: "700", textTransform: "uppercase", fontSize: fontSize.xs }}>
                    {l.action} · {l.entity_type}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>
                    {l.user_name}
                  </Text>
                </View>
                <Text style={{ color: colors.muted, fontSize: fontSize.xs, marginTop: 2 }}>
                  {new Date(l.created_at).toLocaleString()}
                </Text>
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
