import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env        = loadEnv(mode, process.cwd(), '');
  const backendUrl = env.VITE_BACKEND_URL || 'http://localhost:3001';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      host: true, // expose on all interfaces — required for phone/tablet testing on local Wi-Fi
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true,
        },
        // Proxy Socket.io WebSocket connections to the backend
        '/socket.io': {
          target: backendUrl,
          changeOrigin: true,
          ws: true,
        },
        // Audio playback: <audio src="/audios/xxx.wav"> → backend static dir
        // ถ้าไม่ proxy จะ 404 ตอน dev เพราะ Vite ไม่มีไฟล์เหล่านี้
        '/audios': {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
    optimizeDeps: {
      include: ['socket.io-client'],
    },
  };
});
