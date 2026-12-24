import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // import '@/components/...' แทน '../../components/...'
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // ตอนพัฒนา: ส่งต่อ /api/* ไป backend ในเครื่อง → เบราว์เซอร์เห็นเป็นโดเมนเดียวกัน (cookie ใช้ได้)
    // ตอน deploy: ทำแบบเดียวกันด้วย rewrite ใน vercel.json
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
