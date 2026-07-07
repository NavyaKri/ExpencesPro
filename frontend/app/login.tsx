import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth-context";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { PrimaryButton } from "@/src/ui";

const DEMO_ACCOUNTS: { email: string; label: string; role: string }[] = [
  { email: "admin@demo.com", label: "Anita Admin", role: "Admin" },
  { email: "manager@demo.com", label: "Rahul Manager", role: "Manager" },
  { email: "priya@demo.com", label: "Priya Sharma", role: "Employee" },
  { email: "arjun@demo.com", label: "Arjun Verma", role: "Employee" },
];

export default function Login() {
  const { colors } = useTheme();
  const { loginWithGoogle, loginDev } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");

  const handleGoogle = async () => {
    setBusy(true); setError(null);
    try {
      await loginWithGoogle();
      router.replace("/");
    } catch (e: any) {
      setError(e?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDev = async (accountEmail: string) => {
    setBusy(true); setError(null);
    try {
      await loginDev(accountEmail);
      router.replace("/");
    } catch (e: any) {
      setError(e?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, padding: spacing.xl }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: "center", marginTop: spacing.xxl, marginBottom: spacing.xl }}>
            <View
              style={{
                width: 72, height: 72, borderRadius: radius.lg,
                backgroundColor: colors.brandPrimary,
                alignItems: "center", justifyContent: "center",
                marginBottom: spacing.lg,
              }}
            >
              <Ionicons name="wallet" size={38} color="#FFFFFF" />
            </View>
            <Text style={{ color: colors.onSurface, fontSize: fontSize.xxxl, fontWeight: "800" }}>
              ExpensePro
            </Text>
            <Text style={{ color: colors.muted, fontSize: fontSize.md, marginTop: spacing.xs, textAlign: "center" }}>
              Smart · Simple · Secure reimbursements
            </Text>
          </View>

          <View style={{ gap: spacing.md }}>
            <PrimaryButton
              testID="google-login-btn"
              label="Continue with Google"
              icon="logo-google"
              loading={busy}
              onPress={handleGoogle}
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, marginVertical: spacing.md }}>
              <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
              <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>Or try a demo account</Text>
              <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
            </View>

            {DEMO_ACCOUNTS.map((a) => (
              <Pressable
                key={a.email}
                testID={`demo-login-${a.role.toLowerCase()}-${a.email.split("@")[0]}`}
                onPress={() => handleDev(a.email)}
                disabled={busy}
                style={({ pressed }) => ({
                  backgroundColor: colors.surfaceSecondary,
                  borderRadius: radius.md,
                  padding: spacing.lg,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  opacity: pressed ? 0.8 : 1,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.md,
                })}
              >
                <View
                  style={{
                    width: 40, height: 40, borderRadius: radius.pill,
                    backgroundColor: colors.brandTertiary,
                    alignItems: "center", justifyContent: "center",
                  }}
                >
                  <Ionicons name="person" size={20} color={colors.onBrandTertiary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "700" }}>
                    {a.label}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>
                    {a.email}
                  </Text>
                </View>
                <View
                  style={{
                    paddingHorizontal: spacing.sm, paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: colors.brandPrimary,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontSize: fontSize.xs, fontWeight: "700" }}>
                    {a.role}
                  </Text>
                </View>
              </Pressable>
            ))}

            <Text style={{ color: colors.muted, fontSize: fontSize.xs, textAlign: "center", marginTop: spacing.lg }}>
              Custom demo email
            </Text>
            <TextInput
              testID="custom-demo-email-input"
              placeholder="you@company.com"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              style={{
                backgroundColor: colors.surfaceSecondary,
                borderRadius: radius.md,
                padding: spacing.md,
                color: colors.onSurface,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
              }}
            />
            <PrimaryButton
              testID="custom-demo-login-btn"
              label="Continue"
              variant="secondary"
              loading={busy}
              onPress={() => email && handleDev(email.trim().toLowerCase())}
            />

            {error && (
              <Text
                testID="login-error"
                style={{
                  color: colors.error, fontSize: fontSize.sm, textAlign: "center", marginTop: spacing.sm,
                }}
              >
                {error}
              </Text>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
