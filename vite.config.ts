import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { resolvePack } from './scripts/pack.mjs';

// 어느 콘텐츠 묶음으로 띄우고 빌드할지. LMS_PACK 이 없으면 저장소에 든 예제다 (scripts/pack.mjs).
const pack = resolvePack(import.meta.dirname);

// base 를 상대 경로로 둬서 GitHub Pages 의 하위 경로(/저장소이름/)에서도, 로컬 루트에서도 같은 빌드가 돈다.
export default defineConfig({
  base: './',
  plugins: [react()],
  publicDir: pack.publicDir,
  // 값이 없으면 기본값으로 돈다. 빈 문자열이면 화면에서 해당 링크를 뺀다 (src/demo/site.ts).
  define: {
    // 다른 묶음에서는 저장소 링크와 내려받기 버튼을 기본으로 뺀다 (공개하지 않는 영상이 든 화면일 수 있다).
    __SOURCE_URL__: JSON.stringify(
      process.env.VITE_SOURCE_URL ??
        (pack.isDefault ? 'https://github.com/KimHG1995/lms-interactive-video-example' : ''),
    ),
    __H5P_DOWNLOAD_URL__: JSON.stringify(
      process.env.VITE_H5P_DOWNLOAD_URL ?? (pack.isDefault ? './berry-smoothie-quiz.h5p' : ''),
    ),
  },
  build: { outDir: pack.siteDir, emptyOutDir: true },
  server: { host: '127.0.0.1', port: 4580 },
  preview: { host: '127.0.0.1', port: 4580 },
});
