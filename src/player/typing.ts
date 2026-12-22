// 글을 적는 문항(빈칸 채우기)의 답이 사람 손으로 적힌 것인지 두 방향에서 본다.
//
//   1. 제출 때 대조  빈칸에 든 글이 입력 이벤트로 설명되는가. 스크립트가 value 를 직접 넣으면 이벤트가 하나도
//                    나지 않으므로, 마지막으로 이벤트를 본 때의 글과 지금의 글을 맞춰 보는 수밖에 없다.
//   2. 입력 순간     이벤트는 났지만 모양이 사람의 타자와 다른가. 스크립트가 만든 이벤트, 키 없이 한 번에 들어온
//                    여러 글자, 조합 없이 들어온 한글, 사람 손보다 빠르거나 지나치게 고른 키 간격.
//
// 여기서는 판단만 한다. 이벤트를 듣고 전하는 일은 suspicionWatch.ts 가 한다.
// suspicion.ts 와 마찬가지로 어림짐작이다. 음성 입력, 글을 대신 넣어 주는 도구(문구 자동 입력, 글 고침 확장 프로그램)가
// 걸릴 수 있고, 조합 과정까지 흉내 내며 간격을 흩뜨리는 자동 입력은 걸리지 않는다.
import type { SuspicionKind } from './suspicion.ts';

/** 빈칸에 든 글을 보고 짚는 의심 */
export type TextSuspicion = Extract<
  SuspicionKind,
  'silent-text' | 'scripted-text' | 'inserted-text' | 'uncomposed-hangul' | 'pasted-text'
>;

/** 키 간격을 보고 짚는 의심 */
export type KeySuspicion = Extract<SuspicionKind, 'fast-keys' | 'regular-keys'>;

export interface TextFinding {
  kind: TextSuspicion;
  /** 들어온 글자 수. 글 자체는 남기지 않는다 */
  value: number;
}

export interface KeyFinding {
  kind: KeySuspicion;
  /** fast-keys 는 이어진 간격 가운데 가장 긴 것(ms), regular-keys 는 가장 긴 간격과 짧은 간격의 차이(ms) */
  value: number;
}

/** 빈칸에서 난 input 이벤트 */
export interface InputSample {
  /** 사용자 입력에서 나온 이벤트인지 (event.isTrusted) */
  trusted: boolean;
  /** InputEvent.inputType. 없으면 빈 문자열 */
  inputType: string;
  /** InputEvent.data. 없으면 빈 문자열 */
  data: string;
  /** 자판이 글자를 조합하는 중인지 (InputEvent.isComposing) */
  composing: boolean;
  /** 이벤트가 난 뒤 빈칸에 든 글 */
  value: string;
}

export interface KeySample {
  /** 어느 키인지. 자판의 자리(event.code)를 쓰고, 없으면 event.key */
  key: string;
  /** 누르고 있어서 되풀이된 것인지 (event.repeat) */
  repeat: boolean;
}

export interface TypingOptions {
  /**
   * 손으로 누르는 자판을 쓰는 기기인지. 화면 자판은 낱말을 통째로 넣고 한글을 조합 이벤트 없이 넣기도 하며
   * 키 이벤트의 시각도 믿기 어려워서, 아니면 이벤트의 모양과 키 간격은 보지 않는다.
   */
  physicalKeyboard?: boolean;
  /** 키 누름 사이가 이 시간(ms)보다 짧으면 사람 손보다 빠른 것으로 본다. */
  fastGap?: number;
  /** 빠른 누름이 이 횟수만큼 이어지면 알린다. */
  fastRun?: number;
  /** 간격들의 차이가 이 값(ms) 이하면 지나치게 고른 것으로 본다. */
  regularSpread?: number;
  /** 고른 누름이 이 횟수만큼 이어지면 알린다. */
  regularRun?: number;
  /** 이 시간(ms)보다 오래 쉬면 앞의 타자와 잇지 않는다. */
  burst?: number;
}

interface Ledger {
  /** 마지막으로 이벤트를 봤을 때 빈칸에 든 글 */
  value: string;
  /** 이 빈칸에서 이미 알린 의심. 글자마다 되풀이해 알리지 않는다 */
  reported: Set<TextSuspicion>;
}

const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uA960-\uA97F\uAC00-\uD7FF]/;
const LETTER = /[\p{L}\p{N}]/gu;
const MODIFIER = /^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^(CapsLock|AltGraph|Fn|FnLock)$/;
const META = /^(Meta|OS)/;

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

/** 사람이 세는 글자 수. 여러 부호가 묶인 그림 글자도 하나로 센다. */
function count(text: string): number {
  return segmenter ? [...segmenter.segment(text)].length : Array.from(text).length;
}

/** 글자와 숫자의 수. 기호와 그림 글자는 세지 않는다. */
const letters = (text: string) => text.match(LETTER)?.length ?? 0;

/** 문항이 채점하며 스스로 다듬는 만큼은 같은 글로 본다 (&nbsp; 를 공백으로, 앞뒤 공백 떼기). */
const tidy = (text: string) => text.replace(/&nbsp;/g, ' ').trim();

