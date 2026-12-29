import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AppState,
  type AppStateStatus,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  PressableScale,
  SectionHeader,
  SegmentedControl,
  SheetModal,
  Typography,
} from "@/components/ui";
import { UnpoNotificationListener } from "../../modules/unpo-notification-listener";
import {
  getAllCandidatePackages,
  getAllFinancialApps,
} from "@/automation/registry";
import { createLearnedRuleFromCorrection } from "@/automation/classifier";
import { processRawNotification } from "@/automation/processor";
import type {
  AutomationMode,
  DetectedNotificationRecord,
  FinancialAppDefinition,
  FinancialAppId,
} from "@/automation/types";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import { useTransactions } from "@/hooks/useTransactions";
import { transactionsService } from "@/services/transactions.service";
import { useAutomationStore } from "@/store/automation.store";
import { useThemeStore } from "@/store/theme.store";
import { showToast } from "@/store/toast.store";
import { hapticLight, hapticSelection } from "@/lib/haptics";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatCurrency } from "@/utils/formatters";
import { auth } from "@/lib/firebase";

type AutomationTab = "pending" | "apps" | "rules" | "history";

const MODE_LABELS: Record<AutomationMode, string> = {
  auto: "Automático",
  confirm: "Confirmación",
  manual: "Manual",
};

const STATUS_BADGES: Record<
  DetectedNotificationRecord["status"],
  { label: string; variant: "success" | "warning" | "info" | "danger" | "neutral" }
> = {
  auto_registered: { label: "Automático", variant: "success" },
  confirmed: { label: "Confirmado", variant: "success" },
  pending_confirmation: { label: "Confirmar", variant: "warning" },
  proposal: { label: "Propuesta", variant: "info" },
  duplicate_skipped: { label: "Duplicado", variant: "neutral" },
  rejected_payment: { label: "Rechazado", variant: "danger" },
  ignored: { label: "Descartado", variant: "neutral" },
  error: { label: "Error", variant: "danger" },
};

