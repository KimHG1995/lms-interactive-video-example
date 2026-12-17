// content.json 과 lesson.json 을 읽어 화면에 쓸 내용(제목, 소개, "문항 구성" 표, 차시, 출처)으로 바꾼다.
// 영상과 문제를 바꾸면 h5p-content/ 만 고치면 되고, 화면 쪽 문구는 여기서 따라 바뀐다.
import { useEffect, useState } from 'react';

import type { PoolVariant, QuestionPool } from '../quiz/draw.ts';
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

export const EMPTY_LESSON: LessonContent = { title: '', intro: '', endTime: 0, rows: [] };

/** content.json 의 인터랙션에서 화면이 읽는 부분 */
interface Interaction extends PoolVariant {
  displayType?: 'button' | 'poster';
  pause?: boolean;
  action: PoolVariant['action'] & { metadata?: { title?: string }; params?: { behaviour?: { type?: string } } };
  adaptivity?: { wrong?: { seekTo?: number } };
}

export interface ContentJson {
  interactiveVideo: {
    video?: { startScreenOptions?: { title?: string; shortStartDescription?: string } };
    assets: { interactions: Interaction[]; endscreens?: { time: number }[] };
  };
}

/** lesson.json. scripts/build-h5p.mjs 가 묶음의 meta.lesson 과 문제 은행으로 만든다. */
export interface LessonPage {
  /** 몇 교시 몇 차시인지. 예: 1교시 1차시 */
  order: string;
  /** 화면 아래에 적는 영상 출처 */
  credit: { text: string; links: { label: string; href: string }[] } | null;
  /** 문제 은행. 없으면 content.json 의 문항이 그대로 나온다. */
  pool: QuestionPool | null;
}

export const EMPTY_PAGE: LessonPage = { order: '', credit: null, pool: null };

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
      const multiple = machineName === 'H5P.MultiChoice' && it.action.params?.behaviour?.type === 'multi';
      return {
        key: it.action.subContentId,
        time: `${clock(it.duration.from)} ~ ${clock(it.duration.to)}`,
        type: multiple ? '객관식(복수 선택)' : (TYPES[machineName] ?? it.action.library),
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

export function toLesson(content: ContentJson): LessonContent {
  const start = content.interactiveVideo.video?.startScreenOptions;
  return {
    title: start?.title ?? '',
    intro: start?.shortStartDescription ?? '',
    endTime: content.interactiveVideo.assets.endscreens?.[0]?.time ?? 0,
    rows: toRows(content),
  };
}

export interface LessonSource {
  /** 패키지에 든 content.json 그대로 */
  content: ContentJson;
  page: LessonPage;
}

/** content.json 과 lesson.json 을 읽는다. 다 읽기 전에는 null. lesson.json 이 없으면 빈 값으로 둔다. */
export function useLessonSource(h5pPath: string, lessonUrl: string): LessonSource | null {
  const [source, setSource] = useState<LessonSource | null>(null);
  useEffect(() => {
    let cancelled = false;
    const content = fetch(`${h5pPath}/content/content.json`).then((response) => response.json() as Promise<ContentJson>);
    const page = fetch(lessonUrl)
      .then((response) => (response.ok ? (response.json() as Promise<Partial<LessonPage>>) : {}))
      .catch(() => ({}));
    Promise.all([content, page])
      .then(([loadedContent, loadedPage]) => {
        if (!cancelled) setSource({ content: loadedContent, page: { ...EMPTY_PAGE, ...loadedPage } });
      })
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [h5pPath, lessonUrl]);
  return source;
}
