import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs';

function collectDistFiles(dir, baseDir = dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectDistFiles(fullPath, baseDir));
    } else {
      const relative = fullPath.slice(baseDir.length).replace(/\\/g, '/');
      if (relative === '/sw.js' || relative.startsWith('/screenshots/')) {
        continue;
      }
      files.push(relative);
    }
  }
  return files;
}

function injectSwPrecachePlugin() {
  return {
    name: 'inject-sw-precache',
    closeBundle() {
      const distDir = resolve(__dirname, 'dist');
      const swPath = resolve(distDir, 'sw.js');
      if (!existsSync(swPath)) return;

      const builtFiles = collectDistFiles(distDir);
      const precacheList = Array.from(new Set(['/', '/index.html', ...builtFiles]));

      const swContent = readFileSync(swPath, 'utf-8');
      const updatedSw = swContent.replace(
        /const PRECACHE_ASSETS\s*=\s*\/\*__PRECACHE_ASSETS__\*\/\s*\[[\s\S]*?\];/,
        `const PRECACHE_ASSETS = ${JSON.stringify(precacheList, null, 2)};`
      );
      writeFileSync(swPath, updatedSw, 'utf-8');
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  root: resolve(__dirname, 'src'),
  publicDir: resolve(__dirname, 'src', 'public'),
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
  plugins: [injectSwPrecachePlugin()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@/asset': resolve(__dirname, 'src', 'assets'),
      '@/assets': resolve(__dirname, 'src', 'assets'),
    },
  },
});
