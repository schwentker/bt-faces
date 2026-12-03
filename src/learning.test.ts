import { beforeEach, describe, expect, it } from 'vitest';
import type { Person } from './types';
import {
  eligibleFor, isDue, isLearned, learnedCount, loadProgress, makeQuestion, pickPool,
  recordAnswer, resetProgress, saveProgress, LEARNED_BOX
} from './learning';
import type { Mode, Progress } from './learning';

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const MODES: Mode[] = ['face-to-name', 'title-to-face', 'face-to-title', 'fact-to-person', 'working-to-person', 'school-to-person'];

const person = (id: string, over: Partial<Person> = {}): Person => ({
  id, full_name: `Person ${id}`, organization: 'Basis Theory', title: `Title ${id}`, gender: null,
  linkedin_url: null, github_login: null, schools: [], working_on: '', fun_facts: [], links: [],
  image: { url: null, license: null, credit: null, source: null }, packs: ['t'], unverified: [], sources: [], as_of: '2026-11-07',
  ...over
});
const fixtures = (ids: string[]) => ids.map(id => person(id, {
  working_on: `Unique work ${id}`,
  fun_facts: [{ kind: 'other', text: `Fact number ${id}`, source: 's' }],
  schools: [`School ${id}`]
}));
const small = fixtures(['a', 'b', 'c', 'd', 'e']);
const PEOPLE = fixtures(Array.from({length: 66}, (_, index) => String(index + 1)));

describe('Leitner scheduler', () => {
  it('moves up one box per correct answer and schedules later reviews', () => {
    let p: Progress = {};
    p = recordAnswer(p, 'a', true, NOW);
    expect(p.a.box).toBe(2);
    expect(p.a.due).toBe(NOW + 1 * DAY);
    p = recordAnswer(p, 'a', true, NOW);
    expect(p.a.due).toBe(NOW + 3 * DAY);
    p = recordAnswer(p, 'a', true, NOW);
    expect(p.a.box).toBe(LEARNED_BOX);
    expect(isLearned(p.a)).toBe(true);
    expect(p.a.due).toBe(NOW + 7 * DAY);
  });
  it('caps at box 5 and sends a miss back to box 1, due now', () => {
    let p: Progress = {};
    for (let i = 0; i < 9; i++) p = recordAnswer(p, 'a', true, NOW);
    expect(p.a.box).toBe(5);
    p = recordAnswer(p, 'a', false, NOW);
    expect(p.a).toMatchObject({ box: 1, due: NOW, misses: 1 });
    expect(isDue(p.a, NOW)).toBe(true);
    expect(isLearned(p.a)).toBe(false);
  });
  it('treats unseen people as due and resting people as not due', () => {
    expect(isDue(undefined, NOW)).toBe(true);
    const p = recordAnswer({}, 'a', true, NOW);
    expect(isDue(p.a, NOW)).toBe(false);
    expect(isDue(p.a, NOW + 2 * DAY)).toBe(true);
  });
  it('counts learned people and resets only the given people', () => {
    let p: Progress = {};
    for (let i = 0; i < 3; i++) { p = recordAnswer(p, 'a', true, NOW); p = recordAnswer(p, 'b', true, NOW); }
    expect(learnedCount(small, p)).toBe(2);
    p = resetProgress(p, [small[0]]);
    expect(learnedCount(small, p)).toBe(1);
    expect(p.a).toBeUndefined();
  });
});

describe('progress storage', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.assign(globalThis, {
      localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } }
    });
  });
  it('round-trips and survives bad data', () => {
    expect(loadProgress()).toEqual({});
    const p = recordAnswer({}, 'a', true, NOW);
    saveProgress(p);
    expect(loadProgress()).toEqual(p);
    localStorage.setItem('bt-faces-progress-v1', '{not json');
    expect(loadProgress()).toEqual({});
  });
});

describe('pickPool', () => {
  it('puts missed and new people before resting people', () => {
    let p: Progress = {};
    for (let i = 0; i < 4; i++) p = recordAnswer(p, 'a', true, NOW);
    p = recordAnswer(p, 'b', false, NOW);
    const pool = pickPool(small, p, 3, NOW);
    expect(pool).toHaveLength(3);
    expect(pool.map(x => x.id)).not.toContain('a');
  });
  it('fills with the soonest-due resting people when too few are due', () => {
    let p: Progress = {};
    for (const id of ['a', 'b', 'c', 'd', 'e']) p = recordAnswer(p, id, true, NOW);
    const pool = pickPool(small, p, 5, NOW);
    expect(pool).toHaveLength(5);
  });
  it('never returns more than the eligible count', () => {
    expect(pickPool(small, {}, 10, NOW)).toHaveLength(5);
  });
});