export function createTypingTracker(options: TypingOptions = {}) {
  const {
    physicalKeyboard = true,
    fastGap = 30,
    fastRun = 4,
    regularSpread = 10,
    regularRun = 6,
    burst = 1000,
  } = options;

  const ledgers = new WeakMap<object, Ledger>();
  const ledgerOf = (field: object): Ledger => {
    let ledger = ledgers.get(field);
    if (!ledger) {
      // 처음 보는 빈칸은 비어 있던 것으로 친다. 문항은 빈칸을 비운 채로 낸다.
      ledger = { value: '', reported: new Set() };
      ledgers.set(field, ledger);
    }
    return ledger;
  };
  /** 같은 빈칸에서 처음 짚는 의심이면 참 */
  const first = (ledger: Ledger, kind: TextSuspicion) => {
    if (ledger.reported.has(kind)) return false;
    ledger.reported.add(kind);
    return true;
  };

  const classify = (sample: InputSample): TextSuspicion | null => {
    if (!sample.trusted) return tidy(sample.value) === '' ? null : 'scripted-text';
    if (sample.inputType === 'insertFromPaste' || sample.inputType === 'insertFromDrop') return 'pasted-text';
    // 조합 중인 글, 지우기, 글 고침은 사람의 입력이다. 키 하나에 글자 하나가 오는 insertText 만 본다.
    if (!physicalKeyboard || sample.composing || sample.inputType !== 'insertText') return null;
    if (letters(sample.data) >= 2) return 'inserted-text';
    return HANGUL.test(sample.data) ? 'uncomposed-hangul' : null;
  };

  /** 눌려 있는 키. 앞의 키를 떼기 전에 다음 키를 누르는 것은 사람의 타자다 */
  const held = new Set<string>();
  let lastDown = Number.NEGATIVE_INFINITY;
  /** 뗀 뒤에 누르기가 fastGap 안에서 이어진 횟수와 그 간격 가운데 가장 긴 것 */
  let fast = { count: 0, worst: 0, reported: false };
  /** 서로 차이가 regularSpread 안인 최근 간격들 */
  let even: number[] = [];
  let evenReported = false;

  return {
    /** 빈칸이 화면에 보임. 처음 보는 빈칸이면 그때 든 글을 기준으로 삼는다. */
    seen(field: object, value: string): void {
      if (!ledgers.has(field)) ledgers.set(field, { value, reported: new Set() });
    },
    /** 빈칸에서 input 이벤트가 남. 모양이 사람의 타자와 다르면 그 종류를 돌려준다. */
    input(field: object, sample: InputSample): TextFinding | null {
      const ledger = ledgerOf(field);
      const before = ledger.value;
      // 알린 것도 본 것으로 친다. 맞춰 볼 때 같은 글을 또 알리지 않는다.
      ledger.value = sample.value;
      const kind = classify(sample);
      if (!kind || !first(ledger, kind)) return null;
      if (kind === 'scripted-text') return { kind, value: count(tidy(sample.value)) };
      return { kind, value: count(sample.data) || Math.max(count(sample.value) - count(before), 0) };
    },
    /** 빈칸에 지금 든 글을 마지막으로 본 글과 맞춰 본다. 이벤트 없이 바뀌었으면 알린다. */
    settle(field: object, value: string): TextFinding | null {
      const ledger = ledgerOf(field);
      if (tidy(value) === tidy(ledger.value)) return null;
      ledger.value = value;
      if (tidy(value) === '') {
        // 다시 풀기로 문항이 스스로 비운 것이다. 다음 답은 새로 본다.
        ledger.reported.clear();
        return null;
      }
      return first(ledger, 'silent-text') ? { kind: 'silent-text', value: count(tidy(value)) } : null;
    },
    /** 키가 눌림. at 은 이벤트가 생긴 시각(event.timeStamp)이다. 처리한 시각을 쓰면 화면이 밀릴 때 간격이 뭉친다. */
    keyDown(sample: KeySample, at: number): KeyFinding | null {
      if (!physicalKeyboard || sample.repeat || MODIFIER.test(sample.key)) return null;
      const overlapped = held.size > 0;
      held.add(sample.key);
      const gap = at - lastDown;
      lastDown = at;

      let finding: KeyFinding | null = null;
      if (gap < fastGap && !overlapped) {
        fast.count += 1;
        fast.worst = Math.max(fast.worst, gap);
        if (fast.count >= fastRun && !fast.reported) {
          fast.reported = true;
          finding = { kind: 'fast-keys', value: Math.round(fast.worst) };
        }
      } else {
        fast = { count: 1, worst: 0, reported: false };
      }

      if (gap >= fastGap && gap <= burst) {
        even.push(gap);
        while (Math.max(...even) - Math.min(...even) > regularSpread) {
          even.shift();
          evenReported = false;
        }
        if (even.length >= regularRun - 1 && !evenReported) {
          evenReported = true;
          finding ??= { kind: 'regular-keys', value: Math.round(Math.max(...even) - Math.min(...even)) };
        }
      } else {
        even = [];
        evenReported = false;
      }
      return finding;
    },
    /** 키가 떼어짐 */
    keyUp(key: string): void {
      // macOS 는 Command 를 누른 동안 다른 키의 keyup 을 주지 않는다. Command 를 떼면 그동안 누른 키도 뗀 것으로 친다.
      if (META.test(key)) held.clear();
      else held.delete(key);
    },
    /** 창을 떠나거나 플레이어가 가려져서 키를 뗐는지 알 수 없게 됨 */
    release(): void {
      held.clear();
    },
  };
}

export type TypingTracker = ReturnType<typeof createTypingTracker>;
