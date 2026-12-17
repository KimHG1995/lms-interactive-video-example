// 영상 아래의 안내 영역. 교육 내용, 필독사항, 조작 주의 세 덩어리로 나뉜다.
// 문구는 lessonNotes.ts 가 지금 정책에서 만들어 준다.
import type { ReactNode } from 'react';

import type { BlockedAttempt } from '../player/types.ts';
import type { LessonNotes as LessonNotesText } from './lessonNotes.ts';

function BookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2ZM6 4h5v8l-2.5-1.5L6 12V4Z"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M10.667 2H7.88A2.006 2.006 0 0 0 6 .667c-.867 0-1.6.56-1.88 1.333H1.333C.6 2 0 2.6 0 3.333v9.334C0 13.4.6 14 1.333 14h9.334C11.4 14 12 13.4 12 12.667V3.333C12 2.6 11.4 2 10.667 2ZM6 2c.367 0 .667.3.667.667 0 .366-.3.666-.667.666a.669.669 0 0 1-.667-.666C5.333 2.3 5.633 2 6 2ZM4.667 11.333 2 8.667l.94-.94 1.727 1.72L9.06 5.053 10 6l-5.333 5.333Z"
      />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg width="14" height="12" viewBox="0 0 24 22" aria-hidden="true">
      <path fill="currentColor" d="M0 21h24L12 0 0 21Zm13.1-3.3h-2.2v-2.2h2.2v2.2Zm0-4.4h-2.2V8.9h2.2v4.4Z" />
    </svg>
  );
}

function Note({
  tone,
  icon,
  title,
  children,
}: {
  tone: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={`note ${tone}`}>
      <h2 className="note-head">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

interface Props {
  /** 차시 제목. 예: [1교시 1차시] 베리 스무디 만들기 */
  heading: string;
  /** 콘텐츠의 짧은 소개 */
  intro: string;
  notes: LessonNotesText;
  blocked: BlockedAttempt[];
  /** 자동 조작으로 의심되어 기록한 입력의 수 */
  suspicionCount: number;
}

function Dashes({ lines }: { lines: string[] }) {
  return (
    <ul className="note-body dashes">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

export function LessonNotes({ heading, intro, notes, blocked, suspicionCount }: Props) {
  return (
    <div className="notes">
      <Note tone="lesson" icon={<BookIcon />} title="교육 내용">
        <p className="note-title">{heading}</p>
        <div className="note-body">
          {intro && <p>{intro}</p>}
          <p>{notes.composition}</p>
        </div>
        <ul className="badges" aria-label="적용 중인 수강 제한">
          {notes.badges.length === 0 && <li className="badge off">수강 제한 없음</li>}
          {notes.badges.map((badge) => (
            <li key={badge} className="badge">
              {badge}
            </li>
          ))}
        </ul>
      </Note>

      <Note tone="must" icon={<CheckIcon />} title="교육수강 필독사항">
        <Dashes lines={notes.must} />
      </Note>

      <Note tone="warning" icon={<WarningIcon />} title="기기 조작시 주의!">
        <Dashes lines={notes.warnings} />
        {blocked.length > 0 && <p className="note-body blocked-count">지금까지 막은 조작 {blocked.length}회</p>}
        {suspicionCount > 0 && (
          <p className="note-body blocked-count">자동 조작으로 의심되어 기록한 입력 {suspicionCount}건</p>
        )}
      </Note>
    </div>
  );
}
