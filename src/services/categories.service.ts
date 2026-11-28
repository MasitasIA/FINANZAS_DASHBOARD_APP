import { api } from "@/lib/api";
import type {
  ApiResponse,
  Category,
  CreateCategoryPayload,
  PaginatedResponse,
  TransactionType,
} from "@/types";

export const categoriesService = {
  list: async (type?: TransactionType): Promise<PaginatedResponse<Category>> => {
    const qs = type ? `?type=${encodeURIComponent(type)}` : "";
    return api.get<PaginatedResponse<Category>>(`/categories${qs}`);
  },

  create: async (
    payload: CreateCategoryPayload,
  ): Promise<ApiResponse<Category>> => {
    return api.post<ApiResponse<Category>>("/categories", payload);
  },

  update: async (
    id: string,
    payload: Partial<CreateCategoryPayload>,
  ): Promise<ApiResponse<Category>> => {
    return api.patch<ApiResponse<Category>>(`/categories/${id}`, payload);
  },

  remove: async (id: string): Promise<ApiResponse<null>> => {
    return api.delete<ApiResponse<null>>(`/categories/${id}`);
  },
};
