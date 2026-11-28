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
   * Restaura cuentas, metas, presupuestos, recurrentes y movimientos desde un respaldo JSON
   * evitando duplicar registros que ya existan en la cuenta del usuario.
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
  }> {
    const accountIdMap = new Map<string, string>();
    const goalIdMap = new Map<string, string>();
    let restoredAccounts = 0;
    let restoredGoals = 0;
    let restoredTransactions = 0;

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
          const res = await accountsService.create({
            name: acc.name,
            type: acc.type,
            currency: acc.currency,
            balance: acc.balance,
            color: acc.color,
            icon: acc.icon,
            creditLimit: acc.creditLimit,
            closingDay: acc.closingDay,
            dueDay: acc.dueDay,
          });
          if (res?.data?.id) {
            accountIdMap.set(acc.id, res.data.id);
            restoredAccounts++;
          }
        } catch {
          // Continuar con siguientes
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
          const res = await goalsService.create({
            name: g.name,
            targetAmount: g.targetAmount,
            currentAmount: g.currentAmount,
            currency: g.currency,
            deadline: g.deadline,
            icon: g.icon,
            color: g.color,
            status: g.status,
          });
          if (res?.data?.id) {
            goalIdMap.set(g.id, res.data.id);
            restoredGoals++;
          }
        } catch {
          // Continuar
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

    // 5. Transacciones (solo si la cuenta no existía previamente o el movimiento no está registrado, para no alterar balances ya existentes)
    for (const tx of backup.transactions || []) {
      const alreadyExists = existing.transactions.some(
        (e) =>
          e.id === tx.id ||
          (e.date.slice(0, 10) === tx.date.slice(0, 10) &&
            Math.abs(e.amount - tx.amount) < 0.01 &&
            e.description === tx.description),
      );
      // Si la cuenta ya existía con su saldo actual, evitamos re-aplicar transacciones antiguas sobre ella
      const accountExistedBefore = existing.accounts.some(
        (e) => e.id === tx.accountId,
      );
      if (alreadyExists || accountExistedBefore) continue;

      const mappedAccId =
        tx.accountId === "direct-goal"
          ? "direct-goal"
          : (accountIdMap.get(tx.accountId) ?? tx.accountId);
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
          toAmount: tx.toAmount,
          currency: tx.currency,
          description: tx.description,
          note: tx.note,
          date: tx.date,
          idempotencyKey: `restore-${tx.id}`,
        });
        restoredTransactions++;
      } catch {
        // Continuar
      }
    }

    // 6. Planes de cuotas
    for (const inst of backup.installments || []) {
      const mappedAccId = accountIdMap.get(inst.accountId);
      const accountExistedBefore = existing.accounts.some(
        (e) => e.id === inst.accountId,
      );
      if (!mappedAccId || accountExistedBefore || inst.status !== "active")
        continue;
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

    return { restoredAccounts, restoredGoals, restoredTransactions };
  },
};
