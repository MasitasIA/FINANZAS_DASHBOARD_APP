import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import {
  SUPPORTED_FINANCIAL_APPS,
  getAllFinancialApps,
} from "@/automation/registry";
import type {
  AutomationAppConfig,
  DetectedNotificationRecord,
  FinancialAppDefinition,
  FinancialAppId,
  MerchantCategoryRule,
} from "@/automation/types";

const MAX_RECORDS = 250;

function storageKeyForUser(userId: string): string {
  return `unpo_automation_v1_${userId}`;
}

function buildDefaultAppConfigs(): Record<string, AutomationAppConfig> {
  const map: Record<string, AutomationAppConfig> = {};
  for (const app of SUPPORTED_FINANCIAL_APPS) {
    map[app.id] = {
      appId: app.id,
      authorized: false, // Privacidad por defecto: el usuario elige qué apps habilitar
      mode: "confirm",
      defaultAccountId: null,
      minConfidence: 0.78,
    };
  }
  return map;
}

interface PersistedAutomationData {
  enabled: boolean;
  appConfigs: Record<string, AutomationAppConfig>;
  customApps: FinancialAppDefinition[];
  merchantRules: MerchantCategoryRule[];
  records: DetectedNotificationRecord[];
}

interface AutomationStoreState extends PersistedAutomationData {
  activeUserId: string | null;
  hydrated: boolean;

  hydrateForUser: (userId: string) => Promise<void>;
  resetForLogout: () => void;
  setEnabled: (enabled: boolean) => void;
  setAppConfig: (
    appId: FinancialAppId,
    patch: Partial<AutomationAppConfig>,
  ) => void;
  addCustomApp: (app: FinancialAppDefinition) => void;
  removeCustomApp: (appId: FinancialAppId) => void;
  upsertMerchantRule: (rule: MerchantCategoryRule) => void;
  deleteMerchantRule: (ruleId: string) => void;
  addRecord: (record: DetectedNotificationRecord) => void;
  updateRecord: (
    recordId: string,
    patch: Partial<DetectedNotificationRecord>,
  ) => void;
  clearHistory: () => void;
  getAuthorizedPackages: () => string[];
}

function persistState(userId: string | null, state: PersistedAutomationData) {
  if (!userId) return;
  const payload: PersistedAutomationData = {
    enabled: state.enabled,
    appConfigs: state.appConfigs,
    customApps: state.customApps,
    merchantRules: state.merchantRules,
    records: state.records.slice(0, MAX_RECORDS),
  };
  AsyncStorage.setItem(
    storageKeyForUser(userId),
    JSON.stringify(payload),
  ).catch(() => {});
}

export const useAutomationStore = create<AutomationStoreState>((set, get) => ({
  activeUserId: null,
  hydrated: false,
  enabled: false,
  appConfigs: buildDefaultAppConfigs(),
  customApps: [],
  merchantRules: [],
  records: [],

  hydrateForUser: async (userId: string) => {
    if (!userId) return;
    if (get().activeUserId === userId && get().hydrated) return;

    try {
      const raw = await AsyncStorage.getItem(storageKeyForUser(userId));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedAutomationData>;
        const defaults = buildDefaultAppConfigs();
        set({
          activeUserId: userId,
          hydrated: true,
          enabled: Boolean(parsed.enabled),
          appConfigs: { ...defaults, ...(parsed.appConfigs ?? {}) },
          customApps: Array.isArray(parsed.customApps) ? parsed.customApps : [],
          merchantRules: Array.isArray(parsed.merchantRules)
            ? parsed.merchantRules
            : [],
          records: Array.isArray(parsed.records)
            ? parsed.records.filter((r) => r.userId === userId)
            : [],
        });
        return;
      }
    } catch {
      // Si falla lectura, iniciar limpio
    }

    set({
      activeUserId: userId,
      hydrated: true,
      enabled: false,
      appConfigs: buildDefaultAppConfigs(),
      customApps: [],
      merchantRules: [],
      records: [],
    });
  },

  resetForLogout: () => {
    set({
      activeUserId: null,
      hydrated: false,
      enabled: false,
      appConfigs: buildDefaultAppConfigs(),
      customApps: [],
      merchantRules: [],
      records: [],
    });
  },

  setEnabled: (enabled) => {
    set({ enabled });
    persistState(get().activeUserId, get());
  },

  setAppConfig: (appId, patch) => {
    const prev = get().appConfigs[appId] ?? {
      appId,
      authorized: false,
      mode: "confirm" as const,
      defaultAccountId: null,
      minConfidence: 0.78,
    };
    const nextConfigs = {
      ...get().appConfigs,
      [appId]: { ...prev, ...patch, appId },
    };
    set({ appConfigs: nextConfigs });
    persistState(get().activeUserId, get());
  },

  addCustomApp: (app) => {
    const existing = get().customApps.filter((a) => a.id !== app.id);
    const nextCustom = [...existing, app];
    const nextConfigs = {
      ...get().appConfigs,
      [app.id]: get().appConfigs[app.id] ?? {
        appId: app.id,
        authorized: true,
        mode: "confirm" as const,
        defaultAccountId: null,
        minConfidence: 0.78,
      },
    };
    set({ customApps: nextCustom, appConfigs: nextConfigs });
    persistState(get().activeUserId, get());
  },

  removeCustomApp: (appId) => {
    const nextCustom = get().customApps.filter((a) => a.id !== appId);
    const nextConfigs = { ...get().appConfigs };
    delete nextConfigs[appId];
    set({ customApps: nextCustom, appConfigs: nextConfigs });
    persistState(get().activeUserId, get());
  },

  upsertMerchantRule: (rule) => {
    const current = get().merchantRules;
    const idx = current.findIndex(
      (r) => r.id === rule.id || r.pattern === rule.pattern,
    );
    const next =
      idx >= 0
        ? current.map((r, i) =>
            i === idx
              ? { ...rule, hitCount: (r.hitCount ?? 0) + 1 }
              : r,
          )
        : [rule, ...current];
    set({ merchantRules: next });
    persistState(get().activeUserId, get());
  },

  deleteMerchantRule: (ruleId) => {
    set({
      merchantRules: get().merchantRules.filter((r) => r.id !== ruleId),
    });
    persistState(get().activeUserId, get());
  },

  addRecord: (record) => {
    const current = get().records;
    if (current.some((r) => r.id === record.id)) return;
    set({ records: [record, ...current].slice(0, MAX_RECORDS) });
    persistState(get().activeUserId, get());
  },

  updateRecord: (recordId, patch) => {
    set({
      records: get().records.map((r) =>
        r.id === recordId ? { ...r, ...patch } : r,
      ),
    });
    persistState(get().activeUserId, get());
  },

  clearHistory: () => {
    set({ records: [] });
    persistState(get().activeUserId, get());
  },

  getAuthorizedPackages: () => {
    const { enabled, appConfigs, customApps } = get();
    if (!enabled) return [];
    const allApps = getAllFinancialApps(customApps);
    const pkgs: string[] = [];
    for (const app of allApps) {
      if (appConfigs[app.id]?.authorized) {
        pkgs.push(...app.packageNames);
      }
    }
    return pkgs;
  },
}));
