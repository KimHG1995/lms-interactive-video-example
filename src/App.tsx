// 미리보기 화면. 실제 수강 화면(위쪽 제목 막대, 영상, 그 아래 안내)의 모양을 따르고,
// 예제 확인용 패널(플레이어 제어, 점수, xAPI 기록, 문항 구성)을 덧붙였다.
// 자체 서비스에 넣을 때 필요한 것은 player/ 폴더뿐이고, demo/ 는 이 화면을 위한 것이다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { EventLog, type LogEntry } from './demo/EventLog.tsx';
import { LessonNotes } from './demo/LessonNotes.tsx';
import { buildLessonNotes } from './demo/lessonNotes.ts';
import { playerTheme } from './demo/playerTheme.ts';
import { PolicyPanel } from './demo/PolicyPanel.tsx';
import { ScoreCard } from './demo/ScoreCard.tsx';
import {
  H5P_DOWNLOAD_URL,
  SOURCE_URL,
  TURNSTILE_KEYS,
  TURNSTILE_SITEKEY,
  TURNSTILE_VERIFY_URL,
} from './demo/site.ts';
import { TimelineTable } from './demo/TimelineTable.tsx';
import { TURNSTILE_SCENARIOS, parseScenario, scenariosFor } from './demo/turnstileTest.ts';
import { EMPTY_LESSON, EMPTY_PAGE, type LessonPage, toLesson, useLessonSource } from './demo/useLessonContent.ts';
import { verifyOnServer } from './demo/verifyOnServer.ts';
import { EMPTY_BOARD, type XapiStatement, addToBoard, describeStatement } from './demo/xapi.ts';
import type { ChallengeConfig } from './player/challengeOverlay.ts';
import { InteractiveVideoPlayer, type PlayerHandle } from './player/InteractiveVideoPlayer.tsx';
import { type PlayerPolicy, parsePolicy, serializePolicy } from './player/policy.ts';
import type { BlockedAttempt, ChallengeEvent, Progress, Suspicion } from './player/types.ts';
import { applyDraw, drawQuiz, newSeed, parseSeed, seededRandom } from './quiz/draw.ts';

// scripts/build-h5p.mjs 가 public/ 아래에 만들어 둔 것
const H5P_PATH = './h5p';
const PLAYER_PATH = './player';
// 차시, 영상 출처, 문제 은행. 제목과 소개는 H5P 콘텐츠에서 읽는다.
const LESSON_URL = './lesson.json';
const MAX_LOG = 200;
// 글꼴 파일은 public/fonts/ 에 둔다. 없으면 시스템 글꼴로 보인다.
const PLAYER_THEME = playerTheme(new URL('./fonts/pretendard/PretendardVariable.woff2', document.baseURI).href);

const JUMP_NOTES: Record<PlayerPolicy['seek'], string> = {
  free: '이동을 누르면 그 문항이 나오기 1초 전으로 갑니다.',
  watched: '탐색이 "본 곳까지만"이라 이미 본 구간의 문항으로만 이동할 수 있습니다.',
  locked: '탐색이 잠겨 있어 이동할 수 없습니다.',
};

