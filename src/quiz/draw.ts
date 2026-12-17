// 문제 은행에서 이번에 낼 문제를 뽑는다.
// 영상의 구간(slot)마다 여러 문제(variant)를 준비해 두고, 열 때마다 구간에서 하나씩 고른다.
// 한 번에 같은 문제 유형이 되도록 겹치지 않게 골라서, 열 때마다 문제도 푸는 방식도 달라진다.
// 화면이 없는 순수한 계산이라 서버에서도 그대로 쓸 수 있다 (실제 서비스에서는 서버가 뽑고 기록하는 편이 맞다).

/** 문제 하나. Interactive Video 의 인터랙션 그대로다 (나오는 시각, 위치, 문제 내용). */
export interface PoolVariant {
  duration: { from: number; to: number };
  action: { library: string; subContentId: string };
  [key: string]: unknown;
}

export interface PoolSlot {
  /** 구간 이름. 예: 'definition' */
  id: string;
  /** 이 구간에서 낼 수 있는 문제들. 이 가운데 하나가 나온다. */
  variants: PoolVariant[];
}

export interface QuestionPool {
  slots: PoolSlot[];
}

/** 번호(seed)가 같으면 같은 순서로 수를 내는 난수기 (mulberry32). 0 이상 1 미만의 수를 돌려준다. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** 새 출제 번호. 화면에 적고 불러 주기 쉽게 여섯 자리 수로 한다. */
export function newSeed(random: () => number = Math.random): number {
  return 100000 + Math.floor(random() * 900000);
}

/** 주소의 ?seed=번호 를 읽는다. 없거나 자연수가 아니면 null */
export function parseSeed(search: string): number | null {
  const value = new URLSearchParams(search).get('seed');
  return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}

/** 문제 유형. 라이브러리 이름에서 버전을 뗀 것 (예: H5P.MultiChoice) */
const typeOf = (variant: PoolVariant) => variant.action.library.split(' ')[0] ?? variant.action.library;

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** 구간마다 문제 하나씩을 뽑아 구간 순서대로 돌려준다. 문제가 없는 구간은 건너뛴다. */
export function drawQuiz(pool: QuestionPool, random: () => number): PoolVariant[] {
  const slots = pool.slots.filter((slot) => slot.variants.length > 0);
  const typeCount = (slot: PoolSlot) => new Set(slot.variants.map(typeOf)).size;
  // 고를 수 있는 유형이 적은 구간부터 정한다. 그래야 여유 있는 구간이 남은 유형을 맡아 겹침이 줄어든다.
  const order = shuffled(slots, random).sort((a, b) => typeCount(a) - typeCount(b));
  const used = new Map<string, number>();
  const picked = new Map<PoolSlot, PoolVariant>();
  for (const slot of order) {
    const count = (variant: PoolVariant) => used.get(typeOf(variant)) ?? 0;
    const fewest = Math.min(...slot.variants.map(count));
    const candidates = slot.variants.filter((variant) => count(variant) === fewest);
    const choice = candidates[Math.floor(random() * candidates.length)] as PoolVariant;
    picked.set(slot, choice);
    used.set(typeOf(choice), fewest + 1);
  }
  return slots.map((slot) => picked.get(slot) as PoolVariant);
}

interface ContentLike {
  interactiveVideo: { assets: { interactions: PoolVariant[] } };
}

/**
 * 콘텐츠(content.json)에서 문제 은행에 속한 문항을 빼고 뽑은 문항을 넣는다.
 * 은행에 없는 인터랙션(안내 팝업 등)은 그대로 둔다. 원본은 바꾸지 않고 새 객체를 돌려준다.
 */
export function applyDraw<T extends ContentLike>(content: T, pool: QuestionPool, drawn: readonly PoolVariant[]): T {
  const pooled = new Set(pool.slots.flatMap((slot) => slot.variants.map((variant) => variant.action.subContentId)));
  const { interactiveVideo } = content;
  const kept = interactiveVideo.assets.interactions.filter((item) => !pooled.has(item.action.subContentId));
  const interactions = [...kept, ...drawn].sort((a, b) => a.duration.from - b.duration.from);
  return {
    ...content,
    interactiveVideo: { ...interactiveVideo, assets: { ...interactiveVideo.assets, interactions } },
  };
}
