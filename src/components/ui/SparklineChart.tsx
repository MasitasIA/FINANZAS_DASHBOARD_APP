import { useMemo, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useAppTheme } from "@/theme/useAppTheme";
import { hapticSelection } from "@/lib/haptics";
import { formatCurrency } from "@/utils/formatters";
import type { Currency } from "@/types";
import { Typography } from "./Typography";

export interface SparklinePoint {
  label: string;
  value: number;
  sublabel?: string;
}

interface SparklineChartProps {
  data: SparklinePoint[];
  height?: number;
  color?: string;
  currency?: Currency;
  privacyMode?: boolean;
  showLabels?: boolean;
  interactive?: boolean;
  /** Formato compacto sin tooltip superior (ideal para mini-sparkline en el Dashboard). */
  compact?: boolean;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function SparklineChart({
  data,
  height = 140,
  color,
  currency = "ARS",
  privacyMode = false,
  showLabels = true,
  interactive = true,
  compact = false,
}: SparklineChartProps) {
  const { colors } = useAppTheme();
  const [chartWidth, setChartWidth] = useState(300);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const strokeColor = color ?? colors.primary[500];
  const padX = compact ? 6 : 12;
  const padTop = compact ? 10 : 16;
  const padBottom = compact ? 8 : 14;

  const { coords, linePath, areaPath, zeroY } = useMemo(() => {
    if (data.length === 0) {
      return { coords: [], linePath: "", areaPath: "", zeroY: null };
    }
    const values = data.map((d) => d.value);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal || 1;
    const innerW = Math.max(chartWidth - padX * 2, 10);
    const innerH = Math.max(height - padTop - padBottom, 10);

    const pts = data.map((d, i) => {
      const x =
        data.length === 1
          ? padX + innerW / 2
          : padX + (i / (data.length - 1)) * innerW;
      const y = padTop + innerH - ((d.value - minVal) / range) * innerH;
      return { x, y };
    });

    const line = buildSmoothPath(pts);
    const baseY = height - padBottom;
    const area =
      pts.length > 1
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`
        : "";

    const zY =
      minVal < 0 && maxVal > 0
        ? padTop + innerH - ((0 - minVal) / range) * innerH
        : null;

    return { coords: pts, linePath: line, areaPath: area, zeroY: zY };
  }, [data, chartWidth, height, padX, padTop, padBottom]);

  if (data.length === 0) {
    return (
      <View className="items-center justify-center py-6">
        <Typography variant="caption" muted>
          Sin datos suficientes para graficar
        </Typography>
      </View>
    );
  }

  const activeIdx = selectedIdx ?? data.length - 1;
  const activePoint = data[activeIdx];
  const activeCoord = coords[activeIdx];

  const fmt = (val: number) =>
    privacyMode ? `${currency} ••••••` : formatCurrency(val, currency);

  return (
    <View className="w-full">
      {/* Tooltip superior cuando no es compacto */}
      {!compact && activePoint && (
        <View className="flex-row items-center justify-between mb-2 px-1">
          <View>
            <Typography variant="caption" muted className="text-[11px]">
              {activePoint.label}
              {activePoint.sublabel ? ` · ${activePoint.sublabel}` : ""}
            </Typography>
            <Typography variant="numeric" className="text-[16px]">
              {fmt(activePoint.value)}
            </Typography>
          </View>
          {selectedIdx !== null && (
            <Pressable
              onPress={() => setSelectedIdx(null)}
              className="px-2.5 py-1 rounded-full bg-surface-700 active:opacity-75"
            >
              <Typography className="text-[11px] font-medium text-text-secondary">
                Último
              </Typography>
            </Pressable>
          )}
        </View>
      )}

      {/* Lienzo SVG */}
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
        }}
        style={{ height }}
        className="w-full"
      >
        <Svg width={chartWidth} height={height}>
          <Defs>
            <LinearGradient id="unpoSparkGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
              <Stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
            </LinearGradient>
          </Defs>

          {/* Líneas guía horizontales sutiles */}
          {!compact && (
            <>
              <Line
                x1={padX}
                y1={padTop}
                x2={chartWidth - padX}
                y2={padTop}
                stroke={colors.surface[600]}
                strokeWidth={0.75}
                strokeDasharray="3,4"
              />
              <Line
                x1={padX}
                y1={(padTop + (height - padBottom)) / 2}
                x2={chartWidth - padX}
                y2={(padTop + (height - padBottom)) / 2}
                stroke={colors.surface[600]}
                strokeWidth={0.75}
                strokeDasharray="3,4"
              />
            </>
          )}

          {/* Línea de cero si cruza negativo/positivo */}
          {zeroY !== null && (
            <Line
              x1={padX}
              y1={zeroY}
              x2={chartWidth - padX}
              y2={zeroY}
              stroke={colors.text.muted}
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.5}
            />
          )}

          {/* Área suave bajo la curva */}
          {areaPath ? <Path d={areaPath} fill="url(#unpoSparkGrad)" /> : null}

          {/* Curva principal */}
          {linePath ? (
            <Path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={compact ? 2.25 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {/* Línea vertical guía del punto seleccionado */}
          {!compact && activeCoord && (
            <Line
              x1={activeCoord.x}
              y1={padTop}
              x2={activeCoord.x}
              y2={height - padBottom}
              stroke={strokeColor}
              strokeWidth={1}
              strokeDasharray="3,3"
              opacity={0.45}
            />
          )}

          {/* Puntos interactivos */}
          {coords.map((pt, idx) => {
            const isActive = idx === activeIdx;
            if (compact && !isActive) return null;
            const tapProps =
              interactive && !compact
                ? Platform.OS === "web"
                  ? ({
                      onClick: () => {
                        setSelectedIdx(idx);
                      },
                      style: { cursor: "pointer" },
                    } as any)
                  : {
                      onPress: () => {
                        hapticSelection();
                        setSelectedIdx(idx);
                      },
                    }
                : {};

            return (
              <Circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={isActive ? (compact ? 4 : 5.5) : 3.2}
                fill={isActive ? strokeColor : colors.surface[800]}
                stroke={strokeColor}
                strokeWidth={isActive ? 2.5 : 1.75}
                {...tapProps}
              />
            );
          })}
        </Svg>
      </View>

      {/* Selector táctil de etiquetas en eje X */}
      {showLabels && !compact && data.length > 1 && (
        <View className="flex-row items-center justify-between mt-1 px-1">
          {data.map((d, idx) => {
            const isActive = idx === activeIdx;
            // Si hay más de 7 puntos, mostrar solo los extremos y algunos intermedios o todos compactos
            const showText =
              data.length <= 7 ||
              idx === 0 ||
              idx === data.length - 1 ||
              idx === activeIdx ||
              idx % Math.ceil(data.length / 5) === 0;
            return (
              <Pressable
                key={`${d.label}-${idx}`}
                onPress={() => {
                  if (!interactive) return;
                  hapticSelection();
                  setSelectedIdx(idx);
                }}
                hitSlop={6}
                className="items-center px-1 py-0.5 rounded-md"
              >
                <Typography
                  className={`text-[10px] ${
                    isActive
                      ? "font-bold text-primary-600"
                      : "font-medium text-text-muted"
                  }`}
                >
                  {showText ? d.label : "·"}
                </Typography>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
