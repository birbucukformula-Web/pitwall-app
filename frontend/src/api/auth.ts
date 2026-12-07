import { fetchApi } from "./apiClient";

export interface LoginResponse {
  access: string;
  refresh: string;
}

export type UserRole =
  | "captain"
  | "department_lead"
  | "lead"
  | "member";

export interface UserResponse {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  unit_id?: number | null;
  unit_name?: string | null;
  avatar?: string;
  accessible_unit_ids?: number[] | null;
  writable_unit_ids?: number[] | null;
  can_comment_all_units?: boolean;

  organization: {
    id: number;
    name: string;
    slug: string;
    season: string;
    race_date: string;
  } | null;
}

export const authApi = {
  login: (credentials: Record<string, string>) => {
    return fetchApi("/auth/login/", {
      method: "POST",
      body: JSON.stringify(credentials),
      requireAuth: false, // Login için token'a ihtiyaç yok
    }) as Promise<LoginResponse>;
  },

  register: (data: Record<string, string>) => {
    return fetchApi("/auth/register/", {
      method: "POST",
      body: JSON.stringify(data),
      requireAuth: false,
    });
  },

  getMe: () => {
    return fetchApi("/auth/me/", {
      method: "GET",
      requireAuth: true,
    }) as Promise<UserResponse>;
  },

  updateMe: (data: { avatar?: string }) => {
    return fetchApi("/auth/me/", {
      method: "PATCH",
      body: JSON.stringify(data),
      requireAuth: true,
    }) as Promise<UserResponse>;
  },

  refreshToken: (refresh: string) => {
    return fetchApi("/auth/refresh/", {
      method: "POST",
      body: JSON.stringify({ refresh }),
      requireAuth: false,
    }) as Promise<{ access: string; refresh?: string }>;
  },

  requestPasswordReset: (email: string) => {
    return fetchApi("/auth/password-reset/", {
      method: "POST",
      body: JSON.stringify({ email }),
      requireAuth: false,
    }) as Promise<{ detail: string }>;
  },

  validatePasswordReset: (uid: string, token: string) => {
    return fetchApi("/auth/password-reset/validate/", {
      method: "POST",
      body: JSON.stringify({ uid, token }),
      requireAuth: false,
    }) as Promise<{ valid: boolean }>;
  },

  confirmPasswordReset: (data: { uid: string; token: string; new_password: string }) => {
    return fetchApi("/auth/password-reset/confirm/", {
      method: "POST",
      body: JSON.stringify(data),
      requireAuth: false,
    }) as Promise<{ detail: string }>;
  },

  changePassword: async (data: { current_password: string; new_password: string }) => {
    const res = (await fetchApi("/auth/change-password/", {
      method: "POST",
      body: JSON.stringify(data),
      requireAuth: true,
    })) as { detail: string; access?: string; refresh?: string };
    if (res.access) {
      localStorage.setItem("access", res.access);
    }
    if (res.refresh) {
      localStorage.setItem("refresh", res.refresh);
    }
    return res;
  },
};
