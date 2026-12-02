import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { exec } from 'child_process';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'auto-open-browser',
      configureServer(server) {
        server.httpServer?.once('listening', () => {
          setTimeout(() => {
            const address = server.httpServer?.address();
            const port = typeof address === 'object' && address ? address.port : 5173;
            const url = `http://localhost:${port}`;
            console.log('\n=============================================================');
            console.log('🚀 ApartAI Smart Apartment Management System is LIVE!');
            console.log(`🌐 Website URL:  \x1b[36m\x1b[1m${url}\x1b[0m`);
            console.log('📡 Backend API:  http://localhost:5001/api');
            console.log('🐘 Database:     PostgreSQL (Port 5432)');
            console.log('=============================================================\n');

            // Force Windows/macOS/Linux to open default browser reliably
            if (process.platform === 'win32') {
              exec(`start "" "${url}"`, (err) => {
                if (err) {
                  exec(`powershell -NoProfile -Command "Start-Process '${url}'"`);
                }
              });
            } else if (process.platform === 'darwin') {
              exec(`open "${url}"`);
            } else {
              exec(`xdg-open "${url}"`);
            }
          }, 1500);
        });
      },
    },
  ],
  server: {
    port: 5173,
    host: true,
    open: true,
  },
});
