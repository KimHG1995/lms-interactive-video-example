// 콘텐츠 묶음(영상, 문항, 화면에 적을 글)을 어디서 읽고 결과를 어디에 만들지 정한다.
//   기본          저장소에 든 예제. h5p-content/ 를 읽어 public/ 과 dist/ 에 만든다.
//   LMS_PACK=폴더  다른 묶음. 그 폴더의 content.mjs 를 읽고, 결과도 전부 그 폴더의 .build/ 아래에 만든다.
// 묶음을 따로 두는 것은 공개하면 안 되는 영상과 문항 때문이다. private/ 는 저장소에 올라가지 않고(.gitignore),
// 결과가 public/ 이나 dist/site 에 섞이지 않으므로 pnpm pages 로 배포되는 일도 없다.
import path from 'node:path';

export function resolvePack(root, env = process.env) {
  if (!env.LMS_PACK) {
    return {
      isDefault: true,
      source: path.join(root, 'h5p-content'),
      publicDir: path.join(root, 'public'),
      siteDir: path.join(root, 'dist', 'site'),
      artifactDir: path.join(root, 'dist', 'artifact'),
      artifactList: path.join(root, 'dist', 'artifact-files.json'),
    };
  }
  const source = path.resolve(root, env.LMS_PACK);
  const build = path.join(source, '.build');
  return {
    isDefault: false,
    source,
    publicDir: path.join(build, 'public'),
    siteDir: path.join(build, 'site'),
    artifactDir: path.join(build, 'artifact'),
    artifactList: path.join(build, 'artifact-files.json'),
  };
}
