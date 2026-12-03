// Data model for BT Faces.
// People and packs live in src/data/*.json (no database). New people arrive
// through scripts/import-people.mjs, which writes to data/staging/ for review.

export type FactKind = 'book' | 'patent' | 'app' | 'store' | 'talk' | 'other';

export interface FunFact {
  kind: FactKind;
  text: string;
  url?: string;
  /** Where the fact was confirmed. Required: no source, no fact. */
  source: string;
}

export interface PersonLink {
  label: string;
  url: string;
  kind: 'site' | 'store' | 'book' | 'code' | 'social' | 'project' | 'other';
}

export interface PersonImage {
  /** null means the app shows initials. */
  url: string | null;
  /** e.g. "CC BY-SA 4.0". "none stated" for hotlinked profile pictures. */
  license: string | null;
  /** licensed: clear license, safe to host. hotlink: public profile picture linked from its source, no license. private: a photo saved locally from a profile for private study use, rights not cleared, shown only when built with VITE_PRIVATE_PHOTOS=on. none: initials. */
  kind?: 'licensed' | 'hotlink' | 'private' | 'none';
  /** false: the saved image is not a usable face (logo, identicon, illustration, or face hidden). The app shows initials and keeps the person out of face modes until a real photo arrives. */
  face?: boolean;
  /** Size and time of the inbox file last imported, so re-running the importer keeps review flags. */
  inbox_stamp?: string;
  credit: string | null;
  source: string | null;
}

export interface Person {
  /** Stable slug, e.g. "ilya-grigorik". */
  id: string;
  full_name: string;
  organization: string;
  title: string;
  /** Quiz aid only: keeps answer options gender-matched. null means unknown. Draft from names, review before relying on it. */
  gender?: 'male' | 'female' | null;
  linkedin_url: string | null;
  github_login: string | null;
  schools: string[];
  working_on: string;
  fun_facts: FunFact[];
  links: PersonLink[];
  image: PersonImage;
  /** Pack ids this person belongs to. */
  packs: string[];
  /** Field names not yet confirmed from a public source. */
  unverified: string[];
  sources: string[];
  /** Date the record was last checked, YYYY-MM-DD. */
  as_of: string;
}

export interface Pack {
  id: string;
  name: string;
  description: string;
  target_size: number;
}
