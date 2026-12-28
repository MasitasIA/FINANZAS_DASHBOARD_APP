import { useEffect } from "react";
import { View, type ViewStyle, type StyleProp } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useAppTheme } from "@/theme/useAppTheme";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface AnimatedProgressBarProps {
  /** Porcentaje entre 0 y 100. */
  progress: number;
  /** Color de relleno (por defecto primary[500]). */
  color?: string;
  /** Color de pista (por defecto surface[700]). */
  trackColor?: string;
  height?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function AnimatedProgressBar({
  progress,
  color,
  trackColor,
  height = 7,
  className = "",
  style,
}: AnimatedProgressBarProps) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const clamped = Math.min(Math.max(progress, 0), 100);
  const widthPct = useSharedValue(reducedMotion ? clamped : 0);

  useEffect(() => {
    if (reducedMotion) {
      widthPct.set(clamped);
    } else {
      widthPct.set(withTiming(clamped, { duration: 420, easing: EASE_OUT }));
    }
  }, [clamped, widthPct, reducedMotion]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthPct.get()}%`,
  }));

  return (
    <View
      className={`w-full rounded-full overflow-hidden ${className}`}
      style={[
        {
          height,
          backgroundColor: trackColor ?? colors.surface[700],
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            borderRadius: 999,
            backgroundColor: color ?? colors.primary[500],
          },
          fillStyle,
        ]}
      />
    </View>
  );
}
