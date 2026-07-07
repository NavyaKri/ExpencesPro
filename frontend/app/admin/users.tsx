import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Department, User } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { Avatar, CenteredLoader, Divider, EmptyState, FilterChipsRow, PrimaryButton, ScreenHeader } from "@/src/ui";

type RoleFilter = "all" | "employee" | "manager" | "admin";

export default function AdminUsers() {
  const { colors } = useTheme();
  const [items, setItems] = useState<User[] | null>(null);
  const [depts, setDepts] = useState<Department[]>([]);
  const [managers, setManagers] = useState<User[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<RoleFilter>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<User | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const [users, ds] = await Promise.all([
      api.get<User[]>("/users"),
      api.get<Department[]>("/departments"),
    ]);
    setItems(users);
    setDepts(ds);
    setManagers(users.filter((u) => u.role === "manager"));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items || []).filter((u) => {
      if (filter !== "all" && u.role !== filter) return false;
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [items, filter, search]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader
        title="Manage Users"
        subtitle={`${filtered.length} users`}
        right={
          <Pressable
            testID="add-user-btn"
            onPress={() => setCreating(true)}
            style={{
              padding: 8, backgroundColor: colors.brandPrimary, borderRadius: radius.md,
            }}
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </Pressable>
        }
      />

      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <TextInput
          testID="users-search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search users"
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
            padding: spacing.md, color: colors.onSurface,
            borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
          }}
        />
      </View>

      <FilterChipsRow<RoleFilter>
        testID="users-filter-row"
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All" },
          { key: "employee", label: "Employees" },
          { key: "manager", label: "Managers" },
          { key: "admin", label: "Admins" },
        ]}
      />

      {items === null ? (
        <CenteredLoader />
      ) : filtered.length === 0 ? (
        <EmptyState testID="empty-users" icon="people-outline" title="No users" />
      ) : (
        <FlatList
          testID="users-list"
          data={filtered}
          keyExtractor={(u) => u.user_id}
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
          renderItem={({ item }) => (
            <Pressable
              testID={`user-item-${item.user_id}`}
              onPress={() => setEditing(item)}
              style={({ pressed }) => ({
                marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md,
                backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg,
                borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
                flexDirection: "row", alignItems: "center", gap: spacing.md,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Avatar name={item.name} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "700" }}>{item.name}</Text>
                <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>{item.email}</Text>
                <Text style={{ color: colors.muted, fontSize: fontSize.xs, marginTop: 2 }}>
                  {item.department_name || "—"} · {item.phone || "no phone"}
                </Text>
              </View>
              <View
                style={{
                  paddingHorizontal: spacing.sm, paddingVertical: 4,
                  borderRadius: radius.pill,
                  backgroundColor: colors.brandTertiary,
                }}
              >
                <Text style={{ color: colors.onBrandTertiary, fontSize: fontSize.xs, fontWeight: "700", textTransform: "uppercase" }}>
                  {item.role}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}

      {(editing || creating) && (
        <UserEditModal
          user={editing}
          creating={creating}
          departments={depts}
          managers={managers}
          onClose={() => { setEditing(null); setCreating(false); }}
          onSaved={async () => { setEditing(null); setCreating(false); await load(); }}
        />
      )}
    </SafeAreaView>
  );
}

function UserEditModal({
  user, creating, departments, managers, onClose, onSaved,
}: {
  user: User | null;
  creating: boolean;
  departments: Department[];
  managers: User[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [role, setRole] = useState(user?.role || "employee");
  const [phone, setPhone] = useState(user?.phone || "");
  const [upi, setUpi] = useState(user?.upi_id || "");
  const [deptId, setDeptId] = useState(user?.department_id || "");
  const [managerId, setManagerId] = useState(user?.manager_id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      if (creating) {
        await api.post("/users", {
          email, name, role, phone,
          upi_id: upi,
          department_id: deptId || null,
          manager_id: managerId || null,
        });
      } else if (user) {
        await api.put(`/users/${user.user_id}`, {
          name, role, phone,
          upi_id: upi,
          department_id: deptId || null,
          manager_id: managerId || null,
        });
      }
      await onSaved();
    } catch (e: any) {
      setError(e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!user) return;
    setBusy(true); setError(null);
    try {
      await api.del(`/users/${user.user_id}`);
      await onSaved();
    } catch (e: any) {
      setError(e?.message || "Failed");
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} testID="user-edit-modal">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, backgroundColor: "#00000099", justifyContent: "flex-end" }}
      >
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
            padding: spacing.xl,
            maxHeight: "90%",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: spacing.md }}>
            <Text style={{ flex: 1, color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "800" }}>
              {creating ? "New User" : "Edit User"}
            </Text>
            <Pressable testID="close-modal" onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.onSurface} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <Field label="Name" testID="edit-name">
              <TextInput
                testID="edit-name-input"
                value={name}
                onChangeText={setName}
                style={inputStyle(colors)}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Email" testID="edit-email">
              <TextInput
                testID="edit-email-input"
                value={email}
                onChangeText={setEmail}
                editable={creating}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[inputStyle(colors), !creating && { opacity: 0.5 }]}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Role" testID="edit-role">
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                {(["employee", "manager", "admin"] as const).map((r) => (
                  <Pressable
                    key={r}
                    testID={`role-option-${r}`}
                    onPress={() => setRole(r)}
                    style={{
                      flex: 1, padding: spacing.md, borderRadius: radius.md,
                      backgroundColor: role === r ? colors.brandPrimary : colors.surfaceSecondary,
                      alignItems: "center",
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: role === r ? colors.brandPrimary : colors.border,
                    }}
                  >
                    <Text style={{ color: role === r ? "#FFFFFF" : colors.onSurface, fontWeight: "700", textTransform: "capitalize" }}>
                      {r}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Field>
            <Field label="Phone" testID="edit-phone">
              <TextInput
                testID="edit-phone-input"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                style={inputStyle(colors)}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="UPI ID" testID="edit-upi">
              <TextInput
                testID="edit-upi-input"
                value={upi}
                onChangeText={setUpi}
                autoCapitalize="none"
                style={inputStyle(colors)}
                placeholderTextColor={colors.muted}
              />
            </Field>
            <Field label="Department" testID="edit-dept">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                <Chip active={!deptId} onPress={() => setDeptId("")}>None</Chip>
                {departments.map((d) => (
                  <Chip key={d.department_id} active={deptId === d.department_id} onPress={() => setDeptId(d.department_id)}>
                    {d.name}
                  </Chip>
                ))}
              </ScrollView>
            </Field>
            <Field label="Manager" testID="edit-manager">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                <Chip active={!managerId} onPress={() => setManagerId("")}>None</Chip>
                {managers.map((m) => (
                  <Chip key={m.user_id} active={managerId === m.user_id} onPress={() => setManagerId(m.user_id)}>
                    {m.name}
                  </Chip>
                ))}
              </ScrollView>
            </Field>

            {error && <Text testID="edit-error" style={{ color: colors.error }}>{error}</Text>}

            <Divider />
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              {!creating && user && (
                <PrimaryButton
                  testID="delete-user-btn"
                  label="Delete"
                  variant="danger"
                  icon="trash-outline"
                  loading={busy}
                  onPress={remove}
                  style={{ flex: 1 }}
                />
              )}
              <PrimaryButton
                testID="save-user-btn"
                label={creating ? "Create" : "Save"}
                loading={busy}
                onPress={save}
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, children, testID }: { label: string; children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID}>
      <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700", marginBottom: 4 }}>
        {label.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function Chip({ active, onPress, children }: { active?: boolean; onPress: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? colors.brandPrimary : colors.border,
        backgroundColor: active ? colors.brandPrimary : colors.surfaceSecondary,
        flexShrink: 0,
      }}
    >
      <Text style={{ color: active ? "#FFFFFF" : colors.onSurface, fontSize: fontSize.sm, fontWeight: "600" }}>
        {children as any}
      </Text>
    </Pressable>
  );
}

const inputStyle = (colors: any) => ({
  backgroundColor: colors.surfaceSecondary,
  borderRadius: radius.md,
  padding: spacing.md,
  color: colors.onSurface,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.border,
});
