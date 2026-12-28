import React from "react";
import { View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button } from "./Button";
import { Typography } from "./Typography";
import { ListSkeleton } from "./Skeleton";
import { useAppTheme } from "@/theme/useAppTheme";
import type { IconName } from "@/types";

interface LoadingStateProps {
  message?: string;
  /** Muestra tarjetas skeleton en lugar de spinner simple. */
  skeletonCount?: number;
}

export function LoadingState({ message, skeletonCount = 3 }: LoadingStateProps) {
  return (
    <View
      className="flex-1 py-4 px-1 gap-3"
      accessibilityRole="progressbar"
      accessibilityLabel={message || "Cargando datos"}
    >
      <ListSkeleton count={skeletonCount} />
      {message && (
        <Typography variant="caption" muted className="text-center mt-1">
          {message}
        </Typography>
      )}
    </View>
  );
}

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "No se pudieron cargar los datos",
  description = "Verifica tu conexión e intenta nuevamente.",
  onRetry,
}: ErrorStateProps) {
  const { colors } = useAppTheme();
  return (
    <View
      className="items-center justify-center px-6 py-12 gap-3"
      accessibilityRole="alert"
    >
      <View
        className="w-14 h-14 rounded-[18px] bg-danger-500/12 border border-danger-500/20 items-center justify-center"
        style={{ borderCurve: "continuous" }}
      >
        <MaterialCommunityIcons
          name="alert-circle-outline"
          size={26}
          color={colors.danger[500]}
        />
      </View>
      <Typography variant="h3" className="text-center">
        {title}
      </Typography>
      <Typography variant="caption" muted className="text-center max-w-xs leading-5">
        {description}
      </Typography>
      {onRetry && (
        <View className="mt-1">
          <Button
            title="Reintentar"
            size="sm"
            variant="secondary"
            icon={
              <MaterialCommunityIcons
                name="refresh"
                size={15}
                color={colors.text.primary}
              />
            }
            onPress={onRetry}
          />
        </View>
      )}
    </View>
  );
}

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = "inbox-outline",
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { colors } = useAppTheme();
  return (
    <View className="items-center justify-center px-6 py-12 gap-2.5">
      <View
        className="w-14 h-14 rounded-[18px] bg-surface-700/90 border border-surface-600/60 items-center justify-center"
        style={{ borderCurve: "continuous" }}
      >
        <MaterialCommunityIcons
          name={icon}
          size={25}
          color={colors.text.muted}
        />
      </View>
      <Typography variant="h3" className="text-center mt-1">
        {title}
      </Typography>
      {description && (
        <Typography variant="caption" muted className="text-center max-w-xs leading-5">
          {description}
        </Typography>
      )}
      {actionLabel && onAction && (
        <View className="mt-2">
          <Button title={actionLabel} size="sm" onPress={onAction} />
        </View>
      )}
    </View>
  );
}
