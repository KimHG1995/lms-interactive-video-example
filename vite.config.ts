import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base 를 상대 경로로 둬서 GitHub Pages 의 하위 경로(/저장소이름/)에서도, 로컬 루트에서도 같은 빌드가 돈다.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist/site', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 4580 },
  preview: { host: '127.0.0.1', port: 4580 },
});
