import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';

type Theme = 'light' | 'dark';

function currentTheme(): Theme {
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** สลับธีมสว่าง/มืด: DaisyUI เปลี่ยนสีทั้งหน้าจาก attribute data-theme ที่ <html> */
// eslint-disable-next-line react-refresh/only-export-components
export function applySavedTheme() {
  document.documentElement.dataset.theme = currentTheme();
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };
  return (
    <button className="btn btn-ghost btn-circle" onClick={toggle} aria-label="สลับธีมสว่าง/มืด">
      {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}
