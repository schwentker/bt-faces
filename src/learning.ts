// Learning logic: Leitner boxes, question building, pool picking.
// Pure functions only, so they are easy to test (Phase 6).
import type { Person } from './types';

export type Mode =
  | 'face-to-name'
  | 'title-to-face'
  | 'face-to-title'
  | 'fact-to-person'
  | 'working-to-person'
  | 'school-to-person';

export const TITLE_MODES: Mode[] = ['title-to-face', 'face-to-title'];
/** Modes that show a face: only people with a usable face photo can be asked about. */
export const FACE_MODES: Mode[] = ['face-to-name', 'face-to-title', 'title-to-face'];
const anyone = () => true;

// --- Leitner boxes ---
// Box 1 = new or missed (always due). A correct answer moves a person up one box
// and schedules the next review further out. A miss sends them back to box 1.
export interface Record_ { box: number; due: number; seen: number; misses: number }
export type Progress = Record<string, Record_>;

export const MAX_BOX = 5;
export const LEARNED_BOX = 4;
// Days until due, indexed by box.
const INTERVAL_DAYS = [0, 0, 1, 3, 7, 21];
const DAY = 86_400_000;
const STORAGE_KEY = 'bt-faces-progress-v1';

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Progress) : {};
  } catch {
    return {};
  }
}

export function saveProgress(p: Progress) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch { /* private mode: progress just won't persist */ }
}

export function recordAnswer(p: Progress, id: string, correct: boolean, now: number): Progress {
  const prev = p[id] ?? { box: 1, due: 0, seen: 0, misses: 0 };
  const box = correct ? Math.min(MAX_BOX, prev.box + 1) : 1;
  return {
    ...p,
    [id]: {
      box,
      due: now + INTERVAL_DAYS[box] * DAY,
      seen: prev.seen + 1,
      misses: prev.misses + (correct ? 0 : 1)
    }
  };
}

export const isLearned = (r?: Record_) => !!r && r.box >= LEARNED_BOX;
export const isDue = (r: Record_ | undefined, now: number) => !r || r.due <= now;
export const learnedCount = (people: Person[], p: Progress) => people.filter(x => isLearned(p[x.id])).length;
export const dueCount = (people: Person[], p: Progress, now: number) => people.filter(x => isDue(p[x.id], now)).length;

export function resetProgress(p: Progress, people: Person[]): Progress {
  const next = { ...p };
  for (const x of people) delete next[x.id];
  return next;
}

// --- Utilities ---
export const shuffle = <T,>(array: T[]): T[] => {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Does this text give the answer away by containing a part of the person's name?
function leaksName(text: string, p: Person): boolean {
  const t = text.toLowerCase();
  return p.full_name.split(/\s+/).some(part => part.length >= 3 && t.includes(part.toLowerCase()));
}

const usableFacts = (p: Person) => p.fun_facts.filter(f => f.text && !leaksName(f.text, p));

// --- Who can be asked about in each mode ---
export function eligibleFor(all: Person[], mode: Mode, hasFace: (p: Person) => boolean = anyone): Person[] {
  // People without a usable face photo sit out the face modes (quarantine).
  const people = FACE_MODES.includes(mode) ? all.filter(hasFace) : all;
  switch (mode) {
    case 'face-to-name': return people;
    case 'title-to-face':
    case 'face-to-title': return people.filter(p => p.title);
    case 'fact-to-person': return people.filter(p => usableFacts(p).length > 0);
    // Many people share the same generic text (for example the same repo), which would make the answer ambiguous.
    case 'working-to-person': return people.filter(p => p.working_on && !leaksName(p.working_on, p) && all.filter(q => q.working_on === p.working_on).length === 1);
    case 'school-to-person': return people.filter(p => p.schools.length > 0);
  }
}

// --- Pick the people for a game: due and low-box first, then the soonest due. ---
export function pickPool(eligible: Person[], progress: Progress, n: number, now: number): Person[] {
  const rank = (p: Person): [number, number] => {
    const r = progress[p.id];
    return isDue(r, now) ? [0, r ? r.box : 0] : [1, r.due];
  };
  return shuffle(eligible)
    .sort((a, b) => {
      const [ga, va] = rank(a);
      const [gb, vb] = rank(b);
      return ga - gb || va - vb;
    })
    .slice(0, n);
}

// --- Build one question ---
export interface Question {
  /** Text shown for the photo-free modes. null for face and title modes. */
  prompt: string | null;
  options: Person[];
}

const optionKey = (p: Person, mode: Mode) => (mode === 'face-to-title' ? p.title : p.full_name);

export function makeQuestion(target: Person, people: Person[], mode: Mode, hasFace: (p: Person) => boolean = anyone): Question {
  let prompt: string | null = null;
  if (mode === 'fact-to-person') {
    const f = shuffle(usableFacts(target))[0];
    prompt = f ? f.text : null;
  } else if (mode === 'working-to-person') prompt = target.working_on;
  else if (mode === 'school-to-person') prompt = target.schools.join('; ');

  let source = TITLE_MODES.includes(mode) ? people.filter(p => p.title) : people;
  // Title to Face shows a face on every option, so options also need a usable face photo.
  if (mode === 'title-to-face') source = source.filter(hasFace);
  let others = source.filter(p => p.id !== target.id);
  // A school quiz must not offer another person from the same school.
  if (mode === 'school-to-person') others = others.filter(p => !p.schools.some(s => target.schools.includes(s)));
  if (mode === 'working-to-person') others = others.filter(p => p.working_on !== target.working_on);

  const seen = new Set([optionKey(target, mode)]);
  const distractors: Person[] = [];
  // Never show a woman's name next to a man's face or the reverse: same-gender
  // options first, then people whose gender is unknown. If the target's gender
  // is unknown, anyone can be an option.
  const tiers = target.gender
    ? [others.filter(p => p.gender === target.gender), others.filter(p => !p.gender)]
    : [others];
  for (const tier of tiers) {
    for (const p of shuffle(tier)) {
      if (distractors.length >= 3) break;
      const k = optionKey(p, mode);
      if (!seen.has(k)) { seen.add(k); distractors.push(p); }
    }
  }
  return { prompt, options: shuffle([target, ...distractors]) };
}
