import type { ReactNode } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { hapticLight, hapticSelection } from "@/lib/haptics";

interface PressableScaleProps extends Omit<PressableProps, "style"> {
  children: ReactNode;
  /** Escala al presionar (mantenido por compatibilidad; aplica escala táctil NativeWind). */
  scaleTo?: number;
  /** Feedback háptico opcional al presionar. */
  haptic?: "none" | "selection" | "light";
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function PressableScale({
  children,
  scaleTo = 0.975,
  haptic = "none",
  disabled,
  onPress,
  className = "",
  style,
  ...props
}: PressableScaleProps) {
  const scaleClass =
    scaleTo <= 0.95 ? "active:scale-95" : "active:scale-[0.98]";

  return (
    <Pressable
      disabled={disabled}
      onPress={(e) => {
        if (haptic === "selection") hapticSelection();
        else if (haptic === "light") hapticLight();
        onPress?.(e);
      }}
      className={`${scaleClass} active:opacity-85 ${className}`}
      style={style}
      {...props}
    >
      {children}
    </Pressable>
  );
}
