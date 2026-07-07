/**
 * Shared UI primitives — StatusPill, SectionCard, StatCard, EmptyState, etc.
 */
import { Ionicons } from "@expo/vector-icons";
import { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";

import { ColorPalette, fontSize, radius, spacing, statusColors, useTheme } from "@/src/theme";

export function formatINR(v: number | string | null | undefined): string {
  const n = typeof v === "string" ? Number(v) : v ?? 0;
  if (Number.isNaN(n)) return "₹0";
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

// ---------------------------------------------------------------------------
// StatusPill
// ---------------------------------------------------------------------------
export function StatusPill({ status, testID }: { status: string; testID?: string }) {
  const { name } = useTheme();
  const c = statusColors(status, name === "dark");
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <View testID={testID} style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={{ color: c.fg, fontSize: fontSize.xs, fontWeight: "700", letterSpacing: 0.3 }}>
        {label}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// SectionCard
// ---------------------------------------------------------------------------
export function SectionCard({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: colors.surfaceSecondary,
          borderRadius: radius.lg,
          padding: spacing.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// StatCard — compact metric block
// ---------------------------------------------------------------------------
export function StatCard({
  label,
  value,
  accent,
  icon,
  testID,
  onPress,
}: {
  label: string;
  value: string;
  accent?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  testID?: string;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const bg = colors.surfaceSecondary;
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          padding: spacing.lg,
          backgroundColor: bg,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {icon && (
          <View
            style={{
              width: 28, height: 28, borderRadius: radius.sm,
              backgroundColor: (accent || colors.brandPrimary) + "22",
              alignItems: "center", justifyContent: "center",
            }}
          >
            <Ionicons name={icon} size={16} color={accent || colors.brandPrimary} />
          </View>
        )}
        <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "600" }}>
          {label}
        </Text>
      </View>
      <Text
        style={{
          color: colors.onSurface,
          fontSize: fontSize.xl,
          fontWeight: "800",
          marginTop: spacing.sm,
        }}
      >
        {value}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// PrimaryButton
// ---------------------------------------------------------------------------
export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  variant = "primary",
  icon,
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "success" | "ghost";
  icon?: keyof typeof Ionicons.glyphMap;
  testID?: string;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const bg =
    variant === "primary"
      ? colors.brandPrimary
      : variant === "danger"
      ? colors.error
      : variant === "success"
      ? colors.success
      : variant === "secondary"
      ? colors.surfaceTertiary
      : "transparent";
  const fg =
    variant === "secondary"
      ? colors.onSurfaceTertiary
      : variant === "ghost"
      ? colors.brandPrimary
      : "#FFFFFF";
  const isDisabled = disabled || loading;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.md,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: spacing.sm,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
          borderWidth: variant === "ghost" ? StyleSheet.hairlineWidth : 0,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={fg} />}
          <Text style={{ color: fg, fontSize: fontSize.md, fontWeight: "700" }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------
export function EmptyState({
  icon = "file-tray-outline",
  title,
  subtitle,
  action,
  testID,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ alignItems: "center", padding: spacing.xxl }}>
      <View
        style={{
          width: 72, height: 72, borderRadius: radius.pill,
          backgroundColor: colors.surfaceTertiary,
          alignItems: "center", justifyContent: "center",
          marginBottom: spacing.lg,
        }}
      >
        <Ionicons name={icon} size={32} color={colors.brandPrimary} />
      </View>
      <Text style={{ color: colors.onSurface, fontSize: fontSize.lg, fontWeight: "700" }}>
        {title}
      </Text>
      {subtitle && (
        <Text
          style={{
            color: colors.muted, fontSize: fontSize.base, marginTop: spacing.xs,
            textAlign: "center",
          }}
        >
          {subtitle}
        </Text>
      )}
      {action && <View style={{ marginTop: spacing.lg }}>{action}</View>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------
export function CenteredLoader() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={colors.brandPrimary} size="large" />
    </View>
  );
}

// ---------------------------------------------------------------------------
// FilterChipsRow — sticky horizontal row.
// ---------------------------------------------------------------------------
export function FilterChipsRow<T extends string>({
  options,
  value,
  onChange,
  testID,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ height: 56, justifyContent: "center" }}>
      <View style={{ flexDirection: "row", paddingHorizontal: spacing.lg, gap: spacing.sm }}>
        {options.map((opt) => {
          const active = opt.key === value;
          return (
            <Pressable
              key={opt.key}
              testID={`filter-chip-${opt.key}`}
              onPress={() => onChange(opt.key)}
              style={{
                flexShrink: 0,
                height: 36,
                paddingHorizontal: spacing.lg,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: active ? colors.brandPrimary : colors.border,
                backgroundColor: active ? colors.brandPrimary : colors.surfaceSecondary,
                alignItems: "center", justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: active ? "#FFFFFF" : colors.onSurface,
                  fontSize: fontSize.sm,
                  fontWeight: "600",
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Category icon
// ---------------------------------------------------------------------------
export function categoryIcon(category: string): keyof typeof Ionicons.glyphMap {
  const c = (category || "").toLowerCase();
  if (c.includes("meal")) return "restaurant-outline";
  if (c.includes("travel") || c.includes("flight")) return "airplane-outline";
  if (c.includes("hotel")) return "bed-outline";
  if (c.includes("transport") || c.includes("cab") || c.includes("uber")) return "car-outline";
  if (c.includes("supply")) return "briefcase-outline";
  if (c.includes("client")) return "people-outline";
  return "receipt-outline";
}

// ---------------------------------------------------------------------------
// Header — screen header with optional back button
// ---------------------------------------------------------------------------
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
  testID,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.md,
        paddingTop: spacing.sm,
      }}
    >
      {onBack && (
        <Pressable
          testID="back-button"
          onPress={onBack}
          style={{
            width: 40, height: 40, borderRadius: radius.md,
            backgroundColor: colors.surfaceSecondary,
            alignItems: "center", justifyContent: "center",
            borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
          }}
        >
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.onSurface, fontSize: fontSize.xl, fontWeight: "800" }}>
          {title}
        </Text>
        {subtitle && (
          <Text style={{ color: colors.muted, fontSize: fontSize.sm, marginTop: 2 }}>
            {subtitle}
          </Text>
        )}
      </View>
      {right}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Row — key/value line
// ---------------------------------------------------------------------------
export function KVRow({
  label,
  value,
  labelStyle,
  valueStyle,
}: {
  label: string;
  value: string;
  labelStyle?: TextStyle;
  valueStyle?: TextStyle;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.xs }}>
      <Text style={[{ color: colors.muted, fontSize: fontSize.sm }, labelStyle]}>{label}</Text>
      <Text
        style={[
          { color: colors.onSurface, fontSize: fontSize.sm, fontWeight: "600", flexShrink: 1, textAlign: "right", marginLeft: spacing.md },
          valueStyle,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Divider
// ---------------------------------------------------------------------------
export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.md }} />;
}

// ---------------------------------------------------------------------------
// Simple bar chart
// ---------------------------------------------------------------------------
export function BarChart({
  data,
  color,
  testID,
}: {
  data: { label: string; value: number }[];
  color?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const c = color || colors.brandPrimary;
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "flex-end", height: 140, gap: spacing.md }}>
      {data.map((d) => {
        const h = Math.round((d.value / max) * 120) || 4;
        return (
          <View key={d.label} style={{ flex: 1, alignItems: "center" }}>
            <View
              style={{
                width: "70%",
                height: h,
                backgroundColor: c,
                borderTopLeftRadius: radius.sm,
                borderTopRightRadius: radius.sm,
                opacity: 0.85,
              }}
            />
            <Text style={{ color: colors.muted, fontSize: fontSize.xs, marginTop: spacing.xs }}>
              {d.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Avatar
// ---------------------------------------------------------------------------
export function Avatar({ name, size = 40, uri }: { name: string; size?: number; uri?: string | null }) {
  const { colors } = useTheme();
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.brandTertiary,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: colors.onBrandTertiary, fontWeight: "700", fontSize: size * 0.35 }}>
        {initials || "?"}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// styles
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
});

// Re-export for convenience
export function useColors(): ColorPalette {
  return useTheme().colors;
}
