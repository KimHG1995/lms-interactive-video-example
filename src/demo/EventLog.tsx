import { useState } from 'react';

import type { StatementSummary, XapiStatement } from './xapi.ts';

export interface LogEntry {
  id: number;
  /** 받은 시각 (HH:MM:SS) */
  at: string;
  summary: StatementSummary;
  statement: XapiStatement;
}

interface Props {
  entries: LogEntry[];
  onClear: () => void;
}

export function EventLog({ entries, onClear }: Props) {
  const [onlyScored, setOnlyScored] = useState(false);
  const shown = onlyScored ? entries.filter((entry) => entry.summary.score) : entries;

  return (
    <section className="card">
      <div className="log-head">
        <h2>xAPI 이벤트</h2>
        <label>
          <input
            type="checkbox"
            checked={onlyScored}
            onChange={(event) => setOnlyScored(event.target.checked)}
          />{' '}
          채점만
        </label>
        <button className="ghost" type="button" onClick={onClear}>
          지우기
        </button>
      </div>
      {entries.length === 0 && <p className="empty">영상을 재생하고 문제를 풀면 여기에 기록됩니다.</p>}
      <ol className="events">
        {shown.map(({ id, at, summary, statement }) => {
          const meta = [at, summary.verb];
          if (summary.response !== undefined) meta.push(`응답 ${JSON.stringify(summary.response)}`);
          return (
            <li key={id} className={`ev ${summary.tone}`}>
              <div className="ev-head">
                <span className="verb">{summary.verbLabel}</span>
                <span className="name">{summary.nested ? `↳ ${summary.name}` : summary.name}</span>
                {summary.score && (
                  <span className="pts">
                    {summary.score.raw} / {summary.score.max}
                  </span>
                )}
              </div>
              <div className="ev-meta">{meta.join(', ')}</div>
              <details>
                <summary>문장 보기</summary>
                <pre>{JSON.stringify(statement, null, 2)}</pre>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
