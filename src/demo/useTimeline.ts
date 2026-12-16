// content.json 을 읽어 "문항 구성" 표에 쓸 목록으로 바꾼다.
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
}

interface Interaction {
  duration: { from: number; to: number };
  displayType: 'button' | 'poster';
  pause?: boolean;
  action: { library: string; subContentId: string; metadata?: { title?: string } };
  adaptivity?: { wrong?: { seekTo?: number } };
}

interface ContentJson {
  interactiveVideo: {
    assets: { interactions: Interaction[]; endscreens?: { time: number }[] };
  };
}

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
    });
  }
  return rows;
}

export function useTimeline(h5pPath: string): TimelineRow[] {
  const [rows, setRows] = useState<TimelineRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch(`${h5pPath}/content/content.json`)
      .then((response) => response.json() as Promise<ContentJson>)
      .then((content) => {
        if (!cancelled) setRows(toRows(content));
      })
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [h5pPath]);
  return rows;
}
