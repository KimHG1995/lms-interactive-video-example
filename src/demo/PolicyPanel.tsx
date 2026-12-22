// 플레이어 제어 정책을 고르는 패널. 고른 값은 InteractiveVideoPlayer 의 policy 로 그대로 들어간다.
import {
  LOCK_LIMITS,
  type PlayerPolicy,
  SEEK_MODES,
  SPEED_LIMITS,
  type SeekMode,
  serializePolicy,
  watchesAutomation,
} from '../player/policy.ts';
import type { BlockedAttempt, ChallengeEvent, LockEvent, Progress, Suspicion } from '../player/types.ts';
import { summarizeChallenges } from './challengeText.ts';
import { clock } from './format.ts';
import { lockBeforeChallengeNote, summarizeLocks } from './lockText.ts';
import { type PasskeySupport, describePasskeyState } from './passkey.ts';
import { describeSuspicion } from './suspicionText.ts';
import type { KeyState } from '../server/siteverify.ts';
import { KEY_LABELS, describeKeys } from './turnstileTest.ts';

const SEEK_LABELS: Record<SeekMode, { label: string; hint: string }> = {
  free: { label: '자유', hint: '어디로든 이동' },
  watched: { label: '본 곳까지만', hint: '앞으로 건너뛰기 금지' },
  locked: { label: '잠금', hint: '탐색 막대 조작 금지' },
};
const SPEED_LABELS: Record<number, string> = { 1: '1배속 고정', 1.5: '1.5배까지', 2: '2배까지' };
const lockLabel = (limit: number) => (limit === 0 ? '끔' : `${limit}회에 잠금`);

/** 사람 확인을 로컬에서 시험하는 데 쓰는 것 */
export interface ChallengeTest {
  /** 플레이어의 재생 단추를 스크립트로 누른다 */
  onScriptedClick: () => void;
  /** 화면에 열린 빈칸 채우기 문항의 빈칸에 스크립트로 글을 넣는다 */
  onScriptedAnswer: () => void;
  /** 빈칸에 글을 넣은 결과 */
  answerNote: string;
  /** 어떤 키로 확인하는지 (시험용, 실제, 미완성) */
  keys: KeyState;
  /** 위젯이 낸 토큰을 서버에서 검증하는지 */
  verified: boolean;
}

/** 잠금을 푸는 본인 확인 수단(패스키)의 상태와 조작 */
export interface PasskeyPanel {
  support: PasskeySupport;
  registered: boolean;
  /** 등록하는 중인지 */
  busy: boolean;
  /** 마지막 등록이나 지우기의 결과 */
  message: string;
  onRegister: () => void;
  onForget: () => void;
}

interface Props {
  policy: PlayerPolicy;
  onChange: (policy: PlayerPolicy) => void;
  progress: Progress | null;
  blocked: BlockedAttempt[];
  suspicions: Suspicion[];
  challenges: ChallengeEvent[];
  challengeTest: ChallengeTest;
  locks: LockEvent[];
  /** 운영자가 잠금을 풀어 주는 것을 흉내 낸다 */
  onUnlock: () => void;
  passkey: PasskeyPanel;
}

function describeBlocked(attempt: BlockedAttempt): string {
  switch (attempt.kind) {
    case 'seek':
      return attempt.direct
        ? `재생 위치를 직접 ${clock(attempt.to)} 로 바꾼 것을 ${clock(attempt.from)} 로 되돌림`
        : `${clock(attempt.to)} 로 이동하려던 것을 막음`;
    case 'speed':
      return `${attempt.to}배속을 ${attempt.from}배속으로 되돌림`;
    case 'answer':
      return attempt.to - attempt.from < 1
        ? `${clock(attempt.from)} 의 문제를 풀지 않고 재생하려던 것을 막음`
        : `문제를 풀지 않고 ${clock(attempt.to)} 까지 가서 ${clock(attempt.from)} 의 문제로 되돌림`;
  }
}

/** 건너뛴 구간을 뺀, 실제로 재생한 시간과 구간. 1초가 안 되는 조각은 목록에서 뺀다. */
function describeWatch({ watchedSeconds, watchedRanges, completionRate }: Progress): string {
  const ranges = watchedRanges
    .filter(([start, end]) => end - start >= 1)
    .map(([start, end]) => `${clock(start)}~${clock(end)}`);
  const total = `${clock(watchedSeconds)} (시청률 ${Math.round(completionRate * 100)}%)`;
  return ranges.length > 0 ? `${total}, 구간 ${ranges.join(', ')}` : total;
}

