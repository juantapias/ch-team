// @ts-check
import { defineConfig, envField } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  env: {
    schema: {
      // true → se muestra la cortina "sitio en desarrollo" en lugar del sitio.
      // Se lee al compilar: después de cambiarla hay que volver a hacer build/deploy.
      DEV_CURTAIN: envField.boolean({ context: 'server', access: 'public', default: false }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
