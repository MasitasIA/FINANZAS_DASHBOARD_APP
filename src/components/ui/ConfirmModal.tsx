import React from "react";
import { Modal, Pressable, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";
import { Typography } from "./Typography";
import { Button } from "./Button";

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: "primary" | "danger" | "warning";
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  visible,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  confirmVariant = "primary",
  icon,
  iconColor,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { colors, isDark } = useAppTheme();

  const isDanger = confirmVariant === "danger";
  const isWarning = confirmVariant === "warning";

  const defaultIcon = isDanger
    ? "alert-circle-outline"
    : isWarning
      ? "alert-outline"
      : "check-circle-outline";

  const resolvedIcon = icon || defaultIcon;

  const defaultIconBg = isDanger
    ? "bg-danger-500/12"
    : isWarning
      ? "bg-warning-500/12"
      : "bg-primary-600/12";

  const defaultIconColor = isDanger
    ? colors.danger[500]
    : isWarning
      ? colors.warning[500]
      : colors.primary[600];

  const resolvedColor = iconColor || defaultIconColor;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable
        onPress={onCancel}
        className="flex-1 bg-black/55 items-center justify-center p-5"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-sm bg-surface-800 rounded-[24px] p-6 border border-surface-600/80 gap-4"
          style={[{ borderCurve: "continuous" }, getElevation("modal", isDark)]}
        >
          <View className="items-center">
            <View
              className={`w-13 h-13 rounded-[16px] items-center justify-center ${defaultIconBg}`}
              style={{ width: 52, height: 52, borderCurve: "continuous" }}
            >
              <MaterialCommunityIcons
                name={resolvedIcon}
                size={26}
                color={resolvedColor}
              />
            </View>
          </View>

          <View className="gap-1.5 items-center">
            <Typography variant="h2" className="text-center text-[17px]">
              {title}
            </Typography>
            <Typography
              variant="body"
              className="text-center text-[13px] text-text-secondary leading-5"
            >
              {message}
            </Typography>
          </View>

          <View className="flex-row gap-2.5 pt-2">
            <Button
              title={cancelText}
              variant="secondary"
              className="flex-1"
              disabled={loading}
              onPress={onCancel}
            />
            <Button
              title={confirmText}
              variant={isDanger ? "danger" : "primary"}
              className="flex-1"
              loading={loading}
              onPress={onConfirm}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
