// 위젯이 낸 토큰을 검증 서버에 보내 결과를 받는다. 개발 서버의 /api/turnstile/verify 가 받는다 (vite.config.ts).
// 실제 서비스에서는 LMS 백엔드의 주소로 바꾸고, mode 는 보내지 않는다 (시험용 키를 고르는 값이다).
import type { ChallengeVerdict } from '../player/challengeOverlay.ts';

export async function verifyOnServer(
  url: string,
  token: string,
  mode: string,
  fetcher: typeof fetch = fetch,
): Promise<ChallengeVerdict> {
  const response = await fetcher(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, mode }),
  });
  if (!response.ok) throw new Error(`검증 서버가 ${response.status} 로 답했습니다.`);
  const answer = (await response.json()) as { success?: unknown; errorCodes?: unknown };
  if (answer.success === true) return { success: true };
  const code = Array.isArray(answer.errorCodes) ? answer.errorCodes[0] : undefined;
  return typeof code === 'string' ? { success: false, code } : { success: false };
}
