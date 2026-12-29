import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export interface NativeFinancialNotificationEvent {
  id: string;
  notificationKey: string;
  packageName: string;
  title: string;
  text: string;
  subText?: string;
  postTime: number;
  contentHash: string;
  isGroup?: boolean;
}

interface UnpoNotificationListenerNativeModule {
  isSupported(): boolean;
  isPermissionGranted(): boolean;
  isServiceConnected(): boolean;
  openPermissionSettings(): boolean;
  requestRebind(): boolean;
  setAllowedPackages(packages: string[]): boolean;
  getAllowedPackages(): string[];
  getInstalledPackages(candidatePackages: string[]): Promise<string[]>;
  getPendingNotifications(): Promise<NativeFinancialNotificationEvent[]>;
  acknowledgeNotifications(ids: string[]): Promise<boolean>;
  clearStoredNotifications(): Promise<boolean>;
  addListener(
    eventName: "onFinancialNotification",
    listener: (event: NativeFinancialNotificationEvent) => void,
  ): { remove: () => void };
}

const nativeModule: UnpoNotificationListenerNativeModule | null =
  Platform.OS === "android"
    ? requireOptionalNativeModule<UnpoNotificationListenerNativeModule>(
        "UnpoNotificationListener",
      )
    : null;

/**
 * Puente seguro multiplataforma para el lector nativo de notificaciones Android.
 * En iOS, Web o Expo Go (sin dev build nativo) expone stubs seguros sin lanzar excepciones.
 */
export const UnpoNotificationListener = {
  /** True solo en Android con el módulo nativo compilado (EAS Build / dev build). */
  isNativeAvailable(): boolean {
    return Platform.OS === "android" && nativeModule !== null;
  },

  isSupported(): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.isSupported());
    } catch {
      return false;
    }
  },

  isPermissionGranted(): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.isPermissionGranted());
    } catch {
      return false;
    }
  },

  isServiceConnected(): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.isServiceConnected());
    } catch {
      return false;
    }
  },

  openPermissionSettings(): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.openPermissionSettings());
    } catch {
      return false;
    }
  },

  requestRebind(): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.requestRebind());
    } catch {
      return false;
    }
  },

  setAllowedPackages(packages: string[]): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.setAllowedPackages(packages));
    } catch {
      return false;
    }
  },

  getAllowedPackages(): string[] {
    if (!nativeModule) return [];
    try {
      return nativeModule.getAllowedPackages() ?? [];
    } catch {
      return [];
    }
  },

  async getInstalledPackages(candidatePackages: string[]): Promise<string[]> {
    if (!nativeModule) return [];
    try {
      return (await nativeModule.getInstalledPackages(candidatePackages)) ?? [];
    } catch {
      return [];
    }
  },

  async getPendingNotifications(): Promise<NativeFinancialNotificationEvent[]> {
    if (!nativeModule) return [];
    try {
      return (await nativeModule.getPendingNotifications()) ?? [];
    } catch {
      return [];
    }
  },

  async acknowledgeNotifications(ids: string[]): Promise<boolean> {
    if (!nativeModule || ids.length === 0) return false;
    try {
      return Boolean(await nativeModule.acknowledgeNotifications(ids));
    } catch {
      return false;
    }
  },

  async clearStoredNotifications(): Promise<boolean> {
    if (!nativeModule) return false;
    try {
      return Boolean(await nativeModule.clearStoredNotifications());
    } catch {
      return false;
    }
  },

  addNotificationListener(
    listener: (event: NativeFinancialNotificationEvent) => void,
  ): { remove: () => void } {
    if (!nativeModule) {
      return { remove: () => {} };
    }
    try {
      return nativeModule.addListener("onFinancialNotification", listener);
    } catch {
      return { remove: () => {} };
    }
  },
};
