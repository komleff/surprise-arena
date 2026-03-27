import { defineConfig, loadEnv } from 'vite'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    define: {
      __PLATFORM__: JSON.stringify(env.VITE_PLATFORM || 'standalone'),
    },
    publicDir: path.resolve(__dirname, 'public'),
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true
        }
      }
    },
    resolve: {
      alias: {
        'react': 'preact/compat',
        'react-dom': 'preact/compat',
        '@surprise-arena/shared': path.resolve(__dirname, '../shared/src/surprise/index')
      }
    }
  }
})
