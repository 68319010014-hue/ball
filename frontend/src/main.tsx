import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './auth/AuthProvider.tsx';
import { applySavedTheme } from './components/layout/ThemeToggle.tsx';
import { ToastProvider } from './components/ui/Toast.tsx';
import './index.css';

applySavedTheme();

// ข้อมูลจาก API ถูกแคชโดย TanStack Query; ไม่ดึงซ้ำเมื่อโฟกัสหน้าต่างเพื่อลดภาระ
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 } },
});

const root = document.getElementById('root');
if (!root) throw new Error('ไม่พบ element #root ใน index.html');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
