import { useEffect } from "react";
import { View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useAppTheme } from "@/theme/useAppTheme";
import { Card } from "./Card";

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function Skeleton({
  width = "100%",
  height = 14,
  borderRadius = 8,
  style,
}: SkeletonProps) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.55);

  useEffect(() => {
    if (reducedMotion) {
      opacity.set(0.65);
      return;
    }
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 750, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          borderCurve: "continuous",
          backgroundColor: colors.surface[700],
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function SkeletonRow() {
  return (
    <View className="flex-row items-center gap-3 py-2.5">
      <Skeleton width={40} height={40} borderRadius={12} />
      <View className="flex-1 gap-2">
        <Skeleton width="58%" height={13} />
        <Skeleton width="34%" height={11} />
      </View>
      <View className="items-end gap-2">
        <Skeleton width={76} height={14} />
        <Skeleton width={48} height={10} />
      </View>
    </View>
  );
}

export function SkeletonCard({ rows = 2 }: { rows?: number }) {
  return (
    <Card className="gap-3">
      <View className="flex-row items-center justify-between">
        <Skeleton width="38%" height={12} />
        <Skeleton width={64} height={20} borderRadius={999} />
      </View>
      <Skeleton width="56%" height={28} borderRadius={10} />
      {rows > 0 && (
        <View className="gap-2 pt-1">
          {Array.from({ length: rows }).map((_, i) => (
            <SkeletonRow key={i} />
          ))}
        </View>
      )}
    </Card>
  );
}

export function DashboardSkeleton() {
  return (
    <View className="gap-4 px-5 pt-2">
      <Card padding="lg" className="gap-4">
        <View className="flex-row items-center justify-between">
          <Skeleton width={110} height={12} />
          <Skeleton width={56} height={24} borderRadius={999} />
        </View>
        <Skeleton width="68%" height={36} borderRadius={12} />
        <View className="flex-row gap-2.5 pt-2">
          <Skeleton width="31%" height={54} borderRadius={14} />
          <Skeleton width="31%" height={54} borderRadius={14} />
          <Skeleton width="31%" height={54} borderRadius={14} />
        </View>
      </Card>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Card padding="sm" className="gap-2">
            <Skeleton width={70} height={11} />
            <Skeleton width="80%" height={20} />
          </Card>
        </View>
        <View className="flex-1">
          <Card padding="sm" className="gap-2">
            <Skeleton width={70} height={11} />
            <Skeleton width="80%" height={20} />
          </Card>
        </View>
      </View>
      <SkeletonCard rows={3} />
    </View>
  );
}

export function ListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View className="gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} padding="sm">
          <SkeletonRow />
        </Card>
      ))}
    </View>
  );
}
