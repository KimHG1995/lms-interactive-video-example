import type { KeyState } from '../server/siteverify.ts';

// 어디에 올리느냐에 따라 달라지는 값. vite.config.ts 가 빌드할 때 채워 넣는다.
// 환경 변수 VITE_SOURCE_URL, VITE_H5P_DOWNLOAD_URL 로 바꾸고, 빈 문자열을 주면 해당 링크를 화면에서 뺀다
// (예: 내려받기가 막힌 곳, 소스 저장소를 드러내지 않을 곳).
declare const __SOURCE_URL__: string;
declare const __H5P_DOWNLOAD_URL__: string;
declare const __TURNSTILE_SITEKEY__: string;
declare const __TURNSTILE_KEYS__: KeyState;
declare const __TURNSTILE_VERIFY_URL__: string;
declare const __AUDIT_URL__: string;
declare const __PRESENCE_URL__: string;

/** 화면 아래에 적는 소스 저장소 주소 */
export const SOURCE_URL = __SOURCE_URL__;

/** .h5p 내려받기 버튼이 가리키는 파일 */
export const H5P_DOWNLOAD_URL = __H5P_DOWNLOAD_URL__;

/**
 * 사람 확인에 쓸 Cloudflare Turnstile 사이트 키 (VITE_TURNSTILE_SITEKEY). 실제 키가 갖춰졌을 때만 들어온다.
 * 비어 있으면 Cloudflare 의 시험용 키로 돈다.
 */
export const TURNSTILE_SITEKEY = __TURNSTILE_SITEKEY__;

/** 어떤 키로 도는지: 시험용, 실제, 또는 한쪽 키만 있는 미완성 설정 */
export const TURNSTILE_KEYS = __TURNSTILE_KEYS__;

/**
 * 위젯이 낸 토큰을 검증해 주는 주소 (VITE_TURNSTILE_VERIFY_URL). 개발 서버에서는 기본으로 켜져 있다.
 * 비어 있으면 위젯의 통과만 믿는다 (검증할 서버가 없는 정적 배포).
 */
export const TURNSTILE_VERIFY_URL = __TURNSTILE_VERIFY_URL__;

/**
 * 의심 입력, 사람 확인, 누적 잠금의 기록을 받아 주는 주소 (VITE_AUDIT_URL). 개발 서버에서는 기본으로 켜져 있고,
 * 배포본에서는 검증 Worker 의 /audit 이다. 비어 있으면 기록은 화면에만 남는다.
 */
export const AUDIT_URL = __AUDIT_URL__;

/**
 * 패스키 본인 확인을 맡는 주소 (VITE_PRESENCE_URL). 개발 서버에서는 기본으로 켜져 있고,
 * 배포본에서는 검증 Worker 의 /presence 다. 비어 있으면 잠금을 본인 확인으로 풀 수 없다.
 */
export const PRESENCE_URL = __PRESENCE_URL__;
