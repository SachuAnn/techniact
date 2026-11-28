import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { seo } from './seo.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode,process.cwd(),'VITE_')
  return {
    plugins:[react(),tailwind(),seo(env.VITE_SITE_URL || 'http://127.0.0.1:5174')],
    server:{ port:Number(env.VITE_DEV_PORT || 5174),strictPort:true,proxy:{ '/api':env.VITE_DEV_API || 'http://127.0.0.1:4000' } },
    build:{ chunkSizeWarningLimit:550 },
  }
})