interface ToggleProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Toggle({ label, hint, checked, onChange }: ToggleProps) {
  return (
    <label className="choice">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

export function PolicyPanel({
  policy,
  onChange,
  progress,
  blocked,
  suspicions,
  challenges,
  challengeTest,
  locks,
  onUnlock,
  passkey,
}: Props) {
  const set = (patch: Partial<PlayerPolicy>) => onChange({ ...policy, ...patch });
  const query = serializePolicy(policy);
  const last = blocked.at(-1);
  const lastSuspicion = suspicions.at(-1);
  const lastLock = locks.at(-1);
  const locked = lastLock !== undefined && lastLock.kind !== 'released';
  const preempted = lockBeforeChallengeNote(policy);

  return (
    <section className="card">
      <h2>플레이어 제어</h2>
      <p className="hint">
        건너뛰기 같은 부정 수강을 막는 플래그입니다. 바꾸면 재생 중에도 바로 적용되고, 왼쪽 안내 문구도 따라 바뀝니다.
      </p>

      <fieldset className="choices">
        <legend>타임라인 탐색</legend>
        {SEEK_MODES.map((mode) => (
          <label key={mode} className="choice">
            <input
              type="radio"
              name="seek"
              checked={policy.seek === mode}
              onChange={() => set({ seek: mode })}
            />
            <span>
              <strong>{SEEK_LABELS[mode].label}</strong>
              <small>{SEEK_LABELS[mode].hint}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="choices">
        <legend>배속</legend>
        {SPEED_LIMITS.map((limit) => (
          <label key={limit} className="choice">
            <input
              type="radio"
              name="speed"
              checked={policy.maxSpeed === limit}
              onChange={() => set({ maxSpeed: limit })}
            />
            <span>
              <strong>{SPEED_LABELS[limit] ?? `${limit}배까지`}</strong>
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="choices">
        <legend>문항 제한</legend>
        <Toggle
          label="문제를 풀어야 진행"
          hint="풀기 전에는 재생 불가, 건너뛰면 되돌림"
          checked={policy.requireAnswer}
          onChange={(requireAnswer) => set({ requireAnswer })}
        />
        <Toggle
          label="다시 풀기 금지"
          hint="한 번만 풀 수 있음"
          checked={!policy.retry}
          onChange={(blocked) => set({ retry: !blocked })}
        />
        <Toggle
          label="해답 보기 금지"
          hint="해답 버튼 숨김"
          checked={!policy.solutions}
          onChange={(blocked) => set({ solutions: !blocked })}
        />
      </fieldset>

      <fieldset className="choices">
        <legend>기기 조작 제한</legend>
        <Toggle
          label="우클릭 금지"
          hint="수강 화면 전체에서 막음"
          checked={!policy.contextMenu}
          onChange={(blocked) => set({ contextMenu: !blocked })}
        />
        <Toggle
          label="다른 탭으로 가면 멈춤"
          checked={policy.pauseWhenHidden}
          onChange={(pauseWhenHidden) => set({ pauseWhenHidden })}
        />
        <Toggle
          label="자동 조작 의심 기록"
          hint="스크립트 클릭, 경로 없는 클릭, 기계적인 경로, 입력 없는 재생과 채점, 빈칸에 타자 없이 들어온 답을 기록 (막지는 않음)"
          checked={policy.detectAutomation}
          onChange={(detectAutomation) => set({ detectAutomation })}
        />
        <Toggle
          label="의심스러운 클릭에 사람 확인"
          hint="스크립트 클릭, 경로 없는 클릭, 기계적인 경로가 잡히면 멈추고 Cloudflare Turnstile 로 확인"
          checked={policy.challengeSuspicious}
          onChange={(challengeSuspicious) => set({ challengeSuspicious })}
        />
      </fieldset>

      <fieldset className="choices">
        <legend>의심 누적 잠금</legend>
        {LOCK_LIMITS.map((limit) => (
          <label key={limit} className="choice">
            <input
              type="radio"
              name="lock"
              checked={policy.lockAfter === limit}
              onChange={() => set({ lockAfter: limit })}
            />
            <span>
              <strong>{lockLabel(limit)}</strong>
            </span>
          </label>
        ))}
        <p className="hint">
          의심이 쌓이면 잠그고 본인 확인을 요구합니다. 사람 확인을 통과했어도 셉니다. 화면에서 세는 횟수라 새로
          고치면 0 이 됩니다. 실제 서비스에서는 서버가 수강생별로 세어야 합니다.
        </p>
        {preempted && (
          <p className="hint caution" role="note">
            {preempted}
          </p>
        )}
        {policy.lockAfter > 0 && (
          <div className="passkey">
            <p className="hint">
              잠금은 패스키(지문, 얼굴, 기기 암호)로 풉니다. {describePasskeyState(passkey.support, passkey.registered)}
            </p>
            {passkey.support === 'ready' &&
              (passkey.registered ? (
                <button type="button" className="forget" disabled={passkey.busy} onClick={passkey.onForget}>
                  패스키 등록 지우기
                </button>
              ) : (
                <button
                  type="button"
                  className="register"
                  disabled={passkey.busy || locked}
                  onClick={passkey.onRegister}
                >
                  패스키 등록
                </button>
              ))}
            {passkey.message && (
              <p className="hint" role="status">
                {passkey.message}
              </p>
            )}
          </div>
        )}
      </fieldset>

      {(policy.challengeSuspicious || policy.lockAfter > 0) && (
        <fieldset className="choices">
          <legend>의심 입력 시험</legend>
          <button type="button" className="probe" onClick={challengeTest.onScriptedClick}>
            스크립트 클릭 보내기
          </button>
          <p className="hint">
            재생 단추를 스크립트로 눌러 의심 입력을 하나 만듭니다.
            {policy.challengeSuspicious && ` ${describeKeys(challengeTest.keys, challengeTest.verified)}`}
          </p>
          <button type="button" className="probe" onClick={challengeTest.onScriptedAnswer}>
            빈칸에 스크립트로 답 넣기
          </button>
          <p className="hint">
            열려 있는 빈칸 채우기 문항의 첫 빈칸에 글을 직접 넣습니다. 입력 이벤트가 나지 않으므로, 그 뒤에 문항을
            누르거나 채점할 때 기록됩니다.
          </p>
          {challengeTest.answerNote && (
            <p className="hint" role="status">
              {challengeTest.answerNote}
            </p>
          )}
          {locked && (
            <button type="button" className="unlock" onClick={onUnlock}>
              잠금 풀기 (운영자)
            </button>
          )}
        </fieldset>
      )}

      <fieldset className="choices">
        <legend>버튼 표시</legend>
        <Toggle label="자막" checked={policy.captions} onChange={(captions) => set({ captions })} />
        <Toggle label="전체 화면" checked={policy.fullscreen} onChange={(fullscreen) => set({ fullscreen })} />
      </fieldset>


      <dl className="facts">
        <div>
          <dt>시청 진도</dt>
          <dd>
            {progress
              ? `지금 ${clock(progress.currentTime)}, 가장 멀리 간 곳 ${clock(progress.maxReached)} / ${clock(progress.duration)}`
              : '아직 재생하지 않았습니다.'}
          </dd>
        </div>
        <div>
          <dt>실제 시청</dt>
          <dd>{progress ? describeWatch(progress) : '없음'}</dd>
        </div>
        <div>
          <dt>막은 조작</dt>
          <dd>{last ? `${blocked.length}회. 마지막: ${describeBlocked(last)}` : '없음'}</dd>
        </div>
        <div>
          <dt>의심 기록</dt>
          <dd>
            {!watchesAutomation(policy) && suspicions.length === 0
              ? '꺼짐'
              : lastSuspicion
                ? `${suspicions.length}건. 마지막: ${describeSuspicion(lastSuspicion)}`
                : '없음'}
          </dd>
        </div>
        <div>
          <dt>사람 확인</dt>
          <dd>
            {!policy.challengeSuspicious && challenges.length === 0 ? '꺼짐' : summarizeChallenges(challenges)}
          </dd>
        </div>
        <div>
          <dt>누적 잠금</dt>
          <dd>{policy.lockAfter === 0 && locks.length === 0 ? '꺼짐' : summarizeLocks(locks)}</dd>
        </div>
        {policy.challengeSuspicious && (
          <div>
            <dt>Turnstile 키</dt>
            <dd>{KEY_LABELS[challengeTest.keys]}</dd>
          </div>
        )}
        <div>
          <dt>주소 플래그</dt>
          <dd>
            <code>{query ? `?${query}` : '(기본값)'}</code>
          </dd>
        </div>
      </dl>
    </section>
  );
}
