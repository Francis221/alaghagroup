import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { apiDevMiddleware } from '../server/devMiddleware.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'alagha-api-middleware',
      configureServer(server) {
        server.middlewares.use(apiDevMiddleware());
      },
    },
  ],
})
