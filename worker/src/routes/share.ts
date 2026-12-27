import { error, success } from "../lib/response";
import { sanitizeIdentifier, parseSafeJsonBody } from "../lib/sanitize";
import { generateShareInviteCode } from "../lib/formatters";
import {
  verifyAccountOwnership,
  verifyGoalOwnership,
  logSharedAudit,
} from "../lib/rls";
import type { Env, AuthenticatedUser } from "../types";

export async function handleShare(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId, displayName: userDisplayName } = user;

  // ─── GET /share/audit?resourceType=account|goal&resourceId=... ──────────
  if (path === "/share/audit" && method === "GET") {
    const resourceType =
      url.searchParams.get("resourceType") === "goal" ? "goal" : "account";
    const resourceId = sanitizeIdentifier(url.searchParams.get("resourceId"));
    if (!resourceId) return error("ID de recurso inválido", 400);

    const hasAccess =
      resourceType === "goal"
        ? await verifyGoalOwnership(env.DB, resourceId, userId)
        : await verifyAccountOwnership(env.DB, resourceId, userId);

    if (!hasAccess) return error("Acceso denegado", 403);

    const rows = (
      await env.DB.prepare(
        `SELECT * FROM shared_audit_logs
         WHERE resource_type = ? AND resource_id = ?
         ORDER BY created_at DESC LIMIT 50`,
      )
        .bind(resourceType, resourceId)
        .all()
    ).results as any[];

    return success(
      rows.map((r) => ({
        id: r.id,
        resourceType: r.resource_type,
        resourceId: r.resource_id,
        userId: r.user_id,
        userName: r.user_name,
        action: r.action,
        detail: r.detail,
        createdAt: r.created_at,
      })),
    );
  }

  // ─── POST /share/invite (Generar código UNPO-XXXX de un solo uso) ───────
  if (path === "/share/invite" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const resourceType =
      body.resourceType === "goal" ? "goal" : "account";
    const resourceId = sanitizeIdentifier(body.resourceId);
    const inviteRole = body.role === "viewer" ? "viewer" : "editor";
    if (!resourceId) return error("ID de recurso inválido", 400);

    const tableName =
      resourceType === "goal" ? "savings_goals" : "accounts";
    const resourceRow = await env.DB.prepare(
      `SELECT id, name, user_id FROM ${tableName} WHERE id = ? AND user_id = ?`,
    )
      .bind(resourceId, userId)
      .first();

    if (!resourceRow) {
      return error(
        "Solo el propietario puede generar códigos de invitación",
        403,
      );
    }

    // Limpiar invitaciones vencidas
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      "DELETE FROM share_invites WHERE resource_type = ? AND resource_id = ? AND expires_at <= ?",
    )
      .bind(resourceType, resourceId, nowIso)
      .run();

    const expiresAt = new Date(
      Date.now() + 24 * 60 * 60 * 1000,
    ).toISOString();

    let code = "";
    let inserted = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      code = generateShareInviteCode();
      try {
        await env.DB.prepare(
          `INSERT INTO share_invites (code, resource_type, resource_id, owner_id, owner_name, role, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            code,
            resourceType,
            resourceId,
            userId,
            userDisplayName,
            inviteRole,
            expiresAt,
          )
          .run();
        inserted = true;
        break;
      } catch {
        // Colisión de código único: reintentar con nuevo código aleatorio
      }
    }
    if (!inserted) {
      return error("No se pudo generar un código único. Intenta nuevamente.", 500);
    }

    await logSharedAudit(env.DB, {
      resourceType,
      resourceId,
      userId,
      userName: userDisplayName,
      action: "create_invite",
      detail: `Generó código de invitación (${inviteRole === "viewer" ? "Solo lectura" : "Editor"})`,
    });

    return success(
      {
        code,
        resourceType,
        resourceId,
        role: inviteRole,
        expiresAt,
      },
      201,
    );
  }

  // ─── POST /share/join (Consumir código de un solo uso) ─────────────────
  if (path === "/share/join" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const rawCode = String(parsed.data?.code || "")
      .trim()
      .toUpperCase();
    const cleanCode = rawCode.replace(/[^A-Z0-9-]/g, "").slice(0, 12);
    if (!cleanCode) {
      return error("Ingresa un código de invitación válido", 400);
    }

    const normalizedCode = cleanCode.startsWith("UNPO-")
      ? cleanCode
      : cleanCode.length === 4 || cleanCode.length === 6
        ? `UNPO-${cleanCode}`
        : cleanCode;

    const invite = await env.DB.prepare(
      "SELECT * FROM share_invites WHERE code = ? LIMIT 1",
    )
      .bind(normalizedCode)
      .first();

    if (!invite) {
      return error("El código de invitación no existe o ya fue utilizado", 404);
    }

    const nowIso = new Date().toISOString();
    if (String(invite.expires_at) <= nowIso) {
      await env.DB.prepare("DELETE FROM share_invites WHERE code = ?")
        .bind(normalizedCode)
        .run();
      return error(
        "El código de invitación ha expirado. Pídele uno nuevo al propietario.",
        410,
      );
    }

    const resourceType =
      invite.resource_type === "goal" ? "goal" : "account";
    const resourceId = String(invite.resource_id);
    const ownerId = String(invite.owner_id);
    const ownerName = String(invite.owner_name || "Propietario");
    const memberRole = invite.role === "viewer" ? "viewer" : "editor";

    if (ownerId === userId) {
      return error("Ya eres el propietario de este recurso", 400);
    }

    const tableName =
      resourceType === "goal" ? "savings_goals" : "accounts";
    const resourceRow = await env.DB.prepare(
      `SELECT id, name FROM ${tableName} WHERE id = ?`,
    )
      .bind(resourceId)
      .first();

    if (!resourceRow) {
      await env.DB.prepare("DELETE FROM share_invites WHERE code = ?")
        .bind(normalizedCode)
        .run();
      return error("La cuenta o meta compartida ya no existe", 404);
    }

    // Consumo atómico del código de un solo uso (evita race condition TOCTOU entre 2 usuarios concurrentes)
    const consumeRes = await env.DB.prepare(
      "DELETE FROM share_invites WHERE code = ? AND expires_at > ?",
    )
      .bind(normalizedCode, nowIso)
      .run();

    if (!consumeRes.meta || Number(consumeRes.meta.changes || 0) === 0) {
      return error(
        "El código de invitación ya fue utilizado o expiró",
        409,
      );
    }

    const ownerMemberId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const editorMemberId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO shared_members (id, resource_type, resource_id, owner_id, user_id, display_name, role)
         VALUES (?, ?, ?, ?, ?, ?, 'owner')
         ON CONFLICT(resource_type, resource_id, user_id) DO UPDATE SET
           display_name = excluded.display_name,
           role = 'owner'`,
      ).bind(
        ownerMemberId,
        resourceType,
        resourceId,
        ownerId,
        ownerId,
        ownerName,
      ),
      env.DB.prepare(
        `INSERT INTO shared_members (id, resource_type, resource_id, owner_id, user_id, display_name, role)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(resource_type, resource_id, user_id) DO UPDATE SET
           display_name = excluded.display_name,
           role = excluded.role`,
      ).bind(
        editorMemberId,
        resourceType,
        resourceId,
        ownerId,
        userId,
        userDisplayName,
        memberRole,
      ),
    ]);

    await logSharedAudit(env.DB, {
      resourceType,
      resourceId,
      userId,
      userName: userDisplayName,
      action: "member_joined",
      detail: `${userDisplayName} se unió con código ${normalizedCode} (${memberRole})`,
    });

    return success({
      resourceType,
      resourceId,
      resourceName: String(resourceRow.name),
      role: memberRole,
    });
  }

  // ─── POST /share/leave (Revocación inmediata + invalidación de códigos) ─
  if (path === "/share/leave" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const resourceType =
      body.resourceType === "goal" ? "goal" : "account";
    const resourceId = sanitizeIdentifier(body.resourceId);
    const targetUserId = body.targetUserId
      ? String(body.targetUserId).trim()
      : userId;

    if (!resourceId) return error("ID de recurso inválido", 400);

    if (targetUserId !== userId) {
      const tableName =
        resourceType === "goal" ? "savings_goals" : "accounts";
      const isOwner = await env.DB.prepare(
        `SELECT id FROM ${tableName} WHERE id = ? AND user_id = ?`,
      )
        .bind(resourceId, userId)
        .first();
      if (!isOwner) {
        return error("Solo el propietario puede quitar miembros", 403);
      }
    } else {
      // Verificar que el usuario sea realmente miembro (no propietario) antes de permitir abandonar o borrar invitaciones
      const membership = await env.DB.prepare(
        `SELECT id FROM shared_members
         WHERE resource_type = ? AND resource_id = ? AND user_id = ? AND role != 'owner'
         LIMIT 1`,
      )
        .bind(resourceType, resourceId, userId)
        .first();
      if (!membership) {
        return error("No eres miembro de este recurso compartido", 403);
      }
    }

    // Revocar membresía e invalidar cualquier código de invitación activo del recurso para impedir reingreso
    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM shared_members WHERE resource_type = ? AND resource_id = ? AND user_id = ? AND role != 'owner'",
      ).bind(resourceType, resourceId, targetUserId),
      env.DB.prepare(
        "DELETE FROM share_invites WHERE resource_type = ? AND resource_id = ?",
      ).bind(resourceType, resourceId),
    ]);

    await logSharedAudit(env.DB, {
      resourceType,
      resourceId,
      userId,
      userName: userDisplayName,
      action: targetUserId === userId ? "member_left" : "member_revoked",
      detail:
        targetUserId === userId
          ? `${userDisplayName} abandonó el recurso compartido`
          : `${userDisplayName} revocó el acceso del miembro ${targetUserId}`,
    });

    const remainingMembers = await env.DB.prepare(
      "SELECT COUNT(*) as count FROM shared_members WHERE resource_type = ? AND resource_id = ? AND role != 'owner'",
    )
      .bind(resourceType, resourceId)
      .first();

    if (!remainingMembers || Number(remainingMembers.count || 0) === 0) {
      await env.DB.prepare(
        "DELETE FROM shared_members WHERE resource_type = ? AND resource_id = ?",
      )
        .bind(resourceType, resourceId)
        .run();
    }

    return success(null);
  }

  return error("Ruta no encontrada", 404);
}
