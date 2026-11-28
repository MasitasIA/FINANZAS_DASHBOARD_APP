import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  Button,
  Card,
  ColorPicker,
  ConfirmModal,
  IconPicker,
  Typography,
} from "@/components/ui";
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from "@/hooks/useCategories";
import { accountColors, useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import type { Category } from "@/types";

const CATEGORY_COLORS: string[] = [
  ...accountColors,
  "#f97066",
  "#fdb022",
  "#47cd89",
  "#8098f9",
  "#c084fc",
  "#0891b2",
  "#68615e",
];

const CATEGORY_ICONS: (keyof typeof MaterialCommunityIcons.glyphMap)[] = [
  "tag-outline",
  "cart-outline",
  "food-fork-drink",
  "coffee-outline",
  "home-outline",
  "car-outline",
  "bus",
  "heart-pulse",
  "dumbbell",
  "paw",
  "gamepad-variant-outline",
  "movie-open-outline",
  "music",
  "airplane",
  "school-outline",
  "book-open-page-variant-outline",
  "tshirt-crew-outline",
  "gift-outline",
  "cellphone",
  "wifi",
  "lightning-bolt-outline",
  "tools",
  "briefcase-outline",
  "cash-plus",
  "laptop",
  "chart-line",
  "trending-up",
  "hand-coin-outline",
  "piggy-bank-outline",
  "storefront-outline",
];

export default function CategoriesScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);

  const [selectedType, setSelectedType] = useState<"expense" | "income">(
    "expense",
  );
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formType, setFormType] = useState<"expense" | "income">("expense");
  const [name, setName] = useState("");
  const [selectedColor, setSelectedColor] = useState<string>(
    CATEGORY_COLORS[0],
  );
  const [selectedIcon, setSelectedIcon] =
    useState<keyof typeof MaterialCommunityIcons.glyphMap>("tag-outline");
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(
    null,
  );

  const { data: categoriesData, isLoading } = useCategories();
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const deleteMutation = useDeleteCategory();

  const allCategories = useMemo(
    () => categoriesData?.data ?? [],
    [categoriesData?.data],
  );

  const filteredCategories = useMemo(
    () =>
      allCategories.filter(
        (c) => c.type === selectedType && c.id !== "cat-balance-adjustment",
      ),
    [allCategories, selectedType],
  );

  const customCategories = useMemo(
    () => filteredCategories.filter((c) => !c.isDefault && Boolean(c.userId)),
    [filteredCategories],
  );

  const defaultCategories = useMemo(
    () => filteredCategories.filter((c) => c.isDefault || !c.userId),
    [filteredCategories],
  );

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setFormType(selectedType);
    setName("");
    setSelectedColor(
      selectedType === "income" ? "#17b26a" : CATEGORY_COLORS[0],
    );
    setSelectedIcon(
      selectedType === "income" ? "cash-plus" : "tag-outline",
    );
    setModalVisible(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setEditingCategory(cat);
    setFormType(cat.type === "income" ? "income" : "expense");
    setName(cat.name);
    setSelectedColor(cat.color || CATEGORY_COLORS[0]);
    setSelectedIcon(
      (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
        "tag-outline",
    );
    setModalVisible(true);
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) return;

    if (editingCategory) {
      updateMutation.mutate(
        {
          id: editingCategory.id,
          payload: {
            name: cleanName,
            type: formType,
            color: selectedColor,
            icon: selectedIcon,
          },
        },
        {
          onSuccess: () => {
            setSelectedType(formType);
            setModalVisible(false);
          },
        },
      );
    } else {
      createMutation.mutate(
        {
          name: cleanName,
          type: formType,
          color: selectedColor,
          icon: selectedIcon,
        },
        {
          onSuccess: () => {
            setSelectedType(formType);
            setModalVisible(false);
          },
        },
      );
    }
  };

  const handleConfirmDelete = () => {
    if (!categoryToDelete) return;
    deleteMutation.mutate(categoryToDelete.id, {
      onSuccess: () => setCategoryToDelete(null),
    });
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pb-10"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ─────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between pt-6 pb-4">
          <View className="flex-row items-center gap-3 flex-1 mr-2">
            <Pressable
              onPress={toggleSidebar}
              className="w-10 h-10 rounded-2xl bg-surface-800 border border-surface-600/80 items-center justify-center shrink-0 active:opacity-80"
              accessibilityLabel="Abrir menú lateral"
            >
              <MaterialCommunityIcons
                name="menu"
                size={22}
                color={colors.text.primary}
              />
            </Pressable>
            <View className="flex-1">
              <Typography variant="h1" className="text-2xl">
                Categorías
              </Typography>
              <Typography variant="caption" muted className="text-xs">
                Crea y personaliza tus propios rubros
              </Typography>
            </View>
          </View>

          <Button title="+ Nueva" size="sm" onPress={handleOpenCreate} />
        </View>

        {/* Selector de Tipo: Gastos vs Ingresos */}
        <View className="flex-row bg-surface-800 p-1 rounded-2xl border border-surface-600 mb-5">
          <Pressable
            onPress={() => setSelectedType("expense")}
            className={`flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl ${
              selectedType === "expense" ? "bg-primary-600" : ""
            }`}
          >
            <MaterialCommunityIcons
              name="arrow-down-circle-outline"
              size={17}
              color={
                selectedType === "expense"
                  ? colors.white
                  : colors.text.secondary
              }
            />
            <Typography
              className={`text-xs font-bold ${
                selectedType === "expense"
                  ? "text-white"
                  : "text-text-secondary"
              }`}
            >
              Categorías de Gasto
            </Typography>
          </Pressable>

          <Pressable
            onPress={() => setSelectedType("income")}
            className={`flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl ${
              selectedType === "income" ? "bg-success-500" : ""
            }`}
          >
            <MaterialCommunityIcons
              name="arrow-up-circle-outline"
              size={17}
              color={
                selectedType === "income"
                  ? colors.white
                  : colors.text.secondary
              }
            />
            <Typography
              className={`text-xs font-bold ${
                selectedType === "income"
                  ? "text-white"
                  : "text-text-secondary"
              }`}
            >
              Categorías de Ingreso
            </Typography>
          </Pressable>
        </View>

        {isLoading ? (
          <View className="py-12 items-center">
            <ActivityIndicator size="large" color={colors.primary[500]} />
          </View>
        ) : (
          <View className="gap-5">
            {/* Sección 1: Categorías personalizadas del usuario */}
            <View className="gap-2.5">
              <View className="flex-row items-center justify-between px-1">
                <Typography
                  variant="caption"
                  className="font-bold uppercase tracking-wider text-primary-600"
                >
                  Creadas por ti ({customCategories.length})
                </Typography>
              </View>

              {customCategories.length === 0 ? (
                <Card className="p-5 items-center gap-2.5 border border-dashed border-surface-500">
                  <View className="w-11 h-11 rounded-2xl bg-primary-600/15 items-center justify-center">
                    <MaterialCommunityIcons
                      name="shape-plus-outline"
                      size={22}
                      color={colors.primary[600]}
                    />
                  </View>
                  <Typography className="text-sm font-bold text-text-primary text-center">
                    Aún no creaste categorías de{" "}
                    {selectedType === "expense" ? "gasto" : "ingreso"}
                  </Typography>
                  <Typography
                    variant="caption"
                    muted
                    className="text-center text-xs"
                  >
                    Crea tus propias categorías con el icono y color que quieras
                    para usarlas en tus movimientos, presupuestos y reportes.
                  </Typography>
                  <View className="pt-1">
                    <Button
                      title={`Crear categoría de ${selectedType === "expense" ? "gasto" : "ingreso"}`}
                      size="sm"
                      onPress={handleOpenCreate}
                    />
                  </View>
                </Card>
              ) : (
                <View className="gap-2">
                  {customCategories.map((cat) => (
                    <Card
                      key={cat.id}
                      className="p-3.5 flex-row items-center justify-between"
                    >
                      <View className="flex-row items-center gap-3 flex-1 mr-2">
                        <View
                          className="w-10 h-10 rounded-2xl items-center justify-center shrink-0"
                          style={{ backgroundColor: `${cat.color}22` }}
                        >
                          <MaterialCommunityIcons
                            name={
                              (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                              "tag-outline"
                            }
                            size={20}
                            color={cat.color}
                          />
                        </View>
                        <View className="flex-1">
                          <Typography
                            className="text-sm font-bold text-text-primary"
                            numberOfLines={1}
                          >
                            {cat.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            muted
                            className="text-[11px]"
                          >
                            Personalizada •{" "}
                            {cat.type === "income" ? "Ingreso" : "Gasto"}
                          </Typography>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1.5">
                        <Pressable
                          onPress={() => handleOpenEdit(cat)}
                          className="w-8 h-8 rounded-xl bg-surface-700 items-center justify-center active:opacity-80"
                          accessibilityLabel="Editar categoría"
                        >
                          <MaterialCommunityIcons
                            name="pencil-outline"
                            size={16}
                            color={colors.text.primary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => setCategoryToDelete(cat)}
                          className="w-8 h-8 rounded-xl bg-danger-500/15 items-center justify-center active:opacity-80"
                          accessibilityLabel="Eliminar categoría"
                        >
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={16}
                            color={colors.danger[500]}
                          />
                        </Pressable>
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </View>

            {/* Sección 2: Categorías predefinidas del sistema */}
            <View className="gap-2.5">
              <Typography
                variant="caption"
                className="font-semibold uppercase tracking-wider text-text-secondary px-1"
              >
                Predefinidas del sistema ({defaultCategories.length})
              </Typography>

              <View className="gap-2">
                {defaultCategories.map((cat) => (
                  <Card
                    key={cat.id}
                    className="p-3.5 flex-row items-center justify-between opacity-90"
                  >
                    <View className="flex-row items-center gap-3 flex-1 mr-2">
                      <View
                        className="w-10 h-10 rounded-2xl items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat.color}22` }}
                      >
                        <MaterialCommunityIcons
                          name={
                            (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                            "tag-outline"
                          }
                          size={20}
                          color={cat.color}
                        />
                      </View>
                      <View className="flex-1">
                        <Typography
                          className="text-sm font-semibold text-text-primary"
                          numberOfLines={1}
                        >
                          {cat.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          muted
                          className="text-[11px]"
                        >
                          Categoría base
                        </Typography>
                      </View>
                    </View>

                    <View className="px-2.5 py-1 rounded-full bg-surface-700">
                      <Typography variant="caption" className="text-[10px]">
                        Sistema
                      </Typography>
                    </View>
                  </Card>
                ))}
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Modal Crear / Editar Categoría */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View
          style={{
            flex: 1,
            paddingTop: Math.max(insets.top, 20),
            paddingBottom: Math.max(insets.bottom, 20),
          }}
          className="flex-1 bg-black/60 items-center justify-center px-4"
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setModalVisible(false)}
          />

          <View
            style={{ maxHeight: "90%", flexShrink: 1 }}
            className="w-full max-w-md bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-xl"
          >
            <View className="flex-row items-center justify-between pb-3 border-b border-surface-600/40 shrink-0">
              <Typography variant="h3">
                {editingCategory ? "Editar categoría" : "Nueva categoría"}
              </Typography>
              <Pressable
                onPress={() => setModalVisible(false)}
                className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={16}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>

            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
              style={{ flexGrow: 0 }}
              contentContainerClassName="pt-4 pb-3 gap-4"
            >
              {/* Tipo: Gasto o Ingreso */}
              <View className="gap-1.5">
                <Typography variant="label" className="text-xs">
                  Tipo de categoría
                </Typography>
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => setFormType("expense")}
                    className={`flex-1 py-2.5 rounded-2xl border items-center ${
                      formType === "expense"
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-900 border-surface-600"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-bold ${
                        formType === "expense"
                          ? "text-white"
                          : "text-text-primary"
                      }`}
                    >
                      Gasto
                    </Typography>
                  </Pressable>
                  <Pressable
                    onPress={() => setFormType("income")}
                    className={`flex-1 py-2.5 rounded-2xl border items-center ${
                      formType === "income"
                        ? "bg-success-500 border-success-500"
                        : "bg-surface-900 border-surface-600"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-bold ${
                        formType === "income"
                          ? "text-white"
                          : "text-text-primary"
                      }`}
                    >
                      Ingreso
                    </Typography>
                  </Pressable>
                </View>
              </View>

              {/* Nombre y Vista Previa */}
              <View className="gap-1.5">
                <Typography variant="label" className="text-xs">
                  Nombre de la categoría
                </Typography>
                <View className="flex-row items-center gap-2.5">
                  <View
                    className="w-11 h-11 rounded-2xl items-center justify-center shrink-0"
                    style={{ backgroundColor: `${selectedColor}25` }}
                  >
                    <MaterialCommunityIcons
                      name={selectedIcon}
                      size={22}
                      color={selectedColor}
                    />
                  </View>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder={
                      formType === "expense"
                        ? "Ej: Mascotas, Gimnasio, Supermercado..."
                        : "Ej: Ventas, Bonos, Dividendos..."
                    }
                    placeholderTextColor={colors.text.muted}
                    maxLength={48}
                    style={{ minWidth: 0 }}
                    className="flex-1 bg-surface-900 px-3.5 py-2.5 rounded-2xl border border-surface-600 text-text-primary text-sm font-semibold"
                  />
                </View>
              </View>

              {/* Selector de Color */}
              <View className="gap-1.5">
                <Typography variant="label" className="text-xs">
                  Color identificador
                </Typography>
                <ColorPicker
                  colors={CATEGORY_COLORS}
                  selectedColor={selectedColor}
                  onSelectColor={setSelectedColor}
                />
              </View>

              {/* Selector de Ícono */}
              <View className="gap-1.5">
                <Typography variant="label" className="text-xs">
                  Ícono
                </Typography>
                <IconPicker
                  icons={CATEGORY_ICONS}
                  selectedIcon={selectedIcon}
                  onSelectIcon={setSelectedIcon}
                  activeColor={selectedColor}
                />
              </View>

              <View className="pt-2">
                <Button
                  title={
                    editingCategory ? "Guardar cambios" : "Crear categoría"
                  }
                  onPress={handleSave}
                  loading={createMutation.isPending || updateMutation.isPending}
                  disabled={!name.trim()}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Confirmación para eliminar categoría */}
      <ConfirmModal
        visible={Boolean(categoryToDelete)}
        title="¿Eliminar categoría?"
        message={`¿Seguro que deseas eliminar la categoría "${categoryToDelete?.name}"? Los movimientos asociados pasarán a la categoría "Otros".`}
        confirmText="Eliminar"
        cancelText="Cancelar"
        confirmVariant="danger"
        icon="trash-can-outline"
        loading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setCategoryToDelete(null)}
      />
    </SafeAreaView>
  );
}
