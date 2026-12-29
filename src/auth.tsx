import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';
import { apiRequest, clearToken, getToken, saveToken, SessionInfo, setUnauthorizedHandler } from './api';

type AuthContextValue = { token: string | null; session: SessionInfo | null; loading: boolean; notice: string; signIn: (login: string, password: string, companyId?: number) => Promise<void>; signOut: () => Promise<void> };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  // Si la API responde 401 (token vencido o revocado), se cierra la sesión y se avisa en el login
  useEffect(() => {
    setUnauthorizedHandler(() => { void clearToken(); setToken(null); setSession(null); setNotice('Tu sesión expiró o se cerró en otro dispositivo. Inicia sesión de nuevo.'); });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    (async () => {
      const saved = await getToken();
      if (saved) {
        try { const me = await apiRequest('/me', saved); setToken(saved); setSession(me.data); }
        catch { await clearToken(); }
      }
      setLoading(false);
    })();
  }, []);

  async function signIn(login: string, password: string, companyId?: number) {
    const result = await apiRequest('/auth/login', undefined, { method: 'POST', body: JSON.stringify({ login: login.trim(), password, device_name: 'Chellnova Expo', ...(companyId ? { company_id: companyId } : {}) }) });
    const newToken = result.data?.token;
    if (!newToken) throw new Error('La API respondió sin token de acceso.');
    setNotice('');
    await saveToken(newToken);
    try {
      const me = await apiRequest('/me', newToken);
      setToken(newToken); setSession(me.data);
    } catch (error) { await clearToken(); throw error; }
  }

  async function signOut() {
    const activeToken = token;
    setToken(null);
    setSession(null);
    await clearToken();
    if (activeToken) {
      // La pantalla de acceso debe aparecer aunque la API no responda.
      void apiRequest('/auth/logout', activeToken, { method: 'POST' }).catch(() => undefined);
    }
  }

  return <AuthContext.Provider value={{ token, session, loading, notice, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return value;
}