describe('eligibleFor', () => {
  it('title modes skip people with no title', () => {
    const set = [person('x', { title: '' }), person('y')];
    expect(eligibleFor(set, 'title-to-face').map(p => p.id)).toEqual(['y']);
    expect(eligibleFor(set, 'face-to-title').map(p => p.id)).toEqual(['y']);
  });
  it('fact mode skips facts that contain the name', () => {
    const set = [person('x', { full_name: 'Ada Lovelace', fun_facts: [{ kind: 'book', text: 'Ada wrote a book', source: 's' }] })];
    expect(eligibleFor(set, 'fact-to-person')).toHaveLength(0);
  });
  it('working-on mode skips shared text', () => {
    const set = [person('x', { working_on: 'same' }), person('y', { working_on: 'same' }), person('z', { working_on: 'own' })];
    expect(eligibleFor(set, 'working-to-person').map(p => p.id)).toEqual(['z']);
  });
});

function checkQuestions(set: Person[], mode: Mode) {
  for (const t of eligibleFor(set, mode)) {
    // Repeat: options are shuffled, so one run could pass by luck.
    for (let i = 0; i < 5; i++) {
      const q = makeQuestion(t, set, mode);
      const ids = q.options.map(o => o.id);
      expect(new Set(ids).size, `${mode} ${t.id} duplicate option`).toBe(ids.length);
      expect(ids, `${mode} ${t.id} answer missing`).toContain(t.id);
      const labels = q.options.map(o => (mode === 'face-to-title' ? o.title : o.full_name));
      expect(new Set(labels).size, `${mode} ${t.id} duplicate label`).toBe(labels.length);
      if (t.gender) for (const o of q.options) if (o.gender) expect(o.gender, `${mode} ${t.id} gender mix`).toBe(t.gender);
      if (mode === 'school-to-person') for (const o of q.options) if (o.id !== t.id) expect(o.schools.some(s => t.schools.includes(s))).toBe(false);
      if (mode === 'fact-to-person' || mode === 'working-to-person' || mode === 'school-to-person') expect(q.prompt).toBeTruthy();
      if (q.prompt && mode !== 'school-to-person') {
        for (const part of t.full_name.split(/\s+/)) if (part.length >= 3) expect(q.prompt.toLowerCase()).not.toContain(part.toLowerCase());
      }
    }
  }
}

describe('makeQuestion', () => {
  for (const mode of MODES) {
    it(`${mode}: valid questions on a 5-person fixture`, () => checkQuestions(small, mode));
    it(`${mode}: valid questions on a 66-person fixture`, () => checkQuestions(PEOPLE, mode));
  }
  it('keeps options gender-matched when genders are known', () => {
    const set = [
      ...['m1', 'm2', 'm3', 'm4'].map(id => person(id, { gender: 'male' })),
      ...['f1', 'f2', 'f3', 'f4'].map(id => person(id, { gender: 'female' }))
    ];
    for (let i = 0; i < 20; i++) {
      const q = makeQuestion(set[0], set, 'face-to-name');
      expect(q.options.every(o => o.gender === 'male')).toBe(true);
    }
  });
  it('returns fewer than 4 options rather than repeating when the pack is tiny', () => {
    const q = makeQuestion(small[0], small.slice(0, 2), 'face-to-name');
    expect(q.options).toHaveLength(2);
  });
});

describe('face quarantine', () => {
  const faced = (id: string, face: boolean) => person(id, { image: { url: `faces/${id}.png`, license: null, credit: null, source: null, kind: 'private', face } });
  const set = [faced('a', true), faced('b', true), faced('c', false), faced('d', true), faced('e', false), faced('f', true)];
  const hasFace = (p: Person) => p.image.face !== false;
  it('keeps people without a usable face out of face modes only', () => {
    for (const m of ['face-to-name', 'face-to-title', 'title-to-face'] as Mode[]) {
      expect(eligibleFor(set, m, hasFace).map(p => p.id)).toEqual(['a', 'b', 'd', 'f']);
    }
    expect(eligibleFor(set, 'face-to-name')).toHaveLength(6);
  });
  it('never shows a non-face as an option in Title to Face', () => {
    for (let i = 0; i < 30; i++) {
      const q = makeQuestion(set[0], set, 'title-to-face', hasFace);
      expect(q.options.every(hasFace)).toBe(true);
    }
  });
  it('still lets non-face people be name options in Face to Name', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) for (const o of makeQuestion(set[0], set, 'face-to-name', hasFace).options) seen.add(o.id);
    expect(seen.has('c') || seen.has('e')).toBe(true);
  });
});
