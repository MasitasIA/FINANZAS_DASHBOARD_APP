import { json, error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeIdentifier,
  sanitizeColor,
  sanitizeIcon,
  parseSafeJsonBody,
} from "../lib/sanitize";
import { toCamelCaseCategory } from "../lib/formatters";
import type { Env, AuthenticatedUser } from "../types";

export async function handleCategories(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  // GET /categories?type=expense|income|transfer
  if (path === "/categories" && method === "GET") {
    const typeParam = url.searchParams.get("type");
    const validCatTypes = ["income", "expense", "transfer"];
    const type =
      typeParam && validCatTypes.includes(typeParam) ? typeParam : null;

    const query = type
      ? `SELECT * FROM categories
         WHERE type = ? AND id != 'cat-balance-adjustment' AND (user_id IS NULL OR user_id = ?)
         ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END, is_default DESC, rowid ASC`
      : `SELECT * FROM categories
         WHERE id != 'cat-balance-adjustment' AND (user_id IS NULL OR user_id = ?)
         ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END, is_default DESC, rowid ASC`;

    const stmt = env.DB.prepare(query);
    const rows = type
      ? await stmt.bind(type, userId, userId).all()
      : await stmt.bind(userId, userId).all();
    const data = (rows.results || []).map(toCamelCaseCategory);
    return json({
      data,
      total: data.length,
      page: 1,
      pageSize: data.length,
      hasNextPage: false,
    });
  }

  // POST /categories (Crear categoría personalizada del usuario)
  if (path === "/categories" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const name = sanitizeText(body.name, 48);
    if (!name) return error("El nombre de la categoría es obligatorio", 400);

    const type =
      body.type === "income" || body.type === "expense" ? body.type : "expense";
    const icon = sanitizeIcon(
      body.icon,
      type === "income" ? "cash-plus" : "tag-outline",
    );
    const color = sanitizeColor(
      body.color,
      type === "income" ? "#17b26a" : "#e23d28",
    );

    const id = `cat-u-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

    await env.DB.prepare(
      `INSERT INTO categories (id, user_id, name, icon, color, type, is_default)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
    )
      .bind(id, userId, name, icon, color, type)
      .run();

    const created = await env.DB.prepare(
      "SELECT * FROM categories WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();

    return success(toCamelCaseCategory(created), 201);
  }

  // PATCH/PUT /categories/:id (Editar categoría personalizada del usuario)
  if (
    path.startsWith("/categories/") &&
    (method === "PATCH" || method === "PUT")
  ) {
    const id = sanitizeIdentifier(path.split("/")[2]);
    if (!id) return error("ID de categoría inválido", 400);

    const existing = await env.DB.prepare(
      "SELECT * FROM categories WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();

    if (!existing) {
      return error(
        "Categoría personalizada no encontrada o no editable",
        404,
      );
    }

    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const name =
      body.name !== undefined
        ? sanitizeText(body.name, 48)
        : String(existing.name);
    if (!name) return error("El nombre no puede estar vacío", 400);

    const icon =
      body.icon !== undefined
        ? sanitizeIcon(body.icon, String(existing.icon))
        : String(existing.icon);
    const color =
      body.color !== undefined
        ? sanitizeColor(body.color, String(existing.color))
        : String(existing.color);
    const type =
      body.type === "income" || body.type === "expense"
        ? body.type
        : String(existing.type);

    await env.DB.prepare(
      `UPDATE categories SET name = ?, icon = ?, color = ?, type = ?
       WHERE id = ? AND user_id = ?`,
    )
      .bind(name, icon, color, type, id, userId)
      .run();

    const updated = await env.DB.prepare(
      "SELECT * FROM categories WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();

    return success(toCamelCaseCategory(updated));
  }

  // DELETE /categories/:id (Eliminar categoría personalizada del usuario)
  if (path.startsWith("/categories/") && method === "DELETE") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    if (!id) return error("ID de categoría inválido", 400);

    const existing = await env.DB.prepare(
      "SELECT * FROM categories WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();

    if (!existing) {
      return error(
        "Categoría personalizada no encontrada o no se puede eliminar",
        404,
      );
    }

    const fallbackCategoryId =
      existing.type === "income" ? "cat-other-inc" : "cat-other-exp";

    // Guardar snapshot histórico (nombre, icono y color original) en las transacciones antes de reasignar a 'Otros'
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE transactions
         SET category_name_snapshot  = COALESCE(category_name_snapshot, ?),
             category_icon_snapshot  = COALESCE(category_icon_snapshot, ?),
             category_color_snapshot = COALESCE(category_color_snapshot, ?),
             category_id             = ?
         WHERE category_id = ? AND user_id = ?`,
      ).bind(
        String(existing.name),
        String(existing.icon),
        String(existing.color),
        fallbackCategoryId,
        id,
        userId,
      ),
      env.DB.prepare(
        "UPDATE recurring_expenses SET category_id = ? WHERE category_id = ? AND user_id = ?",
      ).bind(fallbackCategoryId, id, userId),
      env.DB.prepare(
        "DELETE FROM budgets WHERE category_id = ? AND user_id = ?",
      ).bind(id, userId),
      env.DB.prepare(
        "DELETE FROM categories WHERE id = ? AND user_id = ?",
      ).bind(id, userId),
    ]);

    return success(null);
  }

  return error("Método no permitido", 405);
}
