// 바이트를 주소와 JSON 에 그대로 실을 수 있는 글자로 적는다 (base64url, 채움 글자 없음).
// WebAuthn 이 주고받는 값이 모두 이 모양이다.

/** 서명 검증(WebCrypto)에 바로 넘길 수 있는 바이트 */
export type Bytes = Uint8Array<ArrayBuffer>;

export function encode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** 읽을 수 없는 글이면 null */
export function decode(text: string): Bytes | null {
  if (!/^[\w-]*$/.test(text) || text.length % 4 === 1) return null;
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
