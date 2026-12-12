import { useMemo, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Typography } from "./Typography";
import { useAppTheme } from "@/theme/useAppTheme";
import { getLocalDateString } from "@/utils/formatters";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const MONTH_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

function parseYMD(value?: string): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toYMD(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function formatDisplayDate(value?: string): string {
  const parsed = parseYMD(value);
  if (!parsed) return "";
  const dd = String(parsed.day).padStart(2, "0");
  const mm = String(parsed.month + 1).padStart(2, "0");
  return `${dd}/${mm}/${parsed.year}`;
}

export interface DatePickerInputProps {
  /** Fecha en formato YYYY-MM-DD (o cadena vacía si es opcional) */
  value: string;
  /** Callback con la fecha seleccionada en formato YYYY-MM-DD (o "" si se limpia) */
  onChange: (dateStr: string) => void;
  placeholder?: string;
  title?: string;
  allowClear?: boolean;
  className?: string;
}

export function DatePickerInput({
  value,
  onChange,
  placeholder = "Seleccionar fecha",
  title = "Seleccionar fecha",
  allowClear = false,
  className = "",
}: DatePickerInputProps) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [showMonthYearPicker, setShowMonthYearPicker] = useState(false);

  const todayStr = getLocalDateString();
  const todayParsed = parseYMD(todayStr)!;
  const selectedParsed = parseYMD(value);

  const [viewYear, setViewYear] = useState(
    selectedParsed?.year ?? todayParsed.year,
  );
  const [viewMonth, setViewMonth] = useState(
    selectedParsed?.month ?? todayParsed.month,
  );

  const handleOpen = () => {
    const base = parseYMD(value) ?? parseYMD(getLocalDateString())!;
    setViewYear(base.year);
    setViewMonth(base.month);
    setShowMonthYearPicker(false);
    setOpen(true);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    onChange(toYMD(viewYear, viewMonth, day));
    setOpen(false);
  };

  const handleSelectToday = () => {
    onChange(getLocalDateString());
    setOpen(false);
  };

  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Lunes = 0 ... Domingo = 6
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay();
    const startOffset = (firstDayJs + 6) % 7;

    const cells: (number | null)[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const displayText = formatDisplayDate(value);

  return (
    <>
      <Pressable
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={title}
        className={`bg-surface-700 px-3.5 py-3 rounded-2xl flex-row items-center justify-between border border-surface-600/50 active:opacity-80 ${className}`}
      >
        <View className="flex-row items-center gap-2 flex-1 mr-1">
          <MaterialCommunityIcons
            name="calendar-month-outline"
            size={18}
            color={displayText ? colors.primary[600] : colors.text.muted}
          />
          <Typography
            numberOfLines={1}
            className={`text-sm ${
              displayText
                ? "font-semibold text-text-primary"
                : "text-text-muted"
            }`}
          >
            {displayText || placeholder}
          </Typography>
        </View>
        {allowClear && Boolean(displayText) ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            hitSlop={8}
            accessibilityLabel="Limpiar fecha"
          >
            <MaterialCommunityIcons
              name="close-circle"
              size={16}
              color={colors.text.muted}
            />
          </Pressable>
        ) : (
          <MaterialCommunityIcons
            name="chevron-down"
            size={16}
            color={colors.text.muted}
          />
        )}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          onPress={() => setOpen(false)}
          className="flex-1 bg-black/60 items-center justify-center px-5"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-xl gap-4"
          >
            {/* Header del modal */}
            <View className="flex-row items-center justify-between">
              <Typography variant="h3">{title}</Typography>
              <Pressable
                onPress={() => setOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center active:bg-surface-600"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={16}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>

            {/* Navegación Mes / Año */}
            <View className="flex-row items-center justify-between bg-surface-700/60 px-2 py-1.5 rounded-2xl">
              <Pressable
                onPress={
                  showMonthYearPicker
                    ? () => setViewYear((y) => y - 1)
                    : handlePrevMonth
                }
                className="w-9 h-9 rounded-xl items-center justify-center active:bg-surface-600"
              >
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={22}
                  color={colors.text.primary}
                />
              </Pressable>

              <Pressable
                onPress={() => setShowMonthYearPicker((v) => !v)}
                className="flex-row items-center gap-1 px-3 py-1.5 rounded-xl active:bg-surface-600"
              >
                <Typography className="text-sm font-bold text-text-primary">
                  {showMonthYearPicker
                    ? `${viewYear}`
                    : `${MONTH_NAMES[viewMonth]} ${viewYear}`}
                </Typography>
                <MaterialCommunityIcons
                  name={showMonthYearPicker ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={colors.primary[600]}
                />
              </Pressable>

              <Pressable
                onPress={
                  showMonthYearPicker
                    ? () => setViewYear((y) => y + 1)
                    : handleNextMonth
                }
                className="w-9 h-9 rounded-xl items-center justify-center active:bg-surface-600"
              >
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color={colors.text.primary}
                />
              </Pressable>
            </View>

            {showMonthYearPicker ? (
              /* Selector rápido de Mes */
              <View className="flex-row flex-wrap gap-2">
                {MONTH_SHORT.map((mLabel, idx) => {
                  const isCurrent = idx === viewMonth;
                  return (
                    <Pressable
                      key={mLabel}
                      onPress={() => {
                        setViewMonth(idx);
                        setShowMonthYearPicker(false);
                      }}
                      style={{ width: "31%" }}
                      className={`py-2.5 rounded-xl items-center border ${
                        isCurrent
                          ? "bg-primary-600 border-primary-600"
                          : "bg-surface-700/60 border-surface-600/40"
                      }`}
                    >
                      <Typography
                        className={`text-xs font-semibold ${
                          isCurrent ? "text-white" : "text-text-primary"
                        }`}
                      >
                        {mLabel}
                      </Typography>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              /* Grilla de días del mes */
              <View className="gap-1.5">
                <View className="flex-row">
                  {WEEKDAYS.map((wd) => (
                    <View
                      key={wd}
                      style={{ width: "14.2857%" }}
                      className="items-center py-1"
                    >
                      <Typography
                        variant="caption"
                        muted
                        className="text-[11px] font-bold"
                      >
                        {wd}
                      </Typography>
                    </View>
                  ))}
                </View>

                <View className="flex-row flex-wrap">
                  {calendarCells.map((day, idx) => {
                    if (day === null) {
                      return (
                        <View
                          key={`empty-${idx}`}
                          style={{ width: "14.2857%", height: 38 }}
                        />
                      );
                    }

                    const cellStr = toYMD(viewYear, viewMonth, day);
                    const isSelected = Boolean(
                      selectedParsed &&
                        selectedParsed.year === viewYear &&
                        selectedParsed.month === viewMonth &&
                        selectedParsed.day === day,
                    );
                    const isToday = cellStr === todayStr;

                    return (
                      <View
                        key={cellStr}
                        style={{ width: "14.2857%", height: 38 }}
                        className="items-center justify-center"
                      >
                        <Pressable
                          onPress={() => handleSelectDay(day)}
                          className={`w-9 h-9 rounded-full items-center justify-center ${
                            isSelected
                              ? "bg-primary-600"
                              : isToday
                                ? "bg-primary-600/15 border border-primary-600"
                                : "active:bg-surface-700"
                          }`}
                        >
                          <Typography
                            className={`text-xs ${
                              isSelected
                                ? "text-white font-bold"
                                : isToday
                                  ? "text-primary-600 font-bold"
                                  : "text-text-primary font-medium"
                            }`}
                          >
                            {day}
                          </Typography>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Acciones rápidas del pie */}
            <View className="flex-row items-center justify-between pt-2 border-t border-surface-700/70">
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={handleSelectToday}
                  className="px-3 py-1.5 rounded-xl bg-primary-600/15 active:opacity-80"
                >
                  <Typography className="text-xs font-bold text-primary-600">
                    Hoy
                  </Typography>
                </Pressable>
                {allowClear && Boolean(value) && (
                  <Pressable
                    onPress={() => {
                      onChange("");
                      setOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-surface-700 active:opacity-80"
                  >
                    <Typography className="text-xs font-semibold text-text-secondary">
                      Limpiar
                    </Typography>
                  </Pressable>
                )}
              </View>
              <Pressable
                onPress={() => setOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-surface-700 active:opacity-80"
              >
                <Typography className="text-xs font-semibold text-text-primary">
                  Cerrar
                </Typography>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
