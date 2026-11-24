import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shareService } from "@/services/share.service";
import type { SharedResourceType } from "@/types";

export function useCreateShareInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      resourceType,
      resourceId,
      role = "editor",
    }: {
      resourceType: SharedResourceType;
      resourceId: string;
      role?: "editor" | "viewer";
    }) => shareService.createInvite(resourceType, resourceId, role),
    onSuccess: (_res, { resourceType, resourceId }) => {
      qc.invalidateQueries({
        queryKey: ["share-audit", resourceType, resourceId],
      });
    },
  });
}

export function useSharedAuditLogs(
  resourceType: SharedResourceType,
  resourceId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: ["share-audit", resourceType, resourceId],
    queryFn: () => shareService.getAuditLogs(resourceType, resourceId),
    enabled: Boolean(enabled && resourceId),
  });
}

export function useJoinSharedResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => shareService.join(code),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}

export function useLeaveSharedResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      resourceType,
      resourceId,
      targetUserId,
    }: {
      resourceType: SharedResourceType;
      resourceId: string;
      targetUserId?: string;
    }) => shareService.leave(resourceType, resourceId, targetUserId),
    onSuccess: (_res, { resourceType }) => {
      if (resourceType === "account") {
        qc.invalidateQueries({ queryKey: ["accounts"] });
      } else {
        qc.invalidateQueries({ queryKey: ["goals"] });
      }
      qc.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}