function Credits({ className, credit }: { className: string; credit: LessonPage['credit'] }) {
  return (
    <footer className={className}>
      {credit && (
        <p>
          {credit.text}
          {credit.links.map((link) => (
            <span key={link.href}>
              , <a href={link.href}>{link.label}</a>
            </span>
          ))}
        </p>
      )}
      <p>
        플레이어: <a href="https://github.com/tunapanda/h5p-standalone">h5p-standalone</a>, 콘텐츠 유형: H5P
        Interactive Video, 글꼴: <a href="https://github.com/orioncactus/pretendard">Pretendard</a> (SIL OFL 1.1)
      </p>
      {SOURCE_URL && (
        <p>
          소스: <a href={SOURCE_URL}>{SOURCE_URL.replace(/^https?:\/\//, '')}</a>
        </p>
      )}
    </footer>
  );
}

// 사람 확인에 쓸 키. 실제 키가 있으면 그 키로 돌고, 없으면 Cloudflare 의 늘 통과하는 시험용 키로 돈다.
// 시험용 키일 때만 주소의 ?turnstile=block 같은 값으로 실패하는 경우를 볼 수 있다 (화면에는 고르는 곳이 없다).
const SCENARIO = (() => {
  const asked = parseScenario(window.location.search);
  return scenariosFor(Boolean(TURNSTILE_VERIFY_URL), TURNSTILE_KEYS).includes(asked) ? asked : 'pass';
})();
const CHALLENGE: ChallengeConfig = {
  sitekey: TURNSTILE_SITEKEY || TURNSTILE_SCENARIOS[SCENARIO].sitekey,
  verify: TURNSTILE_VERIFY_URL ? (token) => verifyOnServer(TURNSTILE_VERIFY_URL, token, SCENARIO) : undefined,
};

// 다른 화면 안에 넣어 띄운 것이면 보는 사람이 이 페이지의 주소를 고칠 수 없다.
const ADDRESSABLE = window.self === window.top;

export function App() {
  const [policy, setPolicy] = useState(() => parsePolicy(window.location.search));
  // 출제 번호. 주소에 ?seed=번호 가 있으면 그 구성으로 고정하고, 없으면 열 때마다 새로 뽑는다.
  const [draw, setDraw] = useState(() => {
    const pinned = parseSeed(window.location.search);
    return { seed: pinned ?? newSeed(), pinned: pinned !== null };
  });
  const [progress, setProgress] = useState<Progress | null>(null);
  const [blocked, setBlocked] = useState<BlockedAttempt[]>([]);
  const [suspicions, setSuspicions] = useState<Suspicion[]>([]);
  const [challenges, setChallenges] = useState<ChallengeEvent[]>([]);
  const [board, setBoard] = useState(EMPTY_BOARD);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const player = useRef<PlayerHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const source = useLessonSource(H5P_PATH, LESSON_URL);
  const page = source?.page ?? EMPTY_PAGE;
  const pool = page.pool;
  // 문제 은행이 있으면 구간마다 하나씩 뽑아 content.json 의 문항과 바꿔 끼운다. 없으면 패키지의 문항 그대로다.
  const content = useMemo(() => {
    if (!source) return null;
    if (!source.page.pool) return source.content;
    return applyDraw(source.content, source.page.pool, drawQuiz(source.page.pool, seededRandom(draw.seed)));
  }, [source, draw.seed]);
  const lesson = useMemo(() => (content ? toLesson(content) : EMPTY_LESSON), [content]);
  const heading = lesson.title ? [page.order && `[${page.order}]`, lesson.title].filter(Boolean).join(' ') : '';
  useEffect(() => {
    if (lesson.title) document.title = `${lesson.title}, LMS 인터랙티브 비디오 예제`;
  }, [lesson.title]);
  const notes = buildLessonNotes(policy, {
    duration: progress?.duration || lesson.endTime,
    questionTypes: lesson.rows.filter((row) => row.scored).map((row) => row.type),
  });

  // 고른 정책을 주소에 남겨서, 같은 설정으로 여는 링크를 그대로 공유할 수 있게 한다.
  // 출제 번호는 주소로 고정해 연 경우에만 남긴다. 늘 남기면 새로 고쳐도 같은 문제가 나온다.
  useEffect(() => {
    const query = [
      serializePolicy(policy),
      policy.challengeSuspicious && SCENARIO !== 'pass' ? `turnstile=${SCENARIO}` : '',
      draw.pinned ? `seed=${draw.seed}` : '',
    ]
      .filter(Boolean)
      .join('&');
    try {
      window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
    } catch {
      // 주소를 바꿀 수 없는 틀(sandbox) 안에서는 건너뛴다. 정책은 화면에서 그대로 바뀐다.
    }
  }, [policy, draw]);

  // 플레이어 안쪽의 오른쪽 버튼 메뉴는 컴포넌트가 막는다. 수강 화면의 나머지는 화면 쪽에서 같은 플래그로 막는다.
  useEffect(() => {
    if (policy.contextMenu) return;
    const block = (event: MouseEvent) => event.preventDefault();
    document.addEventListener('contextmenu', block);
    return () => document.removeEventListener('contextmenu', block);
  }, [policy.contextMenu]);

  const handleXapi = useCallback((statement: XapiStatement) => {
    setBoard((current) => addToBoard(current, statement));
    const entry: LogEntry = {
      id: nextId.current++,
      at: new Date().toTimeString().slice(0, 8),
      summary: describeStatement(statement),
      statement,
    };
    setEntries((current) => [entry, ...current].slice(0, MAX_LOG));
  }, []);
  const handleBlocked = useCallback((attempt: BlockedAttempt) => {
    setBlocked((current) => [...current, attempt]);
  }, []);
  const handleSuspicion = useCallback((suspicion: Suspicion) => {
    setSuspicions((current) => [...current, suspicion]);
  }, []);
  const handleChallenge = useCallback((event: ChallengeEvent) => {
    setChallenges((current) => [...current, event]);
  }, []);
  // 사람의 입력 없이 스크립트가 누르는 클릭을 흉내 낸다. 플레이어의 재생 단추를 element.click() 으로 누른다.
  // 이 단추를 누른 처리와 섞이지 않게 조금 뒤에 보낸다.
  const sendScriptedClick = () => {
    window.setTimeout(() => {
      const frame = stage.current?.querySelector('iframe')?.contentDocument;
      frame?.querySelector<HTMLElement>('.h5p-controls .h5p-play')?.click();
    }, 300);
  };
  // 다시 뽑으면 플레이어를 새로 만들고, 지금까지의 진도와 기록도 처음으로 돌린다.
  const redraw = () => {
    setDraw({ seed: newSeed(), pinned: false });
    setProgress(null);
    setBlocked([]);
    setSuspicions([]);
    setChallenges([]);
    setBoard(EMPTY_BOARD);
    setEntries([]);
  };

  const canJump = (seconds: number) =>
    policy.seek === 'free' ||
    (policy.seek === 'watched' && seconds <= (progress?.maxReached ?? 0));
  const jumpNote = policy.requireAnswer
    ? `${JUMP_NOTES[policy.seek]} 풀지 않은 문제가 앞에 있으면 그 문제로 되돌아갑니다.`
    : JUMP_NOTES[policy.seek];
  const jump = (seconds: number) => {
    if (!canJump(seconds)) return;
    // H5P 는 영상이 화면 밖에 있으면 재생을 멈춘다. 먼저 영상을 화면에 들이고,
    // 그것이 H5P 에 전해질 틈을 준 뒤에 옮겨야 재생이 이어진다.
    stage.current?.scrollIntoView({ block: 'nearest' });
    window.setTimeout(() => player.current?.jumpTo(seconds), 80);
  };

  return (
    <div className="room">
      <div className="room-main">
        <header className="navbar">
          <span className="navbar-back" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 12 12">
              <path fill="currentColor" d="M12 5.25H2.873l4.192-4.193L6 0 0 6l6 6 1.058-1.058L2.873 6.75H12v-1.5Z" />
            </svg>
          </span>
          <h1 className="navbar-title">{heading}</h1>
        </header>

        <div className="video-area" ref={stage}>
          {content && (
            <InteractiveVideoPlayer
              key={pool ? draw.seed : 'fixed'}
              ref={player}
              className="player"
              h5pPath={H5P_PATH}
              playerPath={PLAYER_PATH}
              content={pool ? content : undefined}
              policy={policy}
              frame={false}
              frameCss={PLAYER_THEME}
              onXapi={handleXapi}
              onProgress={setProgress}
              onBlocked={handleBlocked}
              onSuspicion={handleSuspicion}
              challenge={CHALLENGE}
              onChallenge={handleChallenge}
            />
          )}
        </div>

        <div className="scroll-area">
          <LessonNotes
            heading={heading}
            intro={lesson.intro}
            notes={notes}
            blocked={blocked}
            suspicionCount={suspicions.length}
          />

          <aside className="tools">
            <div className="tools-head">
              <h2 className="tools-title">예제 도구</h2>
              {H5P_DOWNLOAD_URL && (
                <a className="download" href={H5P_DOWNLOAD_URL} download>
                  .h5p 내려받기
                </a>
              )}
              <p>실제 수강 화면에는 없는 확인용 패널입니다.</p>
            </div>
            <PolicyPanel
              policy={policy}
              onChange={setPolicy}
              progress={progress}
              blocked={blocked}
              suspicions={suspicions}
              challenges={challenges}
              challengeTest={{
                onScriptedClick: sendScriptedClick,
                keys: TURNSTILE_KEYS,
                verified: Boolean(TURNSTILE_VERIFY_URL),
              }}
            />
            <ScoreCard board={board} />
            <EventLog entries={entries} onClear={() => setEntries([])} />
          </aside>

          <TimelineTable
            rows={lesson.rows}
            draw={
              pool && {
                seed: draw.seed,
                slots: pool.slots.length,
                questions: pool.slots.reduce((sum, slot) => sum + slot.variants.length, 0),
                addressable: ADDRESSABLE,
                onRedraw: redraw,
              }
            }
            canJump={canJump}
            onJump={jump}
            note={jumpNote}
          />
          <Credits className="credits narrow-only" credit={page.credit} />
        </div>
      </div>
      <Credits className="credits wide-only" credit={page.credit} />
    </div>
  );
}
