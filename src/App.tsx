// 미리보기 화면. 플레이어 옆에 제어 패널, 문항 구성, 점수, xAPI 기록을 붙여 놓았다.
// 자체 서비스에 넣을 때 필요한 것은 player/ 폴더뿐이고, demo/ 는 이 화면을 위한 것이다.
import { useCallback, useEffect, useRef, useState } from 'react';

import { EventLog, type LogEntry } from './demo/EventLog.tsx';
import { PolicyPanel } from './demo/PolicyPanel.tsx';
import { ScoreCard } from './demo/ScoreCard.tsx';
import { TimelineTable } from './demo/TimelineTable.tsx';
import { useTimeline } from './demo/useTimeline.ts';
import { EMPTY_BOARD, type XapiStatement, addToBoard, describeStatement } from './demo/xapi.ts';
import { InteractiveVideoPlayer, type PlayerHandle } from './player/InteractiveVideoPlayer.tsx';
import { type PlayerPolicy, parsePolicy, serializePolicy } from './player/policy.ts';
import type { BlockedAttempt, Progress } from './player/types.ts';

// scripts/build-h5p.mjs 가 public/ 아래에 만들어 둔 폴더
const H5P_PATH = './h5p';
const PLAYER_PATH = './player';
const MAX_LOG = 200;

const JUMP_NOTES: Record<PlayerPolicy['seek'], string> = {
  free: '이동을 누르면 그 문항이 나오기 1초 전으로 갑니다.',
  watched: '탐색이 "본 곳까지만"이라 이미 본 구간의 문항으로만 이동할 수 있습니다.',
  locked: '탐색이 잠겨 있어 이동할 수 없습니다.',
};

export function App() {
  const [policy, setPolicy] = useState(() => parsePolicy(window.location.search));
  const [progress, setProgress] = useState<Progress | null>(null);
  const [blocked, setBlocked] = useState<BlockedAttempt[]>([]);
  const [board, setBoard] = useState(EMPTY_BOARD);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const player = useRef<PlayerHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const rows = useTimeline(H5P_PATH);

  // 고른 정책을 주소에 남겨서, 같은 설정으로 여는 링크를 그대로 공유할 수 있게 한다.
  useEffect(() => {
    const query = serializePolicy(policy);
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  }, [policy]);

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
  const jump = (seconds: number) => {
    if (player.current?.jumpTo(seconds)) {
      stage.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div className="page">
      <header className="top">
        <div>
          <p className="eyebrow">LMS 인터랙티브 비디오 예제, H5P Interactive Video + React</p>
          <h1>베리 스무디 만들기 퀴즈</h1>
          <p className="lede">
            과일 영상 위에 퀴즈를 얹은 예제입니다. 재생하면 정해진 시점에 문제가 나오고, 풀 때마다 xAPI
            이벤트가 쌓입니다. 오른쪽 패널에서 탐색, 배속, 자막, 전체 화면을 켜고 끌 수 있습니다.
          </p>
        </div>
        <a className="download" href="./berry-smoothie-quiz.h5p" download>
          .h5p 내려받기
        </a>
      </header>

      <main className="layout">
        <div className="stage">
          <div ref={stage}>
            <InteractiveVideoPlayer
              ref={player}
              className="player"
              h5pPath={H5P_PATH}
              playerPath={PLAYER_PATH}
              policy={policy}
              onXapi={handleXapi}
              onProgress={setProgress}
              onBlocked={handleBlocked}
            />
          </div>
          <TimelineTable rows={rows} canJump={canJump} onJump={jump} note={JUMP_NOTES[policy.seek]} />
        </div>

        <aside className="side">
          <PolicyPanel policy={policy} onChange={setPolicy} progress={progress} blocked={blocked} />
          <ScoreCard board={board} />
          <EventLog entries={entries} onClear={() => setEntries([])} />
        </aside>
      </main>

      <footer>
        영상: “Berry Smoothie” by Joanna Siemek,{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>,{' '}
        <a href="https://vimeo.com/68264542">vimeo.com/68264542</a>. 플레이어:{' '}
        <a href="https://github.com/tunapanda/h5p-standalone">h5p-standalone</a>. 콘텐츠 유형: H5P
        Interactive Video. 소스:{' '}
        <a href="https://github.com/KimHG1995/lms-interactive-video-example">
          github.com/KimHG1995/lms-interactive-video-example
        </a>
        .
      </footer>
    </div>
  );
}
