import React from "react";
import { ActivityIndicator, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button } from "./Button";
import { Typography } from "./Typography";
import { useAppTheme } from "@/theme/useAppTheme";
import type { IconName } from "@/types";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  const { colors } = useAppTheme();
  return (
    <View
      className="flex-1 items-center justify-center py-12 gap-3"
      accessibilityRole="progressbar"
      accessibilityLabel={message || "Cargando datos"}
    >
      <ActivityIndicator size="large" color={colors.primary[500]} />
      {message && (
        <Typography variant="caption" muted>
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
      <View className="w-14 h-14 rounded-2xl bg-danger-500/15 items-center justify-center">
        <MaterialCommunityIcons
          name="alert-circle-outline"
          size={28}
          color={colors.danger[500]}
        />
      </View>
      <Typography variant="h3" className="text-center">
        {title}
      </Typography>
      <Typography variant="caption" muted className="text-center max-w-xs">
        {description}
      </Typography>
      {onRetry && (
        <Button
          title="Reintentar"
          size="sm"
          variant="secondary"
          onPress={onRetry}
        />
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
      <View className="w-14 h-14 rounded-2xl bg-surface-700 items-center justify-center">
        <MaterialCommunityIcons
          name={icon}
          size={26}
          color={colors.text.muted}
        />
      </View>
      <Typography variant="h3" className="text-center">
        {title}
      </Typography>
      {description && (
        <Typography variant="caption" muted className="text-center max-w-xs">
          {description}
        </Typography>
      )}
      {actionLabel && onAction && (
        <View className="mt-1">
          <Button title={actionLabel} size="sm" onPress={onAction} />
        </View>
      )}
    </View>
  );
}
