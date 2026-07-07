import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Expense } from "@/src/api";
import { fontSize, radius, spacing, useTheme } from "@/src/theme";
import { PrimaryButton, ScreenHeader } from "@/src/ui";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AddExpense() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const editing = !!params.id;

  const [categories, setCategories] = useState<string[]>([]);
  const [date, setDate] = useState(todayStr());
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("");
  const [description, setDescription] = useState("");
  const [receiptB64, setReceiptB64] = useState<string | null>(null);
  const [receiptMime, setReceiptMime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCategory, setShowCategory] = useState(false);

  useEffect(() => {
    (async () => {
      const cats = await api.get<string[]>("/expenses/categories");
      setCategories(cats);
      if (!category && cats.length) setCategory(cats[0]);
    })();
  }, []);

  useEffect(() => {
    if (!editing || !params.id) return;
    (async () => {
      const e = await api.get<Expense>(`/expenses/${params.id}`);
      setDate(e.date);
      setAmount(String(e.amount));
      setCategory(e.category);
      setDescription(e.description || "");
      if (e.receipt_base64) setReceiptB64(e.receipt_base64);
      if (e.receipt_mime) setReceiptMime(e.receipt_mime);
    })();
  }, [editing, params.id]);

  const pickImage = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library permission is required to attach a receipt");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.7,
    });
    if (!res.canceled && res.assets[0]?.base64) {
      setReceiptB64(res.assets[0].base64);
      setReceiptMime(res.assets[0].mimeType || "image/jpeg");
    }
  }, []);

  const takePhoto = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Camera permission is required");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.7,
    });
    if (!res.canceled && res.assets[0]?.base64) {
      setReceiptB64(res.assets[0].base64);
      setReceiptMime(res.assets[0].mimeType || "image/jpeg");
    }
  }, []);

  const submit = useCallback(async () => {
    setError(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return setError("Enter a valid amount");
    if (!category) return setError("Pick a category");
    if (!date) return setError("Pick a date");
    setBusy(true);
    try {
      const body = {
        amount: amt,
        category,
        description,
        date,
        receipt_base64: receiptB64,
        receipt_mime: receiptMime,
      };
      if (editing && params.id) {
        await api.put(`/expenses/${params.id}`, body);
      } else {
        await api.post("/expenses", body);
      }
      router.replace("/employee/expenses");
    } catch (e: any) {
      setError(e?.message || "Failed to save");
    } finally {
      setBusy(false);
    }
  }, [amount, category, date, description, receiptB64, receiptMime, editing, params.id, router]);

  const previewUri = useMemo(() => {
    if (!receiptB64) return null;
    const mime = receiptMime || "image/jpeg";
    return `data:${mime};base64,${receiptB64}`;
  }, [receiptB64, receiptMime]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScreenHeader
          title={editing ? "Edit Expense" : "Add Expense"}
          onBack={editing ? () => router.back() : undefined}
        />
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>DATE</Text>
          <TextInput
            testID="date-input"
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={inputStyle(colors)}
          />

          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>CATEGORY</Text>
          <Pressable
            testID="category-select"
            onPress={() => setShowCategory((v) => !v)}
            style={[inputStyle(colors), { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}
          >
            <Text style={{ color: colors.onSurface, fontSize: fontSize.md }}>{category || "Select"}</Text>
            <Ionicons name="chevron-down" size={18} color={colors.muted} />
          </Pressable>
          {showCategory && (
            <View
              testID="category-options"
              style={{
                backgroundColor: colors.surfaceSecondary,
                borderRadius: radius.md,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                overflow: "hidden",
              }}
            >
              {categories.map((c) => (
                <Pressable
                  key={c}
                  testID={`category-option-${c}`}
                  onPress={() => { setCategory(c); setShowCategory(false); }}
                  style={({ pressed }) => ({
                    padding: spacing.md,
                    backgroundColor: pressed ? colors.surfaceTertiary : "transparent",
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  })}
                >
                  <Text style={{ color: colors.onSurface, fontSize: fontSize.md }}>{c}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>AMOUNT (₹)</Text>
          <TextInput
            testID="amount-input"
            value={amount}
            onChangeText={setAmount}
            placeholder="0"
            keyboardType="numeric"
            placeholderTextColor={colors.muted}
            style={[inputStyle(colors), { fontSize: fontSize.xxl, fontWeight: "800" }]}
          />

          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>DESCRIPTION</Text>
          <TextInput
            testID="description-input"
            value={description}
            onChangeText={setDescription}
            placeholder="Add a note..."
            placeholderTextColor={colors.muted}
            multiline
            style={[inputStyle(colors), { minHeight: 80, textAlignVertical: "top" }]}
          />

          <Text style={{ color: colors.muted, fontSize: fontSize.xs, fontWeight: "700" }}>UPLOAD RECEIPT</Text>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Pressable
              testID="pick-image-btn"
              onPress={pickImage}
              style={{
                flex: 1,
                padding: spacing.lg,
                backgroundColor: colors.brandTertiary,
                borderRadius: radius.md,
                alignItems: "center",
                borderWidth: 1,
                borderColor: colors.brandPrimary,
                borderStyle: "dashed",
              }}
            >
              <Ionicons name="image-outline" size={28} color={colors.brandPrimary} />
              <Text style={{ color: colors.brandPrimary, fontWeight: "700", marginTop: 4 }}>Gallery</Text>
            </Pressable>
            <Pressable
              testID="take-photo-btn"
              onPress={takePhoto}
              style={{
                flex: 1,
                padding: spacing.lg,
                backgroundColor: colors.brandTertiary,
                borderRadius: radius.md,
                alignItems: "center",
                borderWidth: 1,
                borderColor: colors.brandPrimary,
                borderStyle: "dashed",
              }}
            >
              <Ionicons name="camera-outline" size={28} color={colors.brandPrimary} />
              <Text style={{ color: colors.brandPrimary, fontWeight: "700", marginTop: 4 }}>Camera</Text>
            </Pressable>
          </View>

          {previewUri && (
            <View
              testID="receipt-preview"
              style={{
                marginTop: spacing.sm,
                borderRadius: radius.md,
                overflow: "hidden",
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
              }}
            >
              <Image source={{ uri: previewUri }} style={{ width: "100%", height: 200 }} resizeMode="cover" />
              <Pressable
                testID="remove-receipt"
                onPress={() => { setReceiptB64(null); setReceiptMime(null); }}
                style={{
                  position: "absolute", top: 8, right: 8,
                  backgroundColor: "#00000099", borderRadius: 20, padding: 6,
                }}
              >
                <Ionicons name="close" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          )}

          {error && <Text testID="form-error" style={{ color: colors.error, fontSize: fontSize.sm }}>{error}</Text>}

          <PrimaryButton
            testID="submit-expense-btn"
            label={editing ? "Save Changes" : "Save Expense"}
            loading={busy}
            onPress={submit}
            style={{ marginTop: spacing.lg }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
