import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PressableScale,
  SectionHeader,
  SegmentedControl,
  SheetModal,
  SparklineChart,
  Typography,
  type SparklinePoint,
} from "@/components/ui";
import {
  useAdminErrorLogs,
  useClearErrorLogs,
  useDeleteErrorLog,
  useErrorAdminAccess,
  useResolveErrorLog,
} from "@/hooks/useErrorLogs";
import {
  copyOrShareErrorReport,
  exportErrorLogsJson,
  type AppErrorLogEntry,
  type ErrorLogSeverity,
} from "@/services/error-logs.service";
import { useAppTheme } from "@/theme/useAppTheme";
import { hapticLight, hapticSelection } from "@/lib/haptics";
import { showToast } from "@/store/toast.store";

function formatOccurredAtGMT3(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const ba = new Date(ms - 3 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(ba.getUTCDate())}/${pad(ba.getUTCMonth() + 1)}/${ba.getUTCFullYear()} ${pad(ba.getUTCHours())}:${pad(ba.getUTCMinutes())}`;
}

const SEVERITY_BADGE: Record<
  ErrorLogSeverity,
  { label: string; variant: "danger" | "warning" }
> = {
  fatal: { label: "Fatal", variant: "danger" },
  error: { label: "Error", variant: "danger" },
  warning: { label: "Alerta", variant: "warning" },
};

export default function AdminErrorsScreen() {
  const { colors } = useAppTheme();
  const { isAdmin, isLoading: checkingAccess } = useErrorAdminAccess();

  const [statusFilter, setStatusFilter] = useState<"open" | "all" | "resolved">(
    "open",
  );
  const [severityFilter, setSeverityFilter] = useState<"all" | ErrorLogSeverity>(
    "all",
  );
  const [platformFilter, setPlatformFilter] = useState<
    "all" | "android" | "ios" | "web"
  >("all");
  const [screenFilter, setScreenFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedLog, setSelectedLog] = useState<AppErrorLogEntry | null>(null);
  const [confirmClearScope, setConfirmClearScope] = useState<
    "resolved" | "all" | null
  >(null);
  const [exporting, setExporting] = useState(false);

  const filters = useMemo(
    () => ({
      status: statusFilter,
      severity: severityFilter,
      platform: platformFilter,
      screen: screenFilter,
      q: searchQuery,
    }),
    [statusFilter, severityFilter, platformFilter, screenFilter, searchQuery],
  );

  const {
    data,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useAdminErrorLogs(filters, isAdmin);

  const resolveMutation = useResolveErrorLog();
  const deleteMutation = useDeleteErrorLog();
  const clearMutation = useClearErrorLogs();

  const logs = useMemo(() => data?.data?.logs ?? [], [data?.data?.logs]);
  const summary = data?.data?.summary;

  const trendPoints = useMemo<SparklinePoint[]>(() => {
    const rawTrend = summary?.trend7Days;
    if (!rawTrend) return [];
    return rawTrend.map((pt) => ({
      label: pt.label,
      value: pt.count,
      sublabel: `${pt.count} ${pt.count === 1 ? "error" : "errores"}`,
    }));
  }, [summary]);

  const handleExport = async () => {
    if (logs.length === 0) return;
    setExporting(true);
    try {
      await exportErrorLogsJson(logs);
      showToast({
        type: "success",
        title: "Errores exportados",
        message: `${logs.length} registros en formato JSON.`,
      });
    } catch {
      showToast({ type: "error", title: "No se pudo exportar" });
    } finally {
      setExporting(false);
    }
  };

  if (checkingAccess) {
    return (
      <SafeAreaView edges={["bottom"]} className="flex-1 bg-surface-900 px-5 pt-4">
        <ListSkeleton count={4} />
      </SafeAreaView>
    );
  }

  if (!isAdmin) {
    return (
      <SafeAreaView edges={["bottom"]} className="flex-1 bg-surface-900 px-5 justify-center">
        <EmptyState
          icon="shield-lock-outline"
          title="Acceso restringido"
          description="Esta sección está disponible únicamente para administradores autorizados."
          actionLabel="Volver"
          onAction={() => router.back()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["bottom"]} className="flex-1 bg-surface-900">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-3 pb-12 gap-4"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary[500]}
          />
        }
      >
        {/* ── Acciones superiores ─────────────────────────────── */}
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1">
            <Typography variant="caption" muted>
              Monitoreo global de todos los usuarios
            </Typography>
          </View>
          <View className="flex-row items-center gap-2">
            <Button
              title={exporting ? "..." : "Exportar"}
              size="sm"
              variant="secondary"
              disabled={exporting || logs.length === 0}
              onPress={() => void handleExport()}
            />
            <Button
              title="Limpiar"
              size="sm"
              variant="soft"
              onPress={() => setConfirmClearScope("resolved")}
            />
          </View>
        </View>

        {/* ── KPIs 2x2 ───────────────────────────────────────── */}
        {summary && (
          <View className="gap-2.5">
            <View className="flex-row gap-2.5">
              <Card padding="sm" className="flex-1 gap-0.5">
                <Typography variant="caption" muted className="text-[11px]">
                  Errores hoy
                </Typography>
                <Typography
                  variant="hero"
                  className={`text-[24px] ${
                    summary.todayCount > 0
                      ? "text-danger-500"
                      : "text-success-600"
                  }`}
                >
                  {summary.todayCount}
                </Typography>
              </Card>

              <Card padding="sm" className="flex-1 gap-0.5">
                <Typography variant="caption" muted className="text-[11px]">
                  Últimos 7 días
                </Typography>
                <Typography variant="hero" className="text-[24px]">
                  {summary.last7DaysCount}
                </Typography>
              </Card>
            </View>

            <View className="flex-row gap-2.5">
              <Card padding="sm" className="flex-1 gap-1">
                <Typography variant="caption" muted className="text-[11px]">
                  Abiertos
                </Typography>
                <View className="flex-row items-center gap-2">
                  <Typography
                    variant="hero"
                    className={`text-[22px] ${
                      summary.unresolvedCount > 0
                        ? "text-warning-600"
                        : "text-success-600"
                    }`}
                  >
                    {summary.unresolvedCount}
                  </Typography>
                  {summary.fatalCount > 0 && (
                    <Badge
                      size="xs"
                      variant="danger"
                      label={`${summary.fatalCount} fatal`}
                    />
                  )}
                </View>
              </Card>

              <Card padding="sm" className="flex-1 gap-0.5">
                <Typography variant="caption" muted className="text-[11px]">
                  Pantalla más afectada
                </Typography>
                <Typography variant="h3" className="text-[14px] mt-0.5">
                  {summary.topScreen ? summary.topScreen.name : "Sin fallos"}
                </Typography>
                {summary.topScreen && (
                  <Typography variant="caption" muted className="text-[11px]">
                    {summary.topScreen.count} abiertos
                  </Typography>
                )}
              </Card>
            </View>
          </View>
        )}

        {/* ── Gráfico de tendencia 7 días ─────────────────────── */}
        {trendPoints.length > 1 && (
          <Card padding="md" className="gap-2">
            <View className="flex-row items-center justify-between">
              <Typography variant="label" muted>
                Tendencia últimos 7 días
              </Typography>
              <Typography variant="caption" muted className="text-[11px]">
                Total histórico: {summary?.total ?? 0}
              </Typography>
            </View>
            <SparklineChart
              data={trendPoints}
              height={96}
              color={colors.danger[500]}
              compact
            />
            <View className="flex-row justify-between px-1">
              {trendPoints.map((pt) => (
                <Typography
                  key={pt.label}
                  variant="caption"
                  muted
                  className="text-[10px]"
                >
                  {pt.label}
                </Typography>
              ))}
            </View>
          </Card>
        )}

        {/* ── Buscador y Filtros ─────────────────────────────── */}
        <View className="gap-2.5">
          <View
            className="flex-row items-center bg-surface-800 border border-surface-600/80 rounded-[14px] px-3.5 py-2 gap-2"
            style={{ borderCurve: "continuous" }}
          >
            <MaterialCommunityIcons
              name="magnify"
              size={19}
              color={colors.text.muted}
            />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar por pantalla, mensaje o correo..."
              placeholderTextColor={colors.text.muted}
              className="flex-1 text-sm text-text-primary py-0.5"
              style={{ minWidth: 0 }}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={17}
                  color={colors.text.muted}
                />
              </Pressable>
            )}
          </View>

          <SegmentedControl
            size="sm"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "open", label: "Abiertos" },
              { value: "all", label: "Todos" },
              { value: "resolved", label: "Resueltos" },
            ]}
          />

          {/* Severidad y Plataforma */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-1.5 py-0.5"
          >
            {(["all", "fatal", "error", "warning"] as const).map((sev) => {
              const active = severityFilter === sev;
              return (
                <Pressable
                  key={`sev-${sev}`}
                  onPress={() => {
                    hapticSelection();
                    setSeverityFilter(sev);
                  }}
                  className={`px-3 py-1.5 rounded-full border ${
                    active
                      ? "bg-primary-600 border-primary-600"
                      : "bg-surface-800 border-surface-600/80"
                  }`}
                >
                  <Typography
                    className={`text-xs font-semibold ${
                      active ? "text-white" : "text-text-secondary"
                    }`}
                  >
                    {sev === "all"
                      ? "Toda severidad"
                      : sev === "fatal"
                        ? "Fatal"
                        : sev === "error"
                          ? "Error"
                          : "Alerta"}
                  </Typography>
                </Pressable>
              );
            })}

            {(["all", "android", "ios", "web"] as const).map((plat) => {
              const active = platformFilter === plat;
              return (
                <Pressable
                  key={`plat-${plat}`}
                  onPress={() => {
                    hapticSelection();
                    setPlatformFilter(plat);
                  }}
                  className={`px-3 py-1.5 rounded-full border ${
                    active
                      ? "bg-primary-600 border-primary-600"
                      : "bg-surface-800 border-surface-600/80"
                  }`}
                >
                  <Typography
                    className={`text-xs font-semibold ${
                      active ? "text-white" : "text-text-secondary"
                    }`}
                  >
                    {plat === "all"
                      ? "Toda plataforma"
                      : plat === "android"
                        ? "Android"
                        : plat === "ios"
                          ? "iOS"
                          : "Web"}
                  </Typography>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Filtro por Pantalla */}
          {summary && summary.screens.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-1.5"
            >
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setScreenFilter("all");
                }}
                className={`px-3 py-1.5 rounded-full border ${
                  screenFilter === "all"
                    ? "bg-primary-600 border-primary-600"
                    : "bg-surface-800 border-surface-600/80"
                }`}
              >
                <Typography
                  className={`text-xs font-semibold ${
                    screenFilter === "all" ? "text-white" : "text-text-secondary"
                  }`}
                >
                  Todas las pantallas
                </Typography>
              </Pressable>

              {summary.screens.map((scr) => {
                const active = screenFilter === scr;
                return (
                  <Pressable
                    key={scr}
                    onPress={() => {
                      hapticSelection();
                      setScreenFilter(scr);
                    }}
                    className={`px-3 py-1.5 rounded-full border ${
                      active
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-800 border-surface-600/80"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-semibold ${
                        active ? "text-white" : "text-text-secondary"
                      }`}
                    >
                      {scr}
                    </Typography>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ── Listado de Errores ──────────────────────────────── */}
        <SectionHeader
          title="Registro de incidentes"
          subtitle={`${logs.length} ${logs.length === 1 ? "resultado" : "resultados"}`}
        />

        {isLoading ? (
          <ListSkeleton count={4} />
        ) : error ? (
          <ErrorState
            title="Error al cargar incidentes"
            onRetry={() => void refetch()}
          />
        ) : logs.length === 0 ? (
          <EmptyState
            icon="check-circle-outline"
            title="Sin errores en esta vista"
            description="No se registraron incidentes que coincidan con los filtros actuales."
          />
        ) : (
          <View className="gap-2.5">
            {logs.map((entry) => {
              const sev = SEVERITY_BADGE[entry.severity] ?? SEVERITY_BADGE.error;
              return (
                <PressableScale
                  key={entry.id}
                  onPress={() => setSelectedLog(entry)}
                  haptic="selection"
                  scaleTo={0.98}
                >
                  <Card padding="sm" className="gap-2">
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-row flex-wrap items-center gap-1.5 flex-1">
                        <Badge
                          size="xs"
                          variant={sev.variant}
                          label={sev.label}
                        />
                        <Badge
                          size="xs"
                          variant="neutral"
                          label={entry.screenName}
                        />
                        <Badge
                          size="xs"
                          variant="info"
                          label={`${entry.platform}${entry.appVersion ? ` v${entry.appVersion}` : ""}`}
                        />
                        {entry.resolved && (
                          <Badge
                            size="xs"
                            variant="success"
                            icon="check"
                            label="Resuelto"
                          />
                        )}
                      </View>
                      <Typography variant="caption" muted className="text-[10.5px]">
                        {formatOccurredAtGMT3(entry.occurredAt)}
                      </Typography>
                    </View>

                    <Typography variant="h3" className="text-[13.5px]">
                      {entry.errorMessage}
                    </Typography>

                    <View className="flex-row items-center justify-between">
                      <Typography variant="caption" muted className="text-[11px]">
                        {entry.userEmail || entry.userId}
                      </Typography>
                      <MaterialCommunityIcons
                        name="chevron-right"
                        size={16}
                        color={colors.text.muted}
                      />
                    </View>
                  </Card>
                </PressableScale>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* ── Sheet: Detalle de Error + Stack Trace + Acciones ─── */}
      <SheetModal
        visible={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog?.screenName ?? "Detalle del error"}
        subtitle={
          selectedLog ? formatOccurredAtGMT3(selectedLog.occurredAt) : undefined
        }
      >
        {selectedLog && (
          <View className="gap-3.5 pb-2">
            <View className="flex-row flex-wrap gap-1.5">
              <Badge
                variant={
                  (SEVERITY_BADGE[selectedLog.severity] ?? SEVERITY_BADGE.error)
                    .variant
                }
                label={
                  (SEVERITY_BADGE[selectedLog.severity] ?? SEVERITY_BADGE.error)
                    .label
                }
              />
              <Badge
                variant={selectedLog.resolved ? "success" : "warning"}
                label={selectedLog.resolved ? "Resuelto" : "Abierto"}
              />
              <Badge
                variant="info"
                label={`${selectedLog.platform} · v${selectedLog.appVersion ?? "?"}`}
              />
            </View>

            <Card variant="subtle" padding="sm" className="gap-2">
              <Typography variant="label" muted>
                Mensaje
              </Typography>
              <Typography variant="body" className="font-semibold">
                {selectedLog.errorMessage}
              </Typography>
              <View className="pt-2 border-t border-surface-600/50 gap-1">
                <Typography variant="caption" muted>
                  Usuario: {selectedLog.userEmail ?? selectedLog.userId}
                </Typography>
                <Typography variant="caption" muted>
                  Fecha exacta: {formatOccurredAtGMT3(selectedLog.occurredAt)}
                </Typography>
                {selectedLog.metadata && (
                  <Typography variant="caption" muted>
                    Metadata: {selectedLog.metadata}
                  </Typography>
                )}
              </View>
            </Card>

            {selectedLog.errorStack && (
              <Card variant="subtle" padding="sm" className="gap-1.5">
                <Typography variant="label" muted>
                  Stack trace
                </Typography>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Typography
                    className="text-[11px] text-text-secondary"
                    style={{ fontFamily: "monospace" }}
                  >
                    {selectedLog.errorStack}
                  </Typography>
                </ScrollView>
              </Card>
            )}

            <View className="gap-2 pt-1">
              <Button
                title={
                  selectedLog.resolved
                    ? "Reabrir incidente"
                    : "Marcar como resuelto"
                }
                variant={selectedLog.resolved ? "secondary" : "primary"}
                loading={resolveMutation.isPending}
                onPress={() => {
                  const next = !selectedLog.resolved;
                  resolveMutation.mutate(
                    { id: selectedLog.id, resolved: next },
                    {
                      onSuccess: () => {
                        setSelectedLog({ ...selectedLog, resolved: next });
                        showToast({
                          type: "success",
                          title: next
                            ? "Error marcado como resuelto"
                            : "Error reabierto",
                        });
                      },
                    },
                  );
                }}
              />

              <View className="flex-row gap-2">
                <Button
                  title="Copiar / Compartir"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onPress={async () => {
                    hapticLight();
                    try {
                      const mode = await copyOrShareErrorReport(selectedLog);
                      if (mode === "copied") {
                        showToast({
                          type: "success",
                          title: "Detalle copiado al portapapeles",
                        });
                      }
                    } catch {
                      showToast({
                        type: "error",
                        title: "No se pudo copiar el detalle",
                      });
                    }
                  }}
                />
                <Button
                  title="Eliminar"
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  loading={deleteMutation.isPending}
                  onPress={() => {
                    deleteMutation.mutate(selectedLog.id, {
                      onSuccess: () => {
                        setSelectedLog(null);
                        showToast({ type: "info", title: "Registro eliminado" });
                      },
                    });
                  }}
                />
              </View>
            </View>
          </View>
        )}
      </SheetModal>

      {/* ── Confirmación de limpieza masiva ───────────────────── */}
      <ConfirmModal
        visible={Boolean(confirmClearScope)}
        title="¿Limpiar errores resueltos?"
        message="Se eliminarán permanentemente todos los registros marcados como resueltos en la base de datos."
        confirmText="Eliminar resueltos"
        cancelText="Cancelar"
        confirmVariant="danger"
        icon="trash-can-outline"
        loading={clearMutation.isPending}
        onCancel={() => setConfirmClearScope(null)}
        onConfirm={() => {
          if (!confirmClearScope) return;
          clearMutation.mutate(confirmClearScope, {
            onSuccess: () => {
              setConfirmClearScope(null);
              showToast({
                type: "info",
                title: "Errores resueltos eliminados",
              });
            },
          });
        }}
      />
    </SafeAreaView>
  );
}
