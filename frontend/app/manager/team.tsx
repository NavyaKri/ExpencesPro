import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, User } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { Avatar, CenteredLoader, EmptyState, ScreenHeader } from "@/src/ui";

export default function ManagerTeam() {
  const { colors } = useTheme();
  const [items, setItems] = useState<User[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    const rows = await api.get<User[]>("/users");
    setItems(rows);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const filtered = (items || []).filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <ScreenHeader title="My Team" subtitle={`${items?.length || 0} team members`} />
      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <TextInput
          testID="team-search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search team"
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
            padding: spacing.md, color: colors.onSurface,
            borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
          }}
        />
      </View>

      {items === null ? (
        <CenteredLoader />
      ) : filtered.length === 0 ? (
        <EmptyState testID="empty-team" icon="people-outline" title="No team members" />
      ) : (
        <FlatList
          testID="team-list"
          data={filtered}
          keyExtractor={(u) => u.user_id}
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />}
          renderItem={({ item }) => (
            <View
              testID={`team-item-${item.user_id}`}
              style={{
                marginHorizontal: spacing.lg,
                marginBottom: spacing.sm,
                padding: spacing.md,
                backgroundColor: colors.surfaceSecondary,
                borderRadius: radius.lg,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
              }}
            >
              <Avatar name={item.name} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "700" }}>{item.name}</Text>
                <Text style={{ color: colors.muted, fontSize: fontSize.xs }}>{item.email}</Text>
                {item.department_name && (
                  <Text style={{ color: colors.muted, fontSize: fontSize.xs, marginTop: 2 }}>
                    {item.department_name}
                  </Text>
                )}
              </View>
              <Text style={{ color: colors.brandPrimary, fontSize: fontSize.xs, fontWeight: "700", textTransform: "uppercase" }}>
                {item.role}
              </Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
