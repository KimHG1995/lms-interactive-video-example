// content.json 을 읽어 화면에 쓸 내용(제목, 소개, "문항 구성" 표)으로 바꾼다.
// 영상과 문제를 바꾸면 h5p-content/ 만 고치면 되고, 화면 쪽 문구는 여기서 따라 바뀐다.
import { useEffect, useState } from 'react';

import { clock } from './format.ts';

export interface TimelineRow {
  key: string;
  time: string;
  type: string;
  title: string;
  tags: { label: string; kind: '' | 'plain' | 'branch' }[];
  /** "이동" 을 눌렀을 때 갈 시각 (초) */
  jumpTo: number;
  /** 채점되는 문항인지. 텍스트 같은 안내와 제출 화면은 false */
  scored: boolean;
}

export interface LessonContent {
  /** 시작 화면의 제목 */
  title: string;
  /** 시작 화면의 짧은 소개 */
  intro: string;
  /** 제출 화면이 뜨는 시각 (초). 영상 길이를 알기 전에 대신 쓴다. 없으면 0 */
  endTime: number;
  rows: TimelineRow[];
}

const EMPTY: LessonContent = { title: '', intro: '', endTime: 0, rows: [] };

interface Interaction {
  duration: { from: number; to: number };
  displayType: 'button' | 'poster';
  pause?: boolean;
  action: { library: string; subContentId: string; metadata?: { title?: string } };
  adaptivity?: { wrong?: { seekTo?: number } };
}

interface ContentJson {
  interactiveVideo: {
    video?: { startScreenOptions?: { title?: string; shortStartDescription?: string } };
    assets: { interactions: Interaction[]; endscreens?: { time: number }[] };
  };
}

/** 채점하지 않는 안내용 콘텐츠 유형 */
const INFO_ONLY = new Set(['H5P.Text', 'H5P.Table', 'H5P.Link', 'H5P.Image', 'H5P.Audio', 'H5P.Nil', 'H5P.IVHotspot']);

const TYPES: Record<string, string> = {
  'H5P.Text': '텍스트 팝업',
  'H5P.MultiChoice': '객관식',
  'H5P.TrueFalse': '참/거짓',
  'H5P.Blanks': '빈칸 채우기',
  'H5P.DragText': '단어 끌어다 놓기',
  'H5P.SingleChoiceSet': '단일 선택 묶음',
  'H5P.Summary': '요약',
};

function toRows({ interactiveVideo: { assets } }: ContentJson): TimelineRow[] {
  const rows = [...assets.interactions]
    .sort((a, b) => a.duration.from - b.duration.from)
    .map((it): TimelineRow => {
      const tags: TimelineRow['tags'] = [
        { label: it.displayType === 'poster' ? '영상 위에 펼침' : '버튼', kind: '' },
        { label: it.pause ? '영상 멈춤' : '계속 재생', kind: 'plain' },
      ];
      const seekTo = it.adaptivity?.wrong?.seekTo;
      if (seekTo !== undefined) tags.push({ label: `오답이면 ${clock(seekTo)} 로`, kind: 'branch' });
      const machineName = it.action.library.split(' ')[0] ?? it.action.library;
      return {
        key: it.action.subContentId,
        time: `${clock(it.duration.from)} ~ ${clock(it.duration.to)}`,
        type: TYPES[machineName] ?? it.action.library,
        title: it.action.metadata?.title ?? '',
        tags,
        // 문항이 나오기 1초 전부터 보여 준다.
        jumpTo: Math.max(0, it.duration.from - 1),
        scored: !INFO_ONLY.has(machineName),
      };
    });
  for (const end of assets.endscreens ?? []) {
    rows.push({
      key: `end-${end.time}`,
      time: clock(end.time),
      type: '제출 화면',
      title: '문항별 점수와 답안 제출',
      tags: [{ label: '영상 멈춤', kind: 'plain' }],
      // 끝 시각으로 곧장 가면 제출 화면이 뜨지 않아서, 여기도 1초 전부터 재생한다.
      jumpTo: Math.max(0, end.time - 1),
      scored: false,
    });
  }
  return rows;
}

function toLesson(content: ContentJson): LessonContent {
  const start = content.interactiveVideo.video?.startScreenOptions;
  return {
    title: start?.title ?? '',
    intro: start?.shortStartDescription ?? '',
    endTime: content.interactiveVideo.assets.endscreens?.[0]?.time ?? 0,
    rows: toRows(content),
  };
}

export function useLessonContent(h5pPath: string): LessonContent {
  const [lesson, setLesson] = useState(EMPTY);
  useEffect(() => {
    let cancelled = false;
    fetch(`${h5pPath}/content/content.json`)
      .then((response) => response.json() as Promise<ContentJson>)
      .then((content) => {
        if (!cancelled) setLesson(toLesson(content));
      })
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [h5pPath]);
  return lesson;
}
