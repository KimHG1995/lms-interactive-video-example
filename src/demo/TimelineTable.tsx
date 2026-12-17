import type { TimelineRow } from './useLessonContent.ts';

interface Props {
  rows: TimelineRow[];
  /** 지금 정책에서 그 시각으로 갈 수 있는지 */
  canJump: (seconds: number) => boolean;
  onJump: (seconds: number) => void;
  note: string;
}

export function TimelineTable({ rows, canJump, onJump, note }: Props) {
  return (
    <section className="card timeline">
      <h2>문항 구성</h2>
      <p className="hint">content.json 에서 읽어 온 목록입니다. {note}</p>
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
