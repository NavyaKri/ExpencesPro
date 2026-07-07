import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Expense } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { StatusPill, categoryIcon, formatINR } from "@/src/ui";

export function ExpenseListItem({
  expense,
  onPress,
  onCheck,
  checked,
  showEmployee,
  testID,
}: {
  expense: Expense;
  onPress?: () => void;
  onCheck?: (v: boolean) => void;
  checked?: boolean;
  showEmployee?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: colors.surfaceSecondary,
        borderRadius: radius.lg,
        padding: spacing.md,
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        opacity: pressed ? 0.85 : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
      })}
    >
      {onCheck && (
        <Pressable
          testID={`checkbox-${expense.expense_id}`}
          onPress={() => onCheck(!checked)}
          hitSlop={8}
          style={{
            width: 24, height: 24, borderRadius: 6,
            borderWidth: 2, borderColor: checked ? colors.brandPrimary : colors.borderStrong,
            backgroundColor: checked ? colors.brandPrimary : "transparent",
            alignItems: "center", justifyContent: "center",
          }}
        >
          {checked && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
        </Pressable>
      )}

      <View
        style={{
          width: 44, height: 44, borderRadius: radius.md,
          backgroundColor: colors.brandTertiary,
          alignItems: "center", justifyContent: "center",
        }}
      >
        <Ionicons name={categoryIcon(expense.category)} size={22} color={colors.onBrandTertiary} />
      </View>

      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "700" }}
        >
          {expense.category}
        </Text>
        <Text
          numberOfLines={1}
          style={{ color: colors.muted, fontSize: fontSize.xs, marginTop: 2 }}
        >
          {showEmployee && expense.employee_name ? `${expense.employee_name} · ` : ""}
          {expense.date}
        </Text>
      </View>

      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Text style={{ color: colors.onSurface, fontSize: fontSize.md, fontWeight: "800" }}>
          {formatINR(expense.amount)}
        </Text>
        <StatusPill status={expense.status} />
      </View>
    </Pressable>
  );
}
