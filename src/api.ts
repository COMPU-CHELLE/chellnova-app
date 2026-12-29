import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8000/api/v1').replace(/\/$/, '');
const TOKEN_KEY = 'chellnova.mobile.token';

export type Company = { id: number; codigo: string; nombre: string };
export type SessionInfo = { usuario: { id: number; nombre: string; codigo: string; email?: string }; empresa: Company; permisos?: Record<string, { ver: boolean; crear: boolean; editar?: boolean }> };
export type ApiResponse = { data?: any; meta?: any; message?: string; code?: string; empresas?: Company[]; errors?: Record<string, string[]> };
export type ApiError = Error & { status?: number; body?: ApiResponse; timeout?: boolean };
export type ApiOptions = RequestInit & { idempotencyKey?: string; timeoutMs?: number };

// Lo registra AuthProvider: se invoca cuando el servidor responde 401 (token vencido o revocado)
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => { onUnauthorized = handler; };

export async function apiRequest(path: string, token?: string, options: ApiOptions = {}): Promise<ApiResponse> {
  const { idempotencyKey, timeoutMs = 30000, headers, ...init } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        ...headers,
      },
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw Object.assign(
        new Error('La solicitud tardó demasiado. Revisa tu conexión y consulta la lista antes de reintentar: el documento pudo haberse creado.'),
        { timeout: true },
      ) as ApiError;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  const body = (await response.json().catch(() => ({}))) as ApiResponse;

  if (!response.ok) {
    // Token vencido o revocado: se cierra la sesión (el login y otras rutas sin token no pasan por aquí)
    if (response.status === 401 && token) onUnauthorized?.();

    const validation = body.errors ? Object.values(body.errors).flat().join('\n') : '';
    throw Object.assign(new Error(validation || body.message || `Error HTTP ${response.status}`), {
      status: response.status,
      body,
    }) as ApiError;
  }

  return body;
}

export async function saveToken(token: string) {
  if (Platform.OS === 'web') {
    window.sessionStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getToken() {
  if (Platform.OS === 'web') return window.sessionStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function clearToken() {
  if (Platform.OS === 'web') {
    window.sessionStorage.removeItem(TOKEN_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export function explainError(error: unknown) {
  if (error instanceof TypeError) return `No fue posible conectar con la API (${API_BASE_URL}). Revisa la URL y que el teléfono/PC puedan acceder al servidor.`;
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}
