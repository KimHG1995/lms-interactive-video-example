// 미리보기 화면. 실제 수강 화면(위쪽 제목 막대, 영상, 그 아래 안내)의 모양을 따르고,
// 예제 확인용 패널(플레이어 제어, 점수, xAPI 기록, 문항 구성)을 덧붙였다.
// 자체 서비스에 넣을 때 필요한 것은 player/ 폴더뿐이고, demo/ 는 이 화면을 위한 것이다.
import { useCallback, useEffect, useRef, useState } from 'react';

import { EventLog, type LogEntry } from './demo/EventLog.tsx';
import { LessonNotes } from './demo/LessonNotes.tsx';
import { buildLessonNotes } from './demo/lessonNotes.ts';
import { playerTheme } from './demo/playerTheme.ts';
import { PolicyPanel } from './demo/PolicyPanel.tsx';
import { ScoreCard } from './demo/ScoreCard.tsx';
import { H5P_DOWNLOAD_URL, SOURCE_URL } from './demo/site.ts';
import { TimelineTable } from './demo/TimelineTable.tsx';
import { useLessonContent } from './demo/useLessonContent.ts';
import { EMPTY_BOARD, type XapiStatement, addToBoard, describeStatement } from './demo/xapi.ts';
import { InteractiveVideoPlayer, type PlayerHandle } from './player/InteractiveVideoPlayer.tsx';
import { type PlayerPolicy, parsePolicy, serializePolicy } from './player/policy.ts';
import type { BlockedAttempt, Progress } from './player/types.ts';

// scripts/build-h5p.mjs 가 public/ 아래에 만들어 둔 폴더
const H5P_PATH = './h5p';
const PLAYER_PATH = './player';
const MAX_LOG = 200;
// 몇 교시 몇 차시인지는 실제 서비스에서 LMS 가 내려 주는 값이다. 제목은 H5P 콘텐츠에서 읽는다.
const LESSON_ORDER = '1교시 1차시';
// 글꼴 파일은 public/fonts/ 에 둔다. 없으면 시스템 글꼴로 보인다.
const PLAYER_THEME = playerTheme(new URL('./fonts/pretendard/PretendardVariable.woff2', document.baseURI).href);

const JUMP_NOTES: Record<PlayerPolicy['seek'], string> = {
  free: '이동을 누르면 그 문항이 나오기 1초 전으로 갑니다.',
  watched: '탐색이 "본 곳까지만"이라 이미 본 구간의 문항으로만 이동할 수 있습니다.',
  locked: '탐색이 잠겨 있어 이동할 수 없습니다.',
};

function Credits({ className }: { className: string }) {
  return (
    <footer className={className}>
      <p>
        영상: “Berry Smoothie” by Joanna Siemek,{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>,{' '}
        <a href="https://vimeo.com/68264542">vimeo.com/68264542</a>
      </p>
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

export function App() {
  const [policy, setPolicy] = useState(() => parsePolicy(window.location.search));
  const [progress, setProgress] = useState<Progress | null>(null);
  const [blocked, setBlocked] = useState<BlockedAttempt[]>([]);
  const [board, setBoard] = useState(EMPTY_BOARD);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const player = useRef<PlayerHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const lesson = useLessonContent(H5P_PATH);
  const heading = lesson.title ? `[${LESSON_ORDER}] ${lesson.title}` : '';
  const notes = buildLessonNotes(policy, {
    duration: progress?.duration || lesson.endTime,
    questionTypes: lesson.rows.filter((row) => row.scored).map((row) => row.type),
  });

  // 고른 정책을 주소에 남겨서, 같은 설정으로 여는 링크를 그대로 공유할 수 있게 한다.
  useEffect(() => {
    const query = serializePolicy(policy);
    try {
      window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
    } catch {
      // 주소를 바꿀 수 없는 틀(sandbox) 안에서는 건너뛴다. 정책은 화면에서 그대로 바뀐다.
    }
  }, [policy]);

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

  const canJump = (seconds: number) =>
    policy.seek === 'free' ||
    (policy.seek === 'watched' && seconds <= (progress?.maxWatched ?? 0));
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
          <InteractiveVideoPlayer
            ref={player}
            className="player"
            h5pPath={H5P_PATH}
            playerPath={PLAYER_PATH}
            policy={policy}
            frame={false}
            frameCss={PLAYER_THEME}
            onXapi={handleXapi}
            onProgress={setProgress}
            onBlocked={handleBlocked}
          />
        </div>

        <div className="scroll-area">
          <LessonNotes heading={heading} intro={lesson.intro} notes={notes} blocked={blocked} />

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
            <PolicyPanel policy={policy} onChange={setPolicy} progress={progress} blocked={blocked} />
            <ScoreCard board={board} />
            <EventLog entries={entries} onClear={() => setEntries([])} />
          </aside>

          <TimelineTable rows={lesson.rows} canJump={canJump} onJump={jump} note={jumpNote} />
          <Credits className="credits narrow-only" />
        </div>
      </div>
      <Credits className="credits wide-only" />
    </div>
  );
}
