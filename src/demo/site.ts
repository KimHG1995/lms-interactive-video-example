// 어디에 올리느냐에 따라 달라지는 값. vite.config.ts 가 빌드할 때 채워 넣는다.
// 환경 변수 VITE_SOURCE_URL, VITE_H5P_DOWNLOAD_URL 로 바꾸고, 빈 문자열을 주면 해당 링크를 화면에서 뺀다
// (예: 내려받기가 막힌 곳, 소스 저장소를 드러내지 않을 곳).
declare const __SOURCE_URL__: string;
declare const __H5P_DOWNLOAD_URL__: string;

/** 화면 아래에 적는 소스 저장소 주소 */
export const SOURCE_URL = __SOURCE_URL__;

/** .h5p 내려받기 버튼이 가리키는 파일 */
export const H5P_DOWNLOAD_URL = __H5P_DOWNLOAD_URL__;
