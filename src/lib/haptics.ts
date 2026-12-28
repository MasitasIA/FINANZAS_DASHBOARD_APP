import { Platform } from "react-native";

type HapticsModule = typeof import("expo-haptics");

let hapticsMod: HapticsModule | null = null;
if (Platform.OS !== "web") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    hapticsMod = require("expo-haptics") as HapticsModule;
  } catch {
    hapticsMod = null;
  }
}

/** Tick sutil para selectores, chips, tabs o pasos de control segmentado. */
export function hapticSelection(): void {
  if (!hapticsMod) return;
  hapticsMod.selectionAsync().catch(() => {});
}

/** Impacto ligero al presionar botones primarios, tarjetas o confirmar gestos. */
export function hapticLight(): void {
  if (!hapticsMod) return;
  hapticsMod
    .impactAsync(hapticsMod.ImpactFeedbackStyle.Light)
    .catch(() => {});
}

/** Impacto medio para acciones destructivas o cambios significativos. */
export function hapticMedium(): void {
  if (!hapticsMod) return;
  hapticsMod
    .impactAsync(hapticsMod.ImpactFeedbackStyle.Medium)
    .catch(() => {});
}

/** Notificación de éxito al guardar operaciones o completar metas. */
export function hapticSuccess(): void {
  if (!hapticsMod) return;
  hapticsMod
    .notificationAsync(hapticsMod.NotificationFeedbackType.Success)
    .catch(() => {});
}

/** Notificación de error para validaciones o fallos de red. */
export function hapticError(): void {
  if (!hapticsMod) return;
  hapticsMod
    .notificationAsync(hapticsMod.NotificationFeedbackType.Error)
    .catch(() => {});
}

/** Notificación de advertencia. */
export function hapticWarning(): void {
  if (!hapticsMod) return;
  hapticsMod
    .notificationAsync(hapticsMod.NotificationFeedbackType.Warning)
    .catch(() => {});
}