export default function AutomationScreen() {
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const privacyMode = useThemeStore((s) => s.privacyMode);

  const enabled = useAutomationStore((s) => s.enabled);
  const setEnabled = useAutomationStore((s) => s.setEnabled);
  const appConfigs = useAutomationStore((s) => s.appConfigs);
  const setAppConfig = useAutomationStore((s) => s.setAppConfig);
  const customApps = useAutomationStore((s) => s.customApps);
  const addCustomApp = useAutomationStore((s) => s.addCustomApp);
  const removeCustomApp = useAutomationStore((s) => s.removeCustomApp);
  const merchantRules = useAutomationStore((s) => s.merchantRules);
  const upsertMerchantRule = useAutomationStore((s) => s.upsertMerchantRule);
  const deleteMerchantRule = useAutomationStore((s) => s.deleteMerchantRule);
  const records = useAutomationStore((s) => s.records);
  const addRecord = useAutomationStore((s) => s.addRecord);
  const updateRecord = useAutomationStore((s) => s.updateRecord);
  const clearHistory = useAutomationStore((s) => s.clearHistory);

  const { data: accountsData } = useAccounts();
  const { data: categoriesData } = useCategories();
  const { data: transactionsData } = useTransactions({ pageSize: 100 });

  const accounts = useMemo(() => accountsData?.data ?? [], [accountsData?.data]);
  const categories = useMemo(
    () =>
      (categoriesData?.data ?? []).filter(
        (c) => c.id !== "cat-balance-adjustment",
      ),
    [categoriesData?.data],
  );
  const transactions = useMemo(
    () => transactionsData?.data ?? [],
    [transactionsData?.data],
  );

  const [activeTab, setActiveTab] = useState<AutomationTab>("pending");
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [serviceConnected, setServiceConnected] = useState(false);
  const [installedPackages, setInstalledPackages] = useState<string[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Modales
  const [editingApp, setEditingApp] = useState<FinancialAppDefinition | null>(
    null,
  );
  const [reviewRecord, setReviewRecord] =
    useState<DetectedNotificationRecord | null>(null);
  const [reviewAccountId, setReviewAccountId] = useState<string>("");
  const [reviewCategoryId, setReviewCategoryId] = useState<string>("");
  const [reviewLearnRule, setReviewLearnRule] = useState(true);

  const [showAddCustomApp, setShowAddCustomApp] = useState(false);
  const [customAppName, setCustomAppName] = useState("");
  const [customAppPkg, setCustomAppPkg] = useState("");

  const [showAddRule, setShowAddRule] = useState(false);
  const [newRulePattern, setNewRulePattern] = useState("");
  const [newRuleCategoryId, setNewRuleCategoryId] = useState("");

  const [showSimulator, setShowSimulator] = useState(false);
  const [simAppId, setSimAppId] = useState<FinancialAppId>("mercadopago");
  const [simText, setSimText] = useState(
    "Realizaste un pago de $12.500 a Netflix",
  );

  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const allApps = useMemo(
    () => getAllFinancialApps(customApps),
    [customApps],
  );

  const refreshNativeStatus = useCallback(async () => {
    if (Platform.OS !== "android" || !UnpoNotificationListener.isNativeAvailable()) {
      return;
    }
    setPermissionGranted(UnpoNotificationListener.isPermissionGranted());
    setServiceConnected(UnpoNotificationListener.isServiceConnected());
    const candidates = getAllCandidatePackages(customApps);
    const found = await UnpoNotificationListener.getInstalledPackages(candidates);
    setInstalledPackages(found);
  }, [customApps]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void refreshNativeStatus();
    });
    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") {
        void refreshNativeStatus();
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [refreshNativeStatus]);

  const pendingRecords = useMemo(
    () =>
      records.filter(
        (r) => r.status === "pending_confirmation" || r.status === "proposal",
      ),
    [records],
  );

  const stats = useMemo(() => {
    const autoCount = records.filter(
      (r) => r.status === "auto_registered" || r.status === "confirmed",
    ).length;
    const dupCount = records.filter(
      (r) => r.status === "duplicate_skipped",
    ).length;
    const authorizedCount = allApps.filter(
      (a) => appConfigs[a.id]?.authorized,
    ).length;
    return {
      autoCount,
      pendingCount: pendingRecords.length,
      dupCount,
      authorizedCount,
    };
  }, [records, pendingRecords.length, allApps, appConfigs]);

  const fmt = (amount: number, curr: "ARS" | "USD" | "EUR") =>
    privacyMode ? `${curr} ••••••` : formatCurrency(amount, curr);

  const openReviewModal = (rec: DetectedNotificationRecord) => {
    hapticSelection();
    setReviewRecord(rec);
    const fallbackAcc =
      rec.accountId ||
      accounts.find((a) => a.currency === rec.currency)?.id ||
      accounts[0]?.id ||
      "";
    const compatCats = categories.filter(
      (c) => c.type === (rec.transactionType ?? "expense"),
    );
    setReviewAccountId(fallbackAcc);
    setReviewCategoryId(rec.categoryId || compatCats[0]?.id || "");
    setReviewLearnRule(true);
  };

  const handleConfirmRecord = async (
    rec: DetectedNotificationRecord,
    overrideAccountId?: string,
    overrideCategoryId?: string,
    learnRule = false,
  ) => {
    const finalAccId =
      overrideAccountId ||
      rec.accountId ||
      accounts.find((a) => a.currency === rec.currency)?.id;
    const compatCats = categories.filter(
      (c) => c.type === (rec.transactionType ?? "expense"),
    );
    const finalCatId = overrideCategoryId || rec.categoryId || compatCats[0]?.id;

    if (!finalAccId || !finalCatId || !rec.transactionType) {
      openReviewModal(rec);
      return;
    }

    setConfirmingId(rec.id);
    try {
      const response = await transactionsService.create({
        accountId: finalAccId,
        categoryId: finalCatId,
        type: rec.transactionType,
        amount: rec.amount,
        amountCents: rec.amountCents,
        currency: rec.currency,
        description: rec.merchant,
        note: `Confirmado desde notificación de ${rec.appName}`,
        date: rec.date,
        idempotencyKey: `confirm-${rec.appId}-${rec.contentHash.slice(0, 14)}`,
        tags: ["auto", rec.appId.replace("custom:", "")],
      });

      const catObj = categories.find((c) => c.id === finalCatId);
      updateRecord(rec.id, {
        status: "confirmed",
        accountId: finalAccId,
        categoryId: finalCatId,
        categoryLabel: catObj?.name ?? rec.categoryLabel,
        registeredTransactionId: response.data?.id ?? null,
        processedAt: new Date().toISOString(),
      });

      if (learnRule && catObj) {
        const learned = createLearnedRuleFromCorrection(
          rec.merchant,
          catObj.id,
          catObj.name,
          rec.operationType,
        );
        if (learned) {
          upsertMerchantRule(learned);
        }
      }

      await queryClient.invalidateQueries();
      setReviewRecord(null);
      showToast({
        type: "success",
        title: "Movimiento registrado",
        message: `${rec.merchant} · ${formatCurrency(rec.amount, rec.currency)}`,
      });
    } catch {
      showToast({
        type: "error",
        title: "No se pudo registrar el movimiento",
      });
    } finally {
      setConfirmingId(null);
    }
  };

  const handleSimulateNotification = async () => {
    const app = allApps.find((a) => a.id === simAppId) ?? allApps[0];
    if (!app || !simText.trim()) return;

    // Asegurar que la app esté autorizada para la prueba
    if (!appConfigs[app.id]?.authorized) {
      setAppConfig(app.id, { authorized: true });
    }
    if (!enabled) {
      setEnabled(true);
    }

    const userId = auth.currentUser?.uid ?? "local-user";
    const now = Date.now();
    const raw = {
      id: `sim_${now}`,
      notificationKey: `sim:${app.packageNames[0]}:${now}`,
      packageName: app.packageNames[0],
      title: app.name,
      text: simText.trim(),
      postTime: now,
    };

    const currentConfigs = {
      ...useAutomationStore.getState().appConfigs,
      [app.id]: {
        ...(useAutomationStore.getState().appConfigs[app.id] ?? {
          appId: app.id,
          mode: "confirm" as const,
        }),
        authorized: true,
      },
    };

    const outcome = await processRawNotification(raw, {
      userId,
      appConfigs: currentConfigs,
      customApps,
      merchantRules,
      existingRecords: records,
      existingTransactions: transactions,
      accounts,
      categories,
    });

    if (!outcome.record) {
      showToast({
        type: "warning",
        title: "Notificación ignorada",
        message:
          "No contiene un movimiento financiero válido o fue bloqueada por privacidad.",
      });
      return;
    }

    addRecord(outcome.record);
    if (outcome.didCreateTransaction) {
      await queryClient.invalidateQueries();
      showToast({
        type: "success",
        title: "Registrado automáticamente",
        message: `${outcome.record.merchant} · ${formatCurrency(outcome.record.amount, outcome.record.currency)}`,
      });
    } else if (outcome.record.status === "duplicate_skipped") {
      showToast({
        type: "info",
        title: "Duplicado evitado",
        message: outcome.record.reason,
      });
    } else if (outcome.record.status === "rejected_payment") {
      showToast({
        type: "warning",
        title: "Pago rechazado detectado",
        message: "Se registró solo en historial sin descontar saldo.",
      });
    } else {
      setActiveTab("pending");
      showToast({
        type: "info",
        title: "Movimiento detectado",
        message: "Enviado a Pendientes para tu confirmación.",
      });
    }
    setShowSimulator(false);
  };

  // ── Limitación de plataforma: iOS ──────────────────────────────
  if (Platform.OS === "ios") {
    return (
      <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
        <View className="flex-row items-center gap-3 px-5 pt-4 pb-3">
          <PressableScale
            onPress={toggleSidebar}
            haptic="light"
            scaleTo={0.94}
            className="w-10 h-10 rounded-[13px] bg-surface-800 border border-surface-600/80 items-center justify-center"
            style={{ borderCurve: "continuous" }}
          >
            <MaterialCommunityIcons
              name="menu"
              size={20}
              color={colors.text.primary}
            />
          </PressableScale>
          <View className="flex-1">
            <Typography variant="h1">Automatización</Typography>
            <Typography variant="caption" muted>
              Lector inteligente de notificaciones
            </Typography>
          </View>
        </View>

        <ScrollView contentContainerClassName="px-5 py-6 gap-4">
          <Card padding="lg" className="items-center gap-3">
            <View className="w-14 h-14 rounded-[18px] bg-info-500/12 items-center justify-center">
              <MaterialCommunityIcons
                name="apple"
                size={28}
                color={colors.info[500]}
              />
            </View>
            <Typography variant="h2" className="text-center">
              No disponible en iOS
            </Typography>
            <Typography variant="body" muted className="text-center">
              Por políticas de privacidad de Apple, iOS no permite a las
              aplicaciones leer notificaciones de bancos o billeteras de
              terceros.
            </Typography>
            <View className="w-full gap-2 pt-2">
              <Button
                title="Registrar movimiento manual"
                onPress={() => router.push("/transaction/new")}
              />
              <Button
                title="Configurar gastos automáticos"
                variant="secondary"
                onPress={() => router.push("/recurring")}
              />
            </View>
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const isNativeAndroid = UnpoNotificationListener.isNativeAvailable();

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      {/* ── Header ─────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-3 gap-2">
        <View className="flex-row items-center gap-3 flex-1">
          <PressableScale
            onPress={toggleSidebar}
            haptic="light"
            scaleTo={0.94}
            className="w-10 h-10 rounded-[13px] bg-surface-800 border border-surface-600/80 items-center justify-center"
            style={{ borderCurve: "continuous" }}
            accessibilityLabel="Abrir menú lateral"
          >
            <MaterialCommunityIcons
              name="menu"
              size={20}
              color={colors.text.primary}
            />
          </PressableScale>
          <View className="flex-1">
            <Typography variant="h1">Automatización</Typography>
            <Typography variant="caption" muted>
              Lector inteligente de notificaciones
            </Typography>
          </View>
        </View>

        <Button
          title="Probar"
          size="sm"
          variant="soft"
          onPress={() => setShowSimulator(true)}
        />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pb-12 pt-1 gap-4"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Estado del Permiso y Servicio Android ──────────── */}
        <Card variant="hero" padding="md" className="gap-3.5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2.5 flex-1">
              <View
                className="w-10 h-10 rounded-[13px] bg-primary-600/12 items-center justify-center"
                style={{ borderCurve: "continuous" }}
              >
                <MaterialCommunityIcons
                  name="bell-badge-outline"
                  size={21}
                  color={colors.primary[600]}
                />
              </View>
              <View className="flex-1">
                <Typography variant="h3">Lectura de notificaciones</Typography>
                <Typography variant="caption" muted>
                  {isNativeAndroid
                    ? permissionGranted
                      ? serviceConnected
                        ? "Lectura activa en segundo plano"
                        : "Permiso otorgado (conectando)"
                      : "Permiso del sistema pendiente"
                    : "Disponible en la app instalada en Android"}
                </Typography>
              </View>
            </View>

            <Switch
              value={enabled}
              onValueChange={(val) => {
                hapticLight();
                setEnabled(val);
              }}
              trackColor={{
                false: colors.surface[600],
                true: colors.primary[600],
              }}
              thumbColor={colors.white}
            />
          </View>

          <View className="flex-row flex-wrap items-center gap-2">
            <Badge
              variant={
                isNativeAndroid && permissionGranted ? "success" : "warning"
              }
              dot
              label={
                isNativeAndroid && permissionGranted
                  ? "Acceso habilitado"
                  : "Acceso deshabilitado"
              }
            />
            <Badge
              variant="neutral"
              icon="shield-lock-outline"
              label="100% local y cifrado"
            />
            <Badge
              variant="primary"
              label={`${stats.authorizedCount} apps autorizadas`}
            />
          </View>

          {Platform.OS === "android" && (!permissionGranted || !isNativeAndroid) && (
            <Button
              title="Habilitar acceso en Ajustes de Android"
              size="sm"
              onPress={() => {
                const opened = UnpoNotificationListener.openPermissionSettings();
                if (!opened) {
                  showToast({
                    type: "info",
                    title: "Disponible en Android",
                    message:
                      "Abre UNPO desde la app instalada en tu teléfono Android para activar el acceso a notificaciones.",
                  });
                }
              }}
            />
          )}

          {/* Aviso claro de privacidad */}
          <View className="bg-surface-700/55 px-3 py-2.5 rounded-[12px] gap-1">
            <Typography variant="caption" muted>
              UNPO solo lee notificaciones de las apps financieras que autorices.
              Descarta códigos de verificación y mensajes privados en tu
              dispositivo, cifra el historial localmente y nunca comparte tus
              mensajes con terceros.
            </Typography>
          </View>
        </Card>

        {/* ── Estadísticas rápidas ────────────────────────────── */}
        <View className="flex-row gap-2.5">
          <Card padding="sm" className="flex-1 gap-0.5">
            <Typography variant="caption" muted className="text-[11px]">
              Registrados
            </Typography>
            <Typography variant="hero" className="text-[22px] text-success-600">
              {stats.autoCount}
            </Typography>
          </Card>
          <Card padding="sm" className="flex-1 gap-0.5">
            <Typography variant="caption" muted className="text-[11px]">
              Pendientes
            </Typography>
            <Typography variant="hero" className="text-[22px] text-warning-600">
              {stats.pendingCount}
            </Typography>
          </Card>
          <Card padding="sm" className="flex-1 gap-0.5">
            <Typography variant="caption" muted className="text-[11px]">
              Duplicados evitados
            </Typography>
            <Typography variant="hero" className="text-[22px] text-primary-600">
              {stats.dupCount}
            </Typography>
          </Card>
        </View>

        {/* ── Selector de pestañas ────────────────────────────── */}
        <SegmentedControl
          size="sm"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: "pending",
              label: `Pendientes (${stats.pendingCount})`,
            },
            { value: "apps", label: "Apps" },
            { value: "rules", label: "Reglas" },
            { value: "history", label: "Historial" },
          ]}
        />

        {/* ── TAB 1: Pendientes y Propuestas ──────────────────── */}
        {activeTab === "pending" && (
          <View className="gap-3">
            {pendingRecords.length === 0 ? (
              <EmptyState
                icon="check-decagram-outline"
                title="Todo al día"
                description="No hay movimientos pendientes de confirmación. Cuando recibas un pago o transferencia aparecerá aquí."
                actionLabel="Simular notificación"
                onAction={() => setShowSimulator(true)}
              />
            ) : (
              pendingRecords.map((rec) => {
                const isIncome = rec.transactionType === "income";
                const badge = STATUS_BADGES[rec.status];
                return (
                  <Card key={rec.id} padding="md" className="gap-3">
                    <View className="flex-row items-start justify-between gap-2">
                      <View className="flex-1 gap-1">
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <Badge size="xs" variant="primary" label={rec.appName} />
                          <Badge
                            size="xs"
                            variant={badge.variant}
                            label={badge.label}
                          />
                          {rec.categoryLabel && (
                            <Badge
                              size="xs"
                              variant="neutral"
                              label={rec.categoryLabel}
                            />
                          )}
                        </View>
                        <Typography variant="h3" className="mt-1">
                          {rec.merchant}
                        </Typography>
                        <Typography variant="caption" muted>
                          {rec.date} · Confianza {Math.round(rec.confidence * 100)}%
                        </Typography>
                      </View>
                      <Typography
                        variant="numeric"
                        className={`text-[16px] ${
                          isIncome ? "text-success-600" : "text-danger-500"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {fmt(rec.amount, rec.currency)}
                      </Typography>
                    </View>

                    {rec.reason && (
                      <Typography variant="caption" muted className="text-[11px]">
                        {rec.reason}
                      </Typography>
                    )}

                    <View className="flex-row gap-2 pt-1">
                      <Button
                        title="Confirmar"
                        size="sm"
                        className="flex-1"
                        loading={confirmingId === rec.id}
                        onPress={() => void handleConfirmRecord(rec)}
                      />
                      <Button
                        title="Editar"
                        size="sm"
                        variant="secondary"
                        onPress={() => openReviewModal(rec)}
                      />
                      <Button
                        title="Descartar"
                        size="sm"
                        variant="ghost"
                        onPress={() => {
                          updateRecord(rec.id, {
                            status: "ignored",
                            processedAt: new Date().toISOString(),
                          });
                          showToast({
                            type: "info",
                            title: "Movimiento descartado",
                          });
                        }}
                      />
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        )}

        {/* ── TAB 2: Aplicaciones Financieras Compatibles ─────── */}
        {activeTab === "apps" && (
          <View className="gap-3">
            <SectionHeader
              title="Billeteras y Bancos"
              subtitle="Configura autorización, cuenta y modalidad por app"
              actionLabel="+ App"
              onAction={() => setShowAddCustomApp(true)}
            />

            {allApps.map((app) => {
              const cfg = appConfigs[app.id] ?? {
                appId: app.id,
                authorized: false,
                mode: "confirm" as AutomationMode,
                defaultAccountId: null,
              };
              const isInstalled = app.packageNames.some((p) =>
                installedPackages.includes(p),
              );
              const linkedAcc = accounts.find(
                (a) => a.id === cfg.defaultAccountId,
              );

              return (
                <Card key={app.id} padding="md" className="gap-3">
                  <View className="flex-row items-center justify-between gap-3">
                    <View className="flex-row items-center gap-3 flex-1">
                      <View
                        className="w-10 h-10 rounded-[12px] items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${app.color}1C`,
                          borderCurve: "continuous",
                        }}
                      >
                        <MaterialCommunityIcons
                          name={app.icon}
                          size={20}
                          color={app.color}
                        />
                      </View>
                      <View className="flex-1">
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <Typography variant="h3">{app.name}</Typography>
                          {isInstalled && (
                            <Badge
                              size="xs"
                              variant="success"
                              label="Instalada"
                            />
                          )}
                        </View>
                        <Typography variant="caption" muted className="text-[11px]">
                          {cfg.authorized
                            ? `${MODE_LABELS[cfg.mode]} · ${linkedAcc ? linkedAcc.name : "Sin cuenta vinculada"}`
                            : "Desactivada"}
                        </Typography>
                      </View>
                    </View>

                    <Switch
                      value={cfg.authorized}
                      onValueChange={(val) => {
                        hapticSelection();
                        setAppConfig(app.id, { authorized: val });
                        if (val && !enabled) setEnabled(true);
                      }}
                      trackColor={{
                        false: colors.surface[600],
                        true: colors.primary[600],
                      }}
                      thumbColor={colors.white}
                    />
                  </View>

                  {cfg.authorized && (
                    <View className="flex-row items-center justify-between pt-2 border-t border-surface-600/50 gap-2">
                      <Typography variant="caption" muted className="text-[11px]">
                        Lectura autorizada
                      </Typography>
                      <Button
                        title="Configurar"
                        size="sm"
                        variant="secondary"
                        onPress={() => setEditingApp(app)}
                      />
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}

        {/* ── TAB 3: Reglas de Categorización ────────────────── */}
        {activeTab === "rules" && (
          <View className="gap-3">
            <SectionHeader
              title="Reglas inteligentes"
              subtitle="UNPO aprende cada vez que corriges una categoría"
              actionLabel="+ Regla"
              onAction={() => {
                setNewRulePattern("");
                setNewRuleCategoryId(categories[0]?.id ?? "");
                setShowAddRule(true);
              }}
            />

            {merchantRules.length === 0 ? (
              <EmptyState
                icon="auto-fix"
                title="Sin reglas personalizadas aún"
                description="Las reglas integradas ya reconocen Netflix, Spotify, supermercados, combustible, farmacias y servicios. Agrega reglas propias o corrige un movimiento detectado."
                actionLabel="Crear regla"
                onAction={() => {
                  setNewRulePattern("");
                  setNewRuleCategoryId(categories[0]?.id ?? "");
                  setShowAddRule(true);
                }}
              />
            ) : (
              merchantRules.map((rule) => {
                const cat = categories.find((c) => c.id === rule.categoryId);
                return (
                  <Card
                    key={rule.id}
                    padding="sm"
                    className="flex-row items-center justify-between gap-3"
                  >
                    <View className="flex-1 gap-0.5">
                      <Typography variant="h3">{rule.pattern}</Typography>
                      <Typography variant="caption" muted>
                        → {cat?.name ?? rule.categoryName ?? "Categoría"} ·{" "}
                        {rule.hitCount} usos
                      </Typography>
                    </View>
                    <Pressable
                      onPress={() => {
                        hapticLight();
                        deleteMerchantRule(rule.id);
                        showToast({ type: "info", title: "Regla eliminada" });
                      }}
                      hitSlop={8}
                      className="p-2 rounded-full bg-surface-700 active:opacity-75"
                    >
                      <MaterialCommunityIcons
                        name="trash-can-outline"
                        size={17}
                        color={colors.danger[500]}
                      />
                    </Pressable>
                  </Card>
                );
              })
            )}
          </View>
        )}

        {/* ── TAB 4: Historial de Automatizaciones ────────────── */}
        {activeTab === "history" && (
          <View className="gap-3">
            <SectionHeader
              title="Historial reciente"
              subtitle={`${records.length} eventos procesados localmente`}
              actionLabel={records.length > 0 ? "Limpiar" : undefined}
              onAction={
                records.length > 0 ? () => setShowClearConfirm(true) : undefined
              }
            />

            {records.length === 0 ? (
              <EmptyState
                icon="history"
                title="Sin historial aún"
                description="Aquí verás cada movimiento registrado automáticamente, duplicados bloqueados y pagos rechazados."
              />
            ) : (
              records.slice(0, 40).map((rec) => {
                const badge = STATUS_BADGES[rec.status];
                const isIncome = rec.transactionType === "income";
                return (
                  <Card key={rec.id} padding="sm" className="gap-1.5">
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-row flex-wrap items-center gap-1.5 flex-1">
                        <Badge size="xs" variant="neutral" label={rec.appName} />
                        <Badge
                          size="xs"
                          variant={badge.variant}
                          label={badge.label}
                        />
                      </View>
                      <Typography
                        variant="numeric"
                        className={`text-[14px] ${
                          rec.status === "rejected_payment"
                            ? "text-text-muted line-through"
                            : isIncome
                              ? "text-success-600"
                              : "text-text-primary"
                        }`}
                      >
                        {isIncome ? "+" : rec.transactionType === "expense" ? "-" : ""}
                        {fmt(rec.amount, rec.currency)}
                      </Typography>
                    </View>
                    <Typography variant="h3" className="text-[14px]">
                      {rec.merchant}
                    </Typography>
                    <Typography variant="caption" muted className="text-[11px]">
                      {rec.date}
                      {rec.categoryLabel ? ` · ${rec.categoryLabel}` : ""}
                      {rec.reason ? ` · ${rec.reason}` : ""}
                    </Typography>
                  </Card>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* ── Sheet: Configurar App Financiera ──────────────────── */}
      <SheetModal
        visible={Boolean(editingApp)}
        onClose={() => setEditingApp(null)}
        title={editingApp?.name ?? "Configurar app"}
        subtitle="Modalidad de registro y cuenta asociada"
      >
        {editingApp && (
          <View className="gap-4 pb-2">
            <View className="gap-1.5">
              <Typography variant="label" muted>
                Modalidad de registro
              </Typography>
              <SegmentedControl
                size="sm"
                value={appConfigs[editingApp.id]?.mode ?? "confirm"}
                onChange={(mode) => setAppConfig(editingApp.id, { mode })}
                options={[
                  { value: "auto", label: "Automático" },
                  { value: "confirm", label: "Confirmación" },
                  { value: "manual", label: "Manual" },
                ]}
              />
              <Typography variant="caption" muted className="text-[11px]">
                {(appConfigs[editingApp.id]?.mode ?? "confirm") === "auto"
                  ? "Registra automáticamente cuando la confianza y categoría están validadas."
                  : (appConfigs[editingApp.id]?.mode ?? "confirm") === "confirm"
                    ? "Muestra cada movimiento detectado en Pendientes para confirmar con 1 toque."
                    : "Solo guarda propuestas sin modificar saldos."}
              </Typography>
            </View>

            <View className="gap-1.5">
              <Typography variant="label" muted>
                Cuenta de UNPO asociada
              </Typography>
              <View className="gap-1.5">
                {accounts.map((acc) => {
                  const selected =
                    appConfigs[editingApp.id]?.defaultAccountId === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        hapticSelection();
                        setAppConfig(editingApp.id, {
                          defaultAccountId: acc.id,
                        });
                      }}
                      className={`flex-row items-center justify-between px-3.5 py-2.5 rounded-[13px] border ${
                        selected
                          ? "bg-primary-600/12 border-primary-600"
                          : "bg-surface-700/60 border-surface-600/50"
                      }`}
                    >
                      <Typography className="text-sm font-medium text-text-primary">
                        {acc.name} ({acc.currency})
                      </Typography>
                      {selected && (
                        <MaterialCommunityIcons
                          name="check-circle"
                          size={18}
                          color={colors.primary[600]}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {editingApp.kind === "custom" && (
              <Button
                title="Eliminar app personalizada"
                variant="danger"
                size="sm"
                onPress={() => {
                  removeCustomApp(editingApp.id);
                  setEditingApp(null);
                  showToast({ type: "info", title: "App eliminada" });
                }}
              />
            )}

            <Button title="Listo" onPress={() => setEditingApp(null)} />
          </View>
        )}
      </SheetModal>

      {/* ── Sheet: Revisar y Confirmar Movimiento ─────────────── */}
      <SheetModal
        visible={Boolean(reviewRecord)}
        onClose={() => setReviewRecord(null)}
        title="Confirmar movimiento"
        subtitle={
          reviewRecord
            ? `${reviewRecord.appName} · ${fmt(reviewRecord.amount, reviewRecord.currency)}`
            : undefined
        }
      >
        {reviewRecord && (
          <View className="gap-4 pb-2">
            <View className="gap-1.5">
              <Typography variant="label" muted>
                Cuenta destino/origen
              </Typography>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2 py-1"
              >
                {accounts.map((acc) => {
                  const sel = reviewAccountId === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        hapticSelection();
                        setReviewAccountId(acc.id);
                      }}
                      className={`px-3 py-2 rounded-[12px] border ${
                        sel
                          ? "bg-primary-600 border-primary-600"
                          : "bg-surface-700/70 border-surface-600/50"
                      }`}
                    >
                      <Typography
                        className={`text-xs font-semibold ${
                          sel ? "text-white" : "text-text-primary"
                        }`}
                      >
                        {acc.name} ({acc.currency})
                      </Typography>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View className="gap-1.5">
              <Typography variant="label" muted>
                Categoría
              </Typography>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2 py-1"
              >
                {categories
                  .filter(
                    (c) => c.type === (reviewRecord.transactionType ?? "expense"),
                  )
                  .map((cat) => {
                    const sel = reviewCategoryId === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => {
                          hapticSelection();
                          setReviewCategoryId(cat.id);
                        }}
                        className={`px-3 py-2 rounded-[12px] border ${
                          sel
                            ? "bg-primary-600 border-primary-600"
                            : "bg-surface-700/70 border-surface-600/50"
                        }`}
                      >
                        <Typography
                          className={`text-xs font-semibold ${
                            sel ? "text-white" : "text-text-primary"
                          }`}
                        >
                          {cat.name}
                        </Typography>
                      </Pressable>
                    );
                  })}
              </ScrollView>
            </View>

            <Pressable
              onPress={() => setReviewLearnRule((v) => !v)}
              className="flex-row items-center justify-between bg-surface-700/60 px-3.5 py-2.5 rounded-[13px]"
            >
              <Typography className="text-xs font-medium text-text-primary flex-1 mr-2">
                Recordar esta categoría para &quot;{reviewRecord.merchant}&quot;
              </Typography>
              <Switch
                value={reviewLearnRule}
                onValueChange={setReviewLearnRule}
                trackColor={{
                  false: colors.surface[600],
                  true: colors.primary[600],
                }}
                thumbColor={colors.white}
              />
            </Pressable>

            <Button
              title="Confirmar y registrar"
              loading={confirmingId === reviewRecord.id}
              onPress={() =>
                void handleConfirmRecord(
                  reviewRecord,
                  reviewAccountId,
                  reviewCategoryId,
                  reviewLearnRule,
                )
              }
            />
          </View>
        )}
      </SheetModal>

      {/* ── Sheet: Agregar App Financiera Personalizada ───────── */}
      <SheetModal
        visible={showAddCustomApp}
        onClose={() => setShowAddCustomApp(false)}
        title="Agregar aplicación financiera"
        subtitle="Ingresa el nombre y el identificador de la app en Android"
      >
        <View className="gap-3.5 pb-2">
          <View className="gap-1.5">
            <Typography variant="label" muted>
              Nombre visible
            </Typography>
            <TextInput
              value={customAppName}
              onChangeText={setCustomAppName}
              placeholder="Ej: Lemon Cash, Astropay, Macro"
              placeholderTextColor={colors.text.muted}
              className="bg-surface-700/80 border border-surface-600/60 px-3.5 py-3 rounded-[14px] text-sm text-text-primary"
            />
          </View>
          <View className="gap-1.5">
            <Typography variant="label" muted>
              Identificador de aplicación
            </Typography>
            <TextInput
              value={customAppPkg}
              onChangeText={setCustomAppPkg}
              placeholder="Ej: com.lemoncash.app"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="none"
              className="bg-surface-700/80 border border-surface-600/60 px-3.5 py-3 rounded-[14px] text-sm text-text-primary"
            />
          </View>
          <Button
            title="Guardar aplicación"
            disabled={!customAppName.trim() || !customAppPkg.includes(".")}
            onPress={() => {
              const slug = customAppPkg
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "_");
              addCustomApp({
                id: `custom:${slug}`,
                name: customAppName.trim(),
                shortName: customAppName.trim().slice(0, 6),
                packageNames: [customAppPkg.trim().toLowerCase()],
                color: colors.primary[600],
                icon: "bank-outline",
                kind: "custom",
                defaultCurrency: "ARS",
              });
              setCustomAppName("");
              setCustomAppPkg("");
              setShowAddCustomApp(false);
              showToast({ type: "success", title: "Aplicación agregada" });
            }}
          />
        </View>
      </SheetModal>

      {/* ── Sheet: Crear Regla de Categorización ──────────────── */}
      <SheetModal
        visible={showAddRule}
        onClose={() => setShowAddRule(false)}
        title="Nueva regla de categorización"
        subtitle="Asigna automáticamente una categoría según el comercio"
      >
        <View className="gap-3.5 pb-2">
          <View className="gap-1.5">
            <Typography variant="label" muted>
              Comercio o palabra clave
            </Typography>
            <TextInput
              value={newRulePattern}
              onChangeText={setNewRulePattern}
              placeholder="Ej: Netflix, YPF, Carrefour"
              placeholderTextColor={colors.text.muted}
              className="bg-surface-700/80 border border-surface-600/60 px-3.5 py-3 rounded-[14px] text-sm text-text-primary"
            />
          </View>
          <View className="gap-1.5">
            <Typography variant="label" muted>
              Categoría
            </Typography>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 py-1"
            >
              {categories.map((cat) => {
                const sel = newRuleCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      hapticSelection();
                      setNewRuleCategoryId(cat.id);
                    }}
                    className={`px-3 py-2 rounded-[12px] border ${
                      sel
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-700/70 border-surface-600/50"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-semibold ${
                        sel ? "text-white" : "text-text-primary"
                      }`}
                    >
                      {cat.name}
                    </Typography>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <Button
            title="Guardar regla"
            disabled={!newRulePattern.trim() || !newRuleCategoryId}
            onPress={() => {
              const cat = categories.find((c) => c.id === newRuleCategoryId);
              const rule = createLearnedRuleFromCorrection(
                newRulePattern,
                newRuleCategoryId,
                cat?.name,
              );
              if (rule) {
                upsertMerchantRule(rule);
                setShowAddRule(false);
                showToast({ type: "success", title: "Regla guardada" });
              }
            }}
          />
        </View>
      </SheetModal>

      {/* ── Sheet: Probar Motor con Notificación Real/Simulada ── */}
      <SheetModal
        visible={showSimulator}
        onClose={() => setShowSimulator(false)}
        title="Probar lector inteligente"
        subtitle="Simula una notificación bancaria para validar detección y reglas"
      >
        <View className="gap-3.5 pb-2">
          <View className="gap-1.5">
            <Typography variant="label" muted>
              Aplicación de origen
            </Typography>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 py-1"
            >
              {allApps.slice(0, 8).map((app) => {
                const sel = simAppId === app.id;
                return (
                  <Pressable
                    key={app.id}
                    onPress={() => {
                      hapticSelection();
                      setSimAppId(app.id);
                    }}
                    className={`px-3 py-2 rounded-[12px] border ${
                      sel
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-700/70 border-surface-600/50"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-semibold ${
                        sel ? "text-white" : "text-text-primary"
                      }`}
                    >
                      {app.name}
                    </Typography>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View className="gap-1.5">
            <Typography variant="label" muted>
              Texto de la notificación
            </Typography>
            <TextInput
              value={simText}
              onChangeText={setSimText}
              multiline
              numberOfLines={3}
              placeholder="Ej: Realizaste un pago de $12.500 a Netflix"
              placeholderTextColor={colors.text.muted}
              className="bg-surface-700/80 border border-surface-600/60 px-3.5 py-3 rounded-[14px] text-sm text-text-primary min-h-[84px]"
              style={{ textAlignVertical: "top" }}
            />
          </View>

          <Button
            title="Procesar notificación"
            onPress={() => void handleSimulateNotification()}
          />
        </View>
      </SheetModal>

      {/* ── Confirmación para eliminar historial recopilado ───── */}
      <ConfirmModal
        visible={showClearConfirm}
        title="¿Eliminar historial recopilado?"
        message="Se borrarán todas las notificaciones detectadas y el almacenamiento local cifrado. Los movimientos ya registrados en tus cuentas no se eliminarán."
        confirmText="Eliminar historial"
        cancelText="Cancelar"
        confirmVariant="danger"
        icon="shield-remove-outline"
        onCancel={() => setShowClearConfirm(false)}
        onConfirm={() => {
          clearHistory();
          void UnpoNotificationListener.clearStoredNotifications();
          setShowClearConfirm(false);
          showToast({
            type: "info",
            title: "Historial de notificaciones eliminado",
          });
        }}
      />
    </SafeAreaView>
  );
}
