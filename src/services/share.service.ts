import { api } from "@/lib/api";
import type {
  ApiResponse,
  ShareInviteResponse,
  ShareJoinResponse,
  SharedAuditLog,
  SharedResourceType,
} from "@/types";

const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === "true";
const getMock = () => import("@/lib/mock/handlers");

export const shareService = {
  createInvite: async (
    resourceType: SharedResourceType,
    resourceId: string,
    role: "editor" | "viewer" = "editor",
  ): Promise<ApiResponse<ShareInviteResponse>> => {
    if (USE_MOCK)
      return (await getMock()).mockShareHandlers.createInvite(
        resourceType,
        resourceId,
        role,
      );
    return api.post<ApiResponse<ShareInviteResponse>>("/share/invite", {
      resourceType,
      resourceId,
      role,
    });
  },

  join: async (code: string): Promise<ApiResponse<ShareJoinResponse>> => {
    if (USE_MOCK) return (await getMock()).mockShareHandlers.join(code);
    return api.post<ApiResponse<ShareJoinResponse>>("/share/join", { code });
  },

  leave: async (
    resourceType: SharedResourceType,
    resourceId: string,
    targetUserId?: string,
  ): Promise<ApiResponse<null>> => {
    if (USE_MOCK)
      return (await getMock()).mockShareHandlers.leave(
        resourceType,
        resourceId,
        targetUserId,
      );
    return api.post<ApiResponse<null>>("/share/leave", {
      resourceType,
      resourceId,
      targetUserId,
    });
  },

  getAuditLogs: async (
    resourceType: SharedResourceType,
    resourceId: string,
  ): Promise<ApiResponse<SharedAuditLog[]>> => {
    if (USE_MOCK)
      return (await getMock()).mockShareHandlers.getAuditLogs(
        resourceType,
        resourceId,
      );
    const params = new URLSearchParams({ resourceType, resourceId });
    return api.get<ApiResponse<SharedAuditLog[]>>(
      `/share/audit?${params.toString()}`,
    );
  },
};

