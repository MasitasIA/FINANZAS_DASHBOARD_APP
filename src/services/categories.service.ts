import { api } from "@/lib/api";
import type {
  ApiResponse,
  Category,
  CreateCategoryPayload,
  PaginatedResponse,
  TransactionType,
} from "@/types";

const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === "true";

export const categoriesService = {
  list: async (type?: TransactionType): Promise<PaginatedResponse<Category>> => {
    if (USE_MOCK) {
      const { mockCategoryHandlers } = await import("@/lib/mock/handlers");
      return mockCategoryHandlers.list(type);
    }
    const qs = type ? `?type=${encodeURIComponent(type)}` : "";
    return api.get<PaginatedResponse<Category>>(`/categories${qs}`);
  },

  create: async (
    payload: CreateCategoryPayload,
  ): Promise<ApiResponse<Category>> => {
    if (USE_MOCK) {
      const { mockCategoryHandlers } = await import("@/lib/mock/handlers");
      return mockCategoryHandlers.create(payload);
    }
    return api.post<ApiResponse<Category>>("/categories", payload);
  },

  update: async (
    id: string,
    payload: Partial<CreateCategoryPayload>,
  ): Promise<ApiResponse<Category>> => {
    if (USE_MOCK) {
      const { mockCategoryHandlers } = await import("@/lib/mock/handlers");
      return mockCategoryHandlers.update(id, payload);
    }
    return api.patch<ApiResponse<Category>>(`/categories/${id}`, payload);
  },

  remove: async (id: string): Promise<ApiResponse<null>> => {
    if (USE_MOCK) {
      const { mockCategoryHandlers } = await import("@/lib/mock/handlers");
      return mockCategoryHandlers.remove(id);
    }
    return api.delete<ApiResponse<null>>(`/categories/${id}`);
  },
};
