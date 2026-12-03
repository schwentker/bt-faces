import type { Person } from './types';

export type Status = 'pending' | 'complete' | 'excluded';
export const fields = [
  ['linkedin', 'LinkedIn URL'], ['photo', 'Photo'], ['title', 'Title'], ['affiliation', 'Company affiliation'],
] as const;
type Field = typeof fields[number][0];
export type Review = { status?: Status; checks?: Partial<Record<Field, boolean>>; notes?: string };
export type Reviews = Record<string, Review>;

export interface Profile {
  id: string;
  name: string;
  title: string;
  linkedin: string;
  schools: string;
  fact: string;
  portrait: string;
  portraitSource: string;
  photoFromPDF: boolean;
  scopeHold: boolean;
  initialStatus: Status;
  flag: string;
  sources: { title: string; school: string; fact: string };
}

export const reviewKey = 'bt-faces.review.v1';
export function loadReviews(): Reviews {
  try {
    const stored = JSON.parse(localStorage.getItem(reviewKey) || '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch { return {}; }
}

export function toPerson(profile: Profile): Person {
  const factSource = profile.sources.fact;
  return {
    id: profile.id, full_name: profile.name, title: profile.title, organization: 'Basis Theory',
    linkedin_url: profile.linkedin || null, github_login: null, schools: profile.schools ? profile.schools.split('; ') : [],
    working_on: '', links: [], packs: [],
    unverified: [...(!profile.schools ? ['schools'] : []), ...(!profile.fact ? ['fun_facts'] : [])],
    sources: Object.values(profile.sources).filter(value => value.startsWith('https://')),
    as_of: '2026-12-02',
    fun_facts: profile.fact && factSource ? [{ kind: 'other', text: profile.fact, source: factSource }] : [],
    image: {
      url: profile.portrait || null, license: null, credit: null, source: profile.portraitSource || null,
      kind: profile.photoFromPDF ? 'private' : profile.portrait ? 'hotlink' : 'none',
    },
  };
}
