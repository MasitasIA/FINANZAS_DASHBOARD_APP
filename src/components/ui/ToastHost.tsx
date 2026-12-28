import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";
import { useToastStore, type ToastType } from "@/store/toast.store";
import { Typography } from "./Typography";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const ICON_MAP: Record<ToastType, keyof typeof MaterialCommunityIcons.glyphMap> = {
  success: "check-circle",
  error: "alert-circle",
  warning: "alert",
  info: "information",
};

export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const dismiss = useToastStore((s) => s.dismiss);
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const translateY = useSharedValue(-24);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (toast) {
      if (reducedMotion) {
        translateY.set(0);
        opacity.set(withTiming(1, { duration: 150 }));
      } else {
        translateY.set(-20);
        opacity.set(0);
        translateY.set(withTiming(0, { duration: 240, easing: EASE_OUT }));
        opacity.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
      }
    }
  }, [toast, opacity, translateY, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
    opacity: opacity.get(),
  }));

  if (!toast) return null;

  const accentColor =
    toast.type === "success"
      ? colors.success[500]
      : toast.type === "error"
        ? colors.danger[500]
        : toast.type === "warning"
          ? colors.warning[500]
          : colors.info[500];

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: Math.max(insets.top + 8, 16),
        left: 16,
        right: 16,
        zIndex: 999,
        alignItems: "center",
      }}
    >
      <Animated.View style={[animatedStyle, { width: "100%", maxWidth: 420 }]}>
        <Pressable
          onPress={dismiss}
          accessibilityRole="alert"
          className="flex-row items-center gap-3 px-4 py-3 rounded-[16px] bg-surface-800 border border-surface-600"
          style={[{ borderCurve: "continuous" }, getElevation("floating", isDark)]}
        >
          <View
            className="w-8 h-8 rounded-full items-center justify-center shrink-0"
            style={{ backgroundColor: `${accentColor}1F` }}
          >
            <MaterialCommunityIcons
              name={ICON_MAP[toast.type]}
              size={18}
              color={accentColor}
            />
          </View>
          <View className="flex-1 min-w-0">
            <Typography className="text-[13px] font-semibold text-text-primary" numberOfLines={2}>
              {toast.title}
            </Typography>
            {toast.message ? (
              <Typography variant="caption" muted className="text-[11px] mt-0.5" numberOfLines={2}>
                {toast.message}
              </Typography>
            ) : null}
          </View>
          <MaterialCommunityIcons
            name="close"
            size={16}
            color={colors.text.muted}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
}
