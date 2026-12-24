import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authApi } from '@/api/services';
import { refreshSession, setAccessToken, setSessionLostHandler } from '@/api/client';
import type { Session, User } from '@/types/api';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  user: User | null;
  status: Status;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  /** ใช้หลังเปลี่ยนรหัสผ่าน/แก้โปรไฟล์ เพื่ออัปเดตข้อมูลผู้ใช้ในหน่วยความจำ */
  setSession: (session: Session) => void;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  const applySession = useCallback((session: Session) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
    setStatus('authenticated');
  }, []);

  // เริ่มแอป: access token อยู่แค่ในหน่วยความจำ รีเฟรชหน้าแล้วหาย → ขอใหม่ด้วย refresh cookie
  useEffect(() => {
    let cancelled = false;
    void refreshSession().then((session) => {
      if (cancelled) return;
      if (session) applySession(session);
      else setStatus('anonymous');
    });
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  // ต่ออายุไม่สำเร็จกลางทาง (เช่น session หมดอายุ/ถูกยกเลิก) → กลับไปหน้าล็อกอิน
  useEffect(() => {
    setSessionLostHandler(() => {
      setUser(null);
      setStatus('anonymous');
    });
    return () => setSessionLostHandler(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      login: async (email, password) => {
        const session = await authApi.login(email, password);
        applySession(session);
        return session.user;
      },
      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          setAccessToken(null);
          setUser(null);
          setStatus('anonymous');
        }
      },
      setSession: applySession,
      setUser,
    }),
    [user, status, applySession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth ต้องใช้ภายใน <AuthProvider>');
  return ctx;
}
