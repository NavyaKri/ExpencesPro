/**
 * Shared Profile screen — used by all roles via re-export.
 */
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth-context";
import { api } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { Avatar, Divider, KVRow, PrimaryButton, ScreenHeader, SectionCard } from "@/src/ui";

export default function Profile() {
  const { colors } = useTheme();
  const { user, refreshUser, logout } = useAuth();
  const router = useRouter();
  const [phone, setPhone] = useState(user?.phone || "");
  const [upi, setUpi] = useState(user?.upi_id || "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!user) return null;

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      await api.put(`/users/${user.user_id}`, { phone, upi_id: upi });
      await refreshUser();
      setMsg("Profile updated");
    } catch (e: any) {
      setMsg(e?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const doLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SectionCard testID="profile-header">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user.name} size={64} uri={user.picture} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "800" }}>{user.name}</Text>
              <Text style={{ color: colors.muted, fontSize: fontSize.sm }}>{user.email}</Text>
              <View
                style={{
                  alignSelf: "flex-start",
                  marginTop: spacing.xs,
                  paddingHorizontal: spacing.sm, paddingVertical: 2,
                  borderRadius: radius.pill,
                  backgroundColor: colors.brandTertiary,
                }}
              >
                <Text style={{ color: colors.onBrandTertiary, fontSize: fontSize.xs, fontWeight: "700", textTransform: "uppercase" }}>
                  {user.role}
                </Text>
              </View>
            </View>
          </View>
          <Divider />
          <KVRow label="Department" value={user.department_name || "—"} />
          <KVRow label="Manager" value={user.manager_name || "—"} />
        </SectionCard>

        <SectionCard>
          <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800", marginBottom: spacing.md }}>
            Payment Details
          </Text>
          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>PHONE</Text>
          <TextInput
            testID="profile-phone-input"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+91..."
            placeholderTextColor={colors.muted}
            style={{
              backgroundColor: colors.surface, borderRadius: radius.md,
              padding: spacing.md, marginTop: spacing.xs, marginBottom: spacing.md,
              color: colors.onSurface,
              borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
            }}
          />
          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>UPI ID</Text>
          <TextInput
            testID="profile-upi-input"
            value={upi}
            onChangeText={setUpi}
            autoCapitalize="none"
            placeholder="you@upi"
            placeholderTextColor={colors.muted}
            style={{
              backgroundColor: colors.surface, borderRadius: radius.md,
              padding: spacing.md, marginTop: spacing.xs, marginBottom: spacing.md,
              color: colors.onSurface,
              borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
            }}
          />
          <PrimaryButton testID="save-profile-btn" label="Save" onPress={save} loading={saving} />
          {msg && <Text testID="profile-msg" style={{ color: colors.success, textAlign: "center", marginTop: spacing.sm }}>{msg}</Text>}
        </SectionCard>

        <PrimaryButton
          testID="logout-btn"
          label="Sign Out"
          variant="ghost"
          icon="log-out-outline"
          onPress={doLogout}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
