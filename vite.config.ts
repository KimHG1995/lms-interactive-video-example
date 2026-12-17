import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base 를 상대 경로로 둬서 GitHub Pages 의 하위 경로(/저장소이름/)에서도, 로컬 루트에서도 같은 빌드가 돈다.
export default defineConfig({
  base: './',
  plugins: [react()],
  // 값이 없으면 기본값으로 돈다. 빈 문자열이면 화면에서 해당 링크를 뺀다 (src/demo/site.ts).
  define: {
    __SOURCE_URL__: JSON.stringify(
      process.env.VITE_SOURCE_URL ?? 'https://github.com/KimHG1995/lms-interactive-video-example',
    ),
    __H5P_DOWNLOAD_URL__: JSON.stringify(process.env.VITE_H5P_DOWNLOAD_URL ?? './berry-smoothie-quiz.h5p'),
  },
  build: { outDir: 'dist/site', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 4580 },
  preview: { host: '127.0.0.1', port: 4580 },
});
