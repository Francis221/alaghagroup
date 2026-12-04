import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    ...(command === 'serve'
      ? [
          {
            name: 'alagha-api-middleware',
            async configureServer(server) {
              const { apiDevMiddleware } = await import('../server/devMiddleware.js');
              server.middlewares.use(apiDevMiddleware());
            },
          },
        ]
      : []),
  ],
}))
