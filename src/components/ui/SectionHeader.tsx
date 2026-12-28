import { Pressable, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { hapticSelection } from "@/lib/haptics";
import { Typography } from "./Typography";

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  rightElement?: React.ReactNode;
  className?: string;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  rightElement,
  className = "",
}: SectionHeaderProps) {
  const { colors } = useAppTheme();

  return (
    <View className={`flex-row items-center justify-between gap-2 ${className}`}>
      <View className="flex-1 min-w-0">
        <Typography variant="h2" className="text-[17px]">
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="caption" muted className="mt-0.5">
            {subtitle}
          </Typography>
        ) : null}
      </View>

      {rightElement}

      {actionLabel && onAction ? (
        <Pressable
          onPress={() => {
            hapticSelection();
            onAction();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          className="flex-row items-center gap-0.5 px-2.5 py-1.5 rounded-full bg-surface-700/80 active:opacity-70"
        >
          <Typography className="text-xs font-semibold text-primary-600">
            {actionLabel}
          </Typography>
          <MaterialCommunityIcons
            name="chevron-right"
            size={15}
            color={colors.primary[600]}
          />
        </Pressable>
      ) : null}
    </View>
  );
}
