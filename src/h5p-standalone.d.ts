// h5p-standalone 은 타입 선언 진입점이 없어서, 이 예제가 쓰는 만큼만 적어 둔다.
declare module 'h5p-standalone' {
  export interface H5PStandaloneOptions {
    /** h5p.json 과 라이브러리 폴더, content/ 가 들어 있는 (풀어 놓은 .h5p) 폴더 */
    h5pJsonPath: string;
    frameJs: string;
    frameCss: string;
    /** 아래쪽 동작 막대 */
    frame?: boolean;
    /** "이용 권한" 버튼 */
    copyright?: boolean;
    fullScreen?: boolean;
    /** xAPI 문장의 object.id 로 쓰일 활동 식별자 */
    xAPIObjectIRI?: string;
    /** 플레이어 틀의 문자열. 문항 안의 문자열은 content.json 에 들어 있다. */
    translations?: Record<string, Record<string, string>>;
  }

  /** new 로 부르면 플레이어 틀이 준비됐을 때 콘텐츠 id 로 이행되는 Promise 를 돌려준다. */
  export const H5P: new (element: HTMLElement, options: H5PStandaloneOptions) => Promise<string>;
}
