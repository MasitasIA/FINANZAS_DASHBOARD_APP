import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { accountsService } from "@/services/accounts.service";
import { budgetsService } from "@/services/budgets.service";
import { goalsService } from "@/services/goals.service";
import { installmentsService } from "@/services/installments.service";
import { recurringExpensesService } from "@/services/recurring.service";
import { transactionsService } from "@/services/transactions.service";
import { getLocalDateString } from "@/utils/formatters";
import type {
  Account,
  Budget,
  Category,
  CreditCardInstallment,
  RecurringExpense,
  SavingsGoal,
  Transaction,
} from "@/types";

export interface AppBackupData {
  version: string;
  exportedAt: string;
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  installments: CreditCardInstallment[];
}

export const backupService = {
  /**
   * Exporta un volcado completo de datos en formato JSON
   */
  async exportJsonBackup(data: AppBackupData): Promise<void> {
    const jsonString = JSON.stringify(data, null, 2);
    const dateStr = getLocalDateString();
    const fileName = `unpo_finanzas_backup_${dateStr}.json`;

    if (Platform.OS === "web") {
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    // Móvil (iOS / Android con Expo FileSystem SDK 58)
    const file = new File(Paths.cache, fileName);
    if (!file.exists) {
      file.create();
    }
    await file.write(jsonString);

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: "application/json",
        dialogTitle: "Guardar copia de seguridad de Finanzas",
        UTI: "public.json",
      });
    }
  },

  /**
   * Exporta transacciones en formato CSV compatible con Excel y Google Sheets
   */
  async exportTransactionsCsv(
    transactions: Transaction[],
    accounts: Account[],
    categories: Category[],
  ): Promise<void> {
    const accMap = new Map(accounts.map((a) => [a.id, a.name]));
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    catMap.set("cat-balance-adjustment", "Ajuste de Saldo");

    const escapeCsv = (str?: string | null) => {
      if (!str) return '""';
      const clean = str.replace(/"/g, '""');
      return `"${clean}"`;
    };

    const header = [
      "Fecha",
      "Cuenta",
      "Categoría",
      "Tipo",
      "Importe",
      "Moneda",
      "Descripción",
      "Nota",
    ].join(",");

    const rows = transactions.map((t) => {
      const accName = accMap.get(t.accountId) ?? t.accountId;
      const catName = catMap.get(t.categoryId) ?? t.categoryId;
      const typeLabel =
        t.type === "expense"
          ? "Gasto"
          : t.type === "income"
            ? "Ingreso"
            : "Transferencia";

      return [
        escapeCsv(t.date),
        escapeCsv(accName),
        escapeCsv(catName),
        escapeCsv(typeLabel),
        t.amount.toFixed(2),
        escapeCsv(t.currency),
        escapeCsv(t.description),
        escapeCsv(t.note),
      ].join(",");
    });

    const csvContent = "\uFEFF" + [header, ...rows].join("\r\n"); // \uFEFF BOM para compatibilidad con Excel
    const dateStr = getLocalDateString();
    const fileName = `unpo_movimientos_${dateStr}.csv`;

    if (Platform.OS === "web") {
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    // Móvil
    const file = new File(Paths.cache, fileName);
    if (!file.exists) {
      file.create();
    }
    await file.write(csvContent);

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/csv",
        dialogTitle: "Exportar transacciones en CSV",
        UTI: "public.comma-separated-values-text",
      });
    }
  },

  /**
   * Permite al usuario seleccionar un archivo JSON de respaldo y valida su estructura
   */
  async pickAndValidateBackupFile(): Promise<AppBackupData | null> {
    if (Platform.OS === "web") {
      return new Promise((resolve, reject) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) {
            resolve(null);
            return;
          }
          try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            if (
              !parsed ||
              typeof parsed !== "object" ||
              !Array.isArray(parsed.accounts)
            ) {
              throw new Error(
                "El archivo no tiene el formato de respaldo de UNPO: Finanzas.",
              );
            }
            resolve(parsed as AppBackupData);
          } catch (err) {
            reject(err);
          }
        };
        input.click();
      });
    }

    // Móvil (DocumentPicker & File)
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/json",
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const file = new File(result.assets[0].uri);
    const content = await file.text();

    const parsed = JSON.parse(content);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.accounts)
    ) {
      throw new Error(
        "El archivo no tiene la estructura de copia de seguridad válida.",
      );
    }

    return parsed as AppBackupData;
  },

  /**
   * Obtiene la totalidad de transacciones paginadas para evitar volcados truncados en backups JSON/CSV.
   */
  async fetchAllTransactions(): Promise<Transaction[]> {
    const all: Transaction[] = [];
    let page = 1;
    const pageSize = 100;
    while (page <= 50) {
      const res = await transactionsService.list({ page, pageSize });
      const batch = res?.data ?? [];
      all.push(...batch);
      if (!res?.hasNextPage || batch.length < pageSize) break;
      page++;
    }
    return all;
  },

  /**
   * Restaura cuentas, metas, presupuestos, recurrentes y movimientos desde un respaldo JSON
   * evitando duplicar registros y preservando los saldos exactos sin doble aplicación de transacciones.
   */
  async restoreJsonBackup(
    backup: AppBackupData,
    existing: {
      accounts: Account[];
      goals: SavingsGoal[];
      budgets: Budget[];
      recurringExpenses: RecurringExpense[];
      transactions: Transaction[];
    },
  ): Promise<{
    restoredAccounts: number;
    restoredGoals: number;
    restoredTransactions: number;
    skippedTransactions: number;
    errors: string[];
  }> {
    const accountIdMap = new Map<string, string>();
    const newlyCreatedAccountOldIds = new Set<string>();
    const goalIdMap = new Map<string, string>();
    const newlyCreatedGoalOldIds = new Set<string>();
    const errors: string[] = [];
    let restoredAccounts = 0;
    let restoredGoals = 0;
    let restoredTransactions = 0;
    let skippedTransactions = 0;

    // Precalcular impacto neto de las transacciones del backup sobre cada cuenta/meta nueva
    // para crear la cuenta con el saldo INICIAL correcto y que al reproducir transacciones
    // el saldo final coincida exactamente con acc.balance (sin doble conteo).
    const txDeltaByOldAccountCents = new Map<string, number>();
    const txDeltaByOldGoalCents = new Map<string, number>();
    for (const tx of backup.transactions || []) {
      const amtCents = Math.round((tx.amountCents ?? tx.amount * 100) || 0);
      const toAmtCents = Math.round(
        (tx.toAmountCents ??
          (tx.toAmount != null ? tx.toAmount * 100 : amtCents)) ||
          0,
      );
      if (tx.accountId && tx.accountId !== "direct-goal") {
        const delta = tx.type === "income" ? amtCents : -amtCents;
        txDeltaByOldAccountCents.set(
          tx.accountId,
          (txDeltaByOldAccountCents.get(tx.accountId) ?? 0) + delta,
        );
      }
      if (tx.type === "transfer" && tx.toAccountId) {
        txDeltaByOldAccountCents.set(
          tx.toAccountId,
          (txDeltaByOldAccountCents.get(tx.toAccountId) ?? 0) + toAmtCents,
        );
      }
      if (tx.goalId) {
        const gDelta =
          tx.type === "income" && tx.categoryId === "cat-savings"
            ? -toAmtCents
            : toAmtCents;
        txDeltaByOldGoalCents.set(
          tx.goalId,
          (txDeltaByOldGoalCents.get(tx.goalId) ?? 0) + gDelta,
        );
      }
    }

    // 1. Cuentas
    for (const acc of backup.accounts || []) {
      const match = existing.accounts.find(
        (e) =>
          e.id === acc.id ||
          (e.name.toLowerCase() === acc.name.toLowerCase() &&
            e.currency === acc.currency &&
            e.type === acc.type),
      );
      if (match) {
        accountIdMap.set(acc.id, match.id);
      } else {
        try {
          const targetCents = Math.round(
            (acc.balanceCents ?? acc.balance * 100) || 0,
          );
          const replayDeltaCents = txDeltaByOldAccountCents.get(acc.id) ?? 0;
          const initialBalanceCents = targetCents - replayDeltaCents;
          const res = await accountsService.create({
            name: acc.name,
            type: acc.type,
            currency: acc.currency,
            balance: initialBalanceCents / 100,
            balanceCents: initialBalanceCents,
            color: acc.color,
            icon: acc.icon,
            creditLimit: acc.creditLimit,
            closingDay: acc.closingDay,
            dueDay: acc.dueDay,
          });
          if (res?.data?.id) {
            accountIdMap.set(acc.id, res.data.id);
            newlyCreatedAccountOldIds.add(acc.id);
            restoredAccounts++;
          }
        } catch (err: any) {
          errors.push(`Cuenta "${acc.name}": ${err?.message || "Error"}`);
        }
      }
    }

    // 2. Metas
    for (const g of backup.goals || []) {
      const match = existing.goals.find(
        (e) =>
          e.id === g.id ||
          (e.name.toLowerCase() === g.name.toLowerCase() &&
            e.currency === g.currency),
      );
      if (match) {
        goalIdMap.set(g.id, match.id);
      } else {
        try {
          const targetGoalCents = Math.round(
            (g.currentAmountCents ?? g.currentAmount * 100) || 0,
          );
          const replayGoalDelta = txDeltaByOldGoalCents.get(g.id) ?? 0;
          const initialGoalCents = Math.max(0, targetGoalCents - replayGoalDelta);
          const res = await goalsService.create({
            name: g.name,
            targetAmount: g.targetAmount,
            currentAmount: initialGoalCents / 100,
            currency: g.currency,
            deadline: g.deadline,
            icon: g.icon,
            color: g.color,
            status: g.status,
          });
          if (res?.data?.id) {
            goalIdMap.set(g.id, res.data.id);
            newlyCreatedGoalOldIds.add(g.id);
            restoredGoals++;
          }
        } catch (err: any) {
          errors.push(`Meta "${g.name}": ${err?.message || "Error"}`);
        }
      }
    }

    // 3. Presupuestos
    for (const b of backup.budgets || []) {
      const exists = existing.budgets.some(
        (e) => e.categoryId === b.categoryId && e.currency === b.currency,
      );
      if (!exists && b.amount > 0) {
        try {
          await budgetsService.set({
            categoryId: b.categoryId,
            currency: b.currency,
            amount: b.amount,
          });
        } catch {
          // Continuar
        }
      }
    }

    // 4. Recurrentes
    for (const r of backup.recurringExpenses || []) {
      const mappedAccId = accountIdMap.get(r.accountId) ?? r.accountId;
      const exists = existing.recurringExpenses.some(
        (e) =>
          e.name.toLowerCase() === r.name.toLowerCase() &&
          e.currency === r.currency,
      );
      if (!exists && mappedAccId) {
        try {
          await recurringExpensesService.create({
            type: r.type,
            name: r.name,
            amount: r.amount,
            currency: r.currency,
            accountId: mappedAccId,
            categoryId: r.categoryId,
            dueDate: r.dueDate,
            dueDay: r.dueDay,
            frequency: r.frequency,
            isVariable: r.isVariable,
            icon: r.icon,
            color: r.color,
            isActive: r.isActive,
          });
        } catch {
          // Continuar
        }
      }
    }

    // 5. Transacciones (solo para cuentas/metas recién creadas en esta restauración para preservar saldos exactos)
    for (const tx of backup.transactions || []) {
      const alreadyExists = existing.transactions.some(
        (e) =>
          e.id === tx.id ||
          (e.date.slice(0, 10) === tx.date.slice(0, 10) &&
            Math.abs(e.amount - tx.amount) < 0.01 &&
            e.description === tx.description),
      );
      const mappedAccId =
        tx.accountId === "direct-goal"
          ? "direct-goal"
          : (accountIdMap.get(tx.accountId) ?? tx.accountId);
      const isNewAccountOrDirectGoal =
        tx.accountId === "direct-goal"
          ? Boolean(tx.goalId && newlyCreatedGoalOldIds.has(tx.goalId))
          : newlyCreatedAccountOldIds.has(tx.accountId);

      if (alreadyExists || !isNewAccountOrDirectGoal) {
        skippedTransactions++;
        continue;
      }

      const mappedToAccId = tx.toAccountId
        ? (accountIdMap.get(tx.toAccountId) ?? tx.toAccountId)
        : undefined;
      const mappedGoalId = tx.goalId
        ? (goalIdMap.get(tx.goalId) ?? tx.goalId)
        : undefined;

      try {
        await transactionsService.create({
          accountId: mappedAccId,
          toAccountId: mappedToAccId,
          goalId: mappedGoalId,
          categoryId: tx.categoryId,
          type: tx.type,
          amount: tx.amount,
          amountCents: tx.amountCents,
          toAmount: tx.toAmount,
          toAmountCents: tx.toAmountCents,
          currency: tx.currency,
          description: tx.description,
          note: tx.note,
          date: tx.date,
          idempotencyKey: `restore-${tx.id}`,
        });
        restoredTransactions++;
      } catch (err: any) {
        errors.push(`Movimiento "${tx.description || tx.id}": ${err?.message || "Error"}`);
      }
    }

    // 6. Planes de cuotas
    for (const inst of backup.installments || []) {
      const mappedAccId = accountIdMap.get(inst.accountId);
      if (
        !mappedAccId ||
        !newlyCreatedAccountOldIds.has(inst.accountId) ||
        inst.status !== "active"
      ) {
        continue;
      }
      try {
        await installmentsService.create({
          accountId: mappedAccId,
          description: inst.description,
          totalAmount: inst.totalAmount,
          cashPrice: inst.cashPrice,
          installmentsCount: inst.installmentsCount,
          firstDueDate: inst.firstDueDate,
        });
      } catch {
        // Continuar
      }
    }

    return {
      restoredAccounts,
      restoredGoals,
      restoredTransactions,
      skippedTransactions,
      errors,
    };
  },
};
