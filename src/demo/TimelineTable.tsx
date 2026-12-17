import type { TimelineRow } from './useLessonContent.ts';

/** 문제 은행에서 뽑은 구성일 때의 정보 */
export interface DrawInfo {
  /** 이번 출제 번호. 주소에 ?seed=번호 를 붙이면 같은 구성으로 열린다. */
  seed: number;
  slots: number;
  questions: number;
  /** 보는 사람이 이 페이지의 주소를 고칠 수 있는지. 다른 화면 안에 넣어 띄운 것이면 false */
  addressable: boolean;
  onRedraw: () => void;
}

interface Props {
  rows: TimelineRow[];
  draw?: DrawInfo | null;
  /** 지금 정책에서 그 시각으로 갈 수 있는지 */
  canJump: (seconds: number) => boolean;
  onJump: (seconds: number) => void;
  note: string;
}

export function TimelineTable({ rows, draw, canJump, onJump, note }: Props) {
  return (
    <section className="card timeline">
      <h2>문항 구성</h2>
      {draw ? (
        <>
          <p className="hint">
            문제 은행(구간 {draw.slots}개, 문제 {draw.questions}개)에서 구간마다 하나씩, 유형이 겹치지 않게 뽑은
            구성입니다. 새로 고칠 때마다 다시 뽑습니다. {note}
          </p>
          <p className="draw">
            <span>
              출제 번호 <strong>{draw.seed}</strong>
            </span>
            <button className="jump" type="button" onClick={draw.onRedraw}>
              다시 뽑기
            </button>
            {draw.addressable && (
              <small>
                주소에 <code>?seed={draw.seed}</code> 를 붙이면 같은 구성으로 열립니다.
              </small>
            )}
          </p>
        </>
      ) : (
        <p className="hint">content.json 에서 읽어 온 목록입니다. {note}</p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>시점</th>
              <th>유형</th>
              <th>내용</th>
              <th>동작</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td className="time">{row.time}</td>
                <td>{row.type}</td>
                <td>{row.title}</td>
                <td>
                  {row.tags.map((tag) => (
                    <span key={tag.label} className={`tag ${tag.kind}`}>
                      {tag.label}
                    </span>
                  ))}
                </td>
                <td>
                  <button
                    className="jump"
                    type="button"
                    disabled={!canJump(row.jumpTo)}
                    onClick={() => onJump(row.jumpTo)}
                  >
                    이동
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
