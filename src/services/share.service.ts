import { api } from "@/lib/api";
import type {
  ApiResponse,
  ShareInviteResponse,
  ShareJoinResponse,
  SharedAuditLog,
  SharedResourceType,
} from "@/types";

export const shareService = {
  createInvite: async (
    resourceType: SharedResourceType,
    resourceId: string,
    role: "editor" | "viewer" = "editor",
  ): Promise<ApiResponse<ShareInviteResponse>> => {
    return api.post<ApiResponse<ShareInviteResponse>>("/share/invite", {
      resourceType,
      resourceId,
      role,
    });
  },

  join: async (code: string): Promise<ApiResponse<ShareJoinResponse>> => {
    return api.post<ApiResponse<ShareJoinResponse>>("/share/join", { code });
  },

  leave: async (
    resourceType: SharedResourceType,
    resourceId: string,
    targetUserId?: string,
  ): Promise<ApiResponse<null>> => {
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
    const params = new URLSearchParams({ resourceType, resourceId });
    return api.get<ApiResponse<SharedAuditLog[]>>(
      `/share/audit?${params.toString()}`,
    );
  },
};

