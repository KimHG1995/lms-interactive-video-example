import { type ScoreBoard, boardTotal } from './xapi.ts';

export function ScoreCard({ board }: { board: ScoreBoard }) {
  const total = boardTotal(board);
  let note = '아직 채점된 문항이 없습니다.';
  if (total.submitted) note = '답안을 제출했습니다. 전체 만점 기준 점수입니다.';
  else if (total.answered > 0) {
    note = `채점된 문항 ${total.answered}개 기준입니다. 제출하면 전체 만점 기준으로 바뀝니다.`;
  }

  return (
    <section className="card">
      <h2>점수</h2>
      <div className="score-now">
        {total.raw} <small>/ {total.max}점</small>
      </div>
      <p className="hint">{note}</p>
    </section>
  );
}
