export interface Pack {
  /** 저장소에 든 예제 묶음인지 */
  isDefault: boolean;
  /** content.mjs 가 있는 폴더 */
  source: string;
  publicDir: string;
  siteDir: string;
  artifactDir: string;
  artifactList: string;
}

export function resolvePack(root: string, env?: Record<string, string | undefined>): Pack;
