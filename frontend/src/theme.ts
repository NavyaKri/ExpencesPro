/**
 * Central theme + design tokens sourced from design_guidelines.json.
 * All screens must import from here — no ad-hoc color values.
 */
import { useColorScheme } from "react-native";

export type ThemeName = "light" | "dark";

const light = {
  surface: "#F8F9FE",
  onSurface: "#171717",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#171717",
  surfaceTertiary: "#EEF2FF",
  onSurfaceTertiary: "#3730A3",
  surfaceInverse: "#1E1B4B",
  onSurfaceInverse: "#FFFFFF",
  brand: "#4F46E5",
  brandPrimary: "#4F46E5",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#818CF8",
  brandTertiary: "#E0E7FF",
  onBrandTertiary: "#3730A3",
  success: "#059669",
  successSoft: "#D1FAE5",
  onSuccess: "#FFFFFF",
  warning: "#D97706",
  warningSoft: "#FEF3C7",
  onWarning: "#FFFFFF",
  error: "#DC2626",
  errorSoft: "#FEE2E2",
  onError: "#FFFFFF",
  info: "#2563EB",
  infoSoft: "#DBEAFE",
  onInfo: "#FFFFFF",
  border: "#E5E7EB",
  borderStrong: "#9CA3AF",
  divider: "#F3F4F6",
  muted: "#6B7280",
};

const dark = {
  surface: "#09090B",
  onSurface: "#FAFAFA",
  surfaceSecondary: "#18181B",
  onSurfaceSecondary: "#F4F4F5",
  surfaceTertiary: "#27272A",
  onSurfaceTertiary: "#E4E4E7",
  surfaceInverse: "#FAFAFA",
  onSurfaceInverse: "#09090B",
  brand: "#6366F1",
  brandPrimary: "#6366F1",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#818CF8",
  brandTertiary: "#312E81",
  onBrandTertiary: "#E0E7FF",
  success: "#10B981",
  successSoft: "#064E3B",
  onSuccess: "#022C22",
  warning: "#F59E0B",
  warningSoft: "#78350F",
  onWarning: "#451A03",
  error: "#EF4444",
  errorSoft: "#7F1D1D",
  onError: "#450A0A",
  info: "#3B82F6",
  infoSoft: "#1E3A8A",
  onInfo: "#0F172A",
  border: "#27272A",
  borderStrong: "#52525B",
  divider: "#18181B",
  muted: "#9CA3AF",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 12, lg: 20, pill: 999 };
export const fontSize = { xs: 11, sm: 12, base: 14, md: 15, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

export type ColorPalette = typeof light;

export function useTheme(): { colors: ColorPalette; name: ThemeName } {
  const scheme = useColorScheme();
  const name: ThemeName = scheme === "dark" ? "dark" : "light";
  return { colors: name === "dark" ? dark : light, name };
}

export const STATUS_META: Record<string, { label: string; bg: string; fg: string }> = {
  pending: { label: "Pending", bg: "#FEF3C7", fg: "#B45309" },
  approved: { label: "Approved", bg: "#D1FAE5", fg: "#047857" },
  paid: { label: "Paid", bg: "#DBEAFE", fg: "#1D4ED8" },
  rejected: { label: "Rejected", bg: "#FEE2E2", fg: "#B91C1C" },
};

export function statusColors(status: string, dark = false) {
  const map: Record<string, { bg: string; fg: string }> = dark
    ? {
        pending: { bg: "#78350F", fg: "#FDE68A" },
        approved: { bg: "#064E3B", fg: "#6EE7B7" },
        paid: { bg: "#1E3A8A", fg: "#93C5FD" },
        rejected: { bg: "#7F1D1D", fg: "#FCA5A5" },
      }
    : {
        pending: { bg: "#FEF3C7", fg: "#B45309" },
        approved: { bg: "#D1FAE5", fg: "#047857" },
        paid: { bg: "#DBEAFE", fg: "#1D4ED8" },
        rejected: { bg: "#FEE2E2", fg: "#B91C1C" },
      };
  return map[status] || { bg: "#E5E7EB", fg: "#374151" };
}
