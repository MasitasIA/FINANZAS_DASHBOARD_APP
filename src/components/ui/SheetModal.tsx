import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";
import { hapticLight } from "@/lib/haptics";
import { Typography } from "./Typography";

export interface SheetModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  /** "sheet" (inferior estilo iOS/Revolut) o "dialog" (centrado compacto). */
  presentation?: "sheet" | "dialog";
  scrollable?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function SheetModal({
  visible,
  onClose,
  title,
  subtitle,
  presentation = "sheet",
  scrollable = true,
  children,
  footer,
}: SheetModalProps) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isSheet = presentation === "sheet";

  const handleClose = () => {
    hapticLight();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isSheet ? "slide" : "fade"}
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <Pressable
          onPress={handleClose}
          className={`flex-1 bg-black/55 ${
            isSheet ? "justify-end" : "items-center justify-center px-5"
          }`}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className={`w-full bg-surface-800 border border-surface-600/80 ${
              isSheet
                ? "rounded-t-[28px] max-h-[90%] max-w-xl self-center"
                : "rounded-[24px] max-w-sm"
            }`}
            style={[
              {
                borderCurve: "continuous",
                paddingBottom: isSheet ? Math.max(insets.bottom, 20) : 20,
              },
              getElevation("modal", isDark),
            ]}
          >
            {/* Grab handle en modo sheet */}
            {isSheet && (
              <View className="items-center pt-2.5 pb-1">
                <View className="w-10 h-1 rounded-full bg-surface-500/80" />
              </View>
            )}

            {/* Header */}
            {(title || subtitle) && (
              <View className="flex-row items-center justify-between px-5 pt-3 pb-3.5 border-b border-surface-600/60">
                <View className="flex-1 min-w-0 mr-3">
                  {title && (
                    <Typography variant="h2" className="text-[17px]">
                      {title}
                    </Typography>
                  )}
                  {subtitle && (
                    <Typography variant="caption" muted className="mt-0.5">
                      {subtitle}
                    </Typography>
                  )}
                </View>
                <Pressable
                  onPress={handleClose}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar"
                  className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center active:opacity-70"
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={17}
                    color={colors.text.secondary}
                  />
                </Pressable>
              </View>
            )}

            {/* Body */}
            {scrollable ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: footer ? 12 : 4 }}
              >
                {children}
              </ScrollView>
            ) : (
              <View className="px-5 pt-4">{children}</View>
            )}

            {/* Footer fijo opcional */}
            {footer && (
              <View className="px-5 pt-3 border-t border-surface-600/60">
                {footer}
              </View>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
