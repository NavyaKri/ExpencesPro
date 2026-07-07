/**
 * Entry — redirects based on auth state and role.
 */
import { Redirect } from "expo-router";
import { View } from "react-native";

import { useAuth } from "@/src/auth-context";
import { CenteredLoader, useColors } from "@/src/ui";

export default function Index() {
  const { user, loading } = useAuth();
  const colors = useColors();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <CenteredLoader />
      </View>
    );
  }
  if (!user) return <Redirect href="/login" />;
  if (user.role === "admin") return <Redirect href="/admin/dashboard" />;
  if (user.role === "manager") return <Redirect href="/manager/dashboard" />;
  return <Redirect href="/employee/dashboard" />;
}
