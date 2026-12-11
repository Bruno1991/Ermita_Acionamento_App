import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Caminhos relativos: o build funciona dentro do APK (assets/www) e em qualquer pasta de servidor.
  base: './',
  // Versão do app (mesma do APK: o build.gradle.kts lê o package.json), comparada com a das Releases.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [tailwindcss()],
});
