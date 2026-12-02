// VITE_API_URL yoksa Vite proxy üzerinden /api/v1 kullan (yerel ağ ve mobil erişim için)
const BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";

interface FetchOptions extends RequestInit {
  requireAuth?: boolean;
}

// Birden fazla eşzamanlı 401 isteğinde tek bir refresh isteği göndermek için promise kilidi
let refreshPromise: Promise<string | null> | null = null;

async function requestNewAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem("refresh");
  if (!refreshToken) {
    return null;
  }

  try {
    const res = await fetch(`${BASE_URL}/auth/refresh/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh: refreshToken }),
    });

    if (!res.ok) {
      localStorage.removeItem("access");
      localStorage.removeItem("refresh");
      return null;
    }

    const data = await res.json();
    if (data.access) {
      localStorage.setItem("access", data.access);
      if (data.refresh) {
        localStorage.setItem("refresh", data.refresh);
      }
      return data.access;
    }
    return null;
  } catch {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    return null;
  }
}

function extractApiErrorMessage(errorData: unknown): string {
  if (typeof errorData === "string" && errorData.trim()) {
    return errorData;
  }
  if (Array.isArray(errorData) && errorData.length > 0) {
    return extractApiErrorMessage(errorData[0]);
  }
  if (errorData && typeof errorData === "object") {
    const record = errorData as Record<string, unknown>;
    if (typeof record.detail === "string" && record.detail.trim()) {
      return record.detail;
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
    if (record.non_field_errors) {
      return extractApiErrorMessage(record.non_field_errors);
    }
    for (const value of Object.values(record)) {
      const msg = extractApiErrorMessage(value);
      if (msg && msg !== "API isteği başarısız oldu.") {
        return msg;
      }
    }
  }
  return "API isteği başarısız oldu.";
}

export async function fetchApi(endpoint: string, options: FetchOptions = {}) {
  const { requireAuth = true, headers, ...customConfig } = options;

  const config: RequestInit = {
    ...customConfig,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  };

  if (requireAuth) {
    const token = localStorage.getItem("access");
    if (token) {
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${token}`,
      };
    }
  }

  let response = await fetch(`${BASE_URL}${endpoint}`, config);

  // 401 Unauthorized durumunda ve kimlik doğrulama gerekiyorsa refresh token ile yenilemeyi dene
  if (
    response.status === 401 &&
    requireAuth &&
    !endpoint.includes("/auth/login") &&
    !endpoint.includes("/auth/refresh")
  ) {
    if (!refreshPromise) {
      refreshPromise = requestNewAccessToken().finally(() => {
        refreshPromise = null;
      });
    }

    const newAccessToken = await refreshPromise;
    if (newAccessToken) {
      // Yeni token ile isteği bir kez tekrar dene
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${newAccessToken}`,
      };
      response = await fetch(`${BASE_URL}${endpoint}`, config);
    }
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    const error = new Error(extractApiErrorMessage(errorData));
    (error as any).status = response.status;
    throw error;
  }

  // Eğer cevap boş ise (örn 204 No Content), parse etmeye çalışma
  if (response.status === 204) {
    return null;
  }

  return await response.json();
}
