const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export const BACKEND_ORIGIN =
  process.env.NEXT_PUBLIC_BACKEND_ORIGIN || 'http://localhost:4000';

const TOKEN_STORAGE_KEY = 'helpdesk_pro_token';
const USER_STORAGE_KEY = 'helpdesk_pro_user';
const WORKSPACE_TOUR_REQUEST_KEY = 'resolvedesk_workspace_tour_request';
let inMemoryWorkspaceTourRequest: {
  userId: string;
  force: boolean;
  stepIndex: number;
} | null = null;

export class ApiError extends Error {
  status: number;
  error: string;

  constructor(status: number, error: string, message: string) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthSession(token: string, user: unknown): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));

  if (user && typeof user === 'object') {
    const userId = (user as { id?: unknown }).id;
    if (typeof userId === 'string') {
      requestWorkspaceTour(userId);
    }
  }
}

export function requestWorkspaceTour(
  userId: string,
  force = false,
  stepIndex = 0
): boolean {
  if (typeof window === 'undefined') return false;
  inMemoryWorkspaceTourRequest = { userId, force, stepIndex };
  try {
    window.sessionStorage.setItem(
      WORKSPACE_TOUR_REQUEST_KEY,
      JSON.stringify({ userId, force, stepIndex })
    );
  } catch {
    // Keep the one-navigation request in memory if browser storage is unavailable.
  }
  return true;
}

export function consumeWorkspaceTourRequest(
  userId: string
): { force: boolean; stepIndex: number } | null {
  if (typeof window === 'undefined') return null;
  if (inMemoryWorkspaceTourRequest) {
    const request = inMemoryWorkspaceTourRequest;
    inMemoryWorkspaceTourRequest = null;
    try {
      window.sessionStorage.removeItem(WORKSPACE_TOUR_REQUEST_KEY);
    } catch {
      // The request has already been consumed in memory.
    }
    return request.userId === userId
      ? { force: request.force, stepIndex: request.stepIndex }
      : null;
  }

  try {
    const raw = window.sessionStorage.getItem(WORKSPACE_TOUR_REQUEST_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(WORKSPACE_TOUR_REQUEST_KEY);

    const request = JSON.parse(raw) as {
      userId?: unknown;
      force?: unknown;
      stepIndex?: unknown;
    };
    if (request.userId !== userId) return null;
    return {
      force: request.force === true,
      stepIndex:
        typeof request.stepIndex === 'number' && Number.isInteger(request.stepIndex)
          ? Math.max(0, request.stepIndex)
          : 0,
    };
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  inMemoryWorkspaceTourRequest = null;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
  window.sessionStorage.removeItem(WORKSPACE_TOUR_REQUEST_KEY);
}

interface RequestOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

/**
 * Lightweight fetch wrapper around the HelpDesk Pro REST API.
 * Automatically attaches the JWT Bearer token and redirects to /login on 401.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { skipAuthRedirect, headers, body, ...rest } = options;
  const token = getStoredToken();

  const requestHeaders = new Headers(headers);
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  // Only set JSON content type when sending a string body (let FormData set its boundary)
  if (body && !(body instanceof FormData) && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
    body,
  });

  if (response.status === 401 && !skipAuthRedirect && typeof window !== 'undefined') {
    clearAuthSession();
    if (!window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
  }

  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errCode = (data?.error as string) || 'RequestFailed';
    const errMsg = (data?.message as string) || `Request failed with status ${response.status}`;
    throw new ApiError(response.status, errCode, errMsg);
  }

  return data as T;
}
