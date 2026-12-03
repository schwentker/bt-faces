import { useEffect, useRef, useState } from 'react';
import { fields, reviewKey, type Profile, type Review, type Reviews, type Status } from './roster';

function downloadCSV(profiles: Profile[], reviews: Reviews) {
  const headings = ['Name','Title','LinkedIn','Schools','Fun fact','Photo source','Status','Update notes', ...fields.map(([,label]) => label + ' checked')];
  const rows = profiles.map(profile => {
    const review = reviews[profile.id];
    return [
      profile.name,profile.title,profile.linkedin,profile.schools,profile.fact,profile.portraitSource,
      review?.status ?? profile.initialStatus,review?.notes ?? '',
      ...fields.map(([field]) => review?.checks?.[field] ? 'Yes' : 'No'),
    ];
  });
  const quote = (value: string) => {
    const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  const csv = '\uFEFF' + [headings,...rows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv],{ type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'bt-faces-review.csv';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url),1000);
}

const control = 'rounded-lg border border-slate-700 px-3 py-2 hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-400';
const tabs = [['directory','Directory'],['pending','Review'],['complete','Completed'],['excluded','Excluded']] as const;
type Tab = typeof tabs[number][0];

function Photo({ profile }: { profile: Profile }) {
  const [failed,setFailed] = useState(false);
  return (
    <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-800 text-xl font-bold">
      {profile.portrait && !failed
        ? <img alt="" src={profile.portrait} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-cover" />
        : profile.name.split(/\s+/).slice(0,2).map(word => word[0]).join('')}
    </div>
  );
}

export function RosterReview({ profiles, reviews, onChange, onClose }: {
  profiles: Profile[];
  reviews: Reviews;
  onChange: (reviews: Reviews) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('pending');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [feedback, setFeedback] = useState('');
  const latestReviews = useRef(reviews);
  const statusOf = (profile: Profile) => reviews[profile.id]?.status ?? profile.initialStatus;
  const visible = (profile: Profile, view: Tab) => view === 'directory'
    ? statusOf(profile) === 'complete' || (statusOf(profile) === 'pending' && !profile.scopeHold)
    : statusOf(profile) === view;
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const list = profiles.filter(profile => visible(profile,tab) &&
    normalize([profile.name,profile.title,profile.schools].join(' ')).includes(normalize(query.trim())));
  const active = list.find(profile => profile.id === selected) ?? list[0];

  const save = (profile: Profile, update: Review, message: string) => {
    const latest = latestReviews.current;
    const next = {...latest,[profile.id]:{...latest[profile.id],...update}};
    latestReviews.current = next;
    onChange(next);
    try {
      localStorage.setItem(reviewKey,JSON.stringify(next));
      setFeedback(message);
    } catch { setFeedback('Browser storage is unavailable. Export the CSV to save these changes.'); }
  };

  const move = (profile: Profile, status: Status) => {
    const label = {complete:'marked complete',pending:'returned to review',excluded:'removed from the directory'};
    save(profile,{status},`${profile.name} ${label[status]}.`);
    setSelected('');
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onClose} className={control}>Back to study</button>
        <button onClick={() => downloadCSV(profiles,reviews)} className={control}>Export review CSV</button>
      </div>
      <h1 className="text-3xl font-black text-white">BT Faces directory</h1>
      <nav aria-label="Directory views" className="flex flex-wrap gap-2">
        {tabs.map(([id,label]) => <button key={id} aria-pressed={id === tab} onClick={() => { setTab(id); setSelected(''); }} className={control + (id === tab ? ' bg-blue-900' : '')}>{label} ({profiles.filter(profile => visible(profile,id)).length})</button>)}
      </nav>
      <input type="search" aria-label="Search profiles" placeholder="Search people, titles, or schools" value={query} onChange={event => setQuery(event.target.value)} className={control + ' w-full bg-slate-900'} />
      {list.length === 0 && <p className="text-slate-400">{query ? 'No matching profiles.' : 'No profiles in this view.'}</p>}
      {tab === 'directory' && <div className="grid gap-3 sm:grid-cols-2">
        {list.map(profile => <article key={profile.id} className="glass flex gap-3 rounded-xl p-4">
          <Photo profile={profile} />
          <div className="min-w-0">
            <h2 className="font-bold">{profile.name}</h2><p className="text-sm text-slate-400">{profile.title}</p>
            <button className="mt-1 text-blue-300 underline" onClick={() => { setSelected(profile.id); setTab(statusOf(profile)); }}>Open profile</button>
          </div>
        </article>)}
      </div>}
      {tab !== 'directory' && active && (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div aria-label="Profiles in this view" className="flex max-h-52 flex-col gap-1 overflow-auto sm:max-h-[65vh]">
            {list.map(profile => <button key={profile.id} aria-pressed={profile.id === active.id} className={control + ' text-left'} onClick={() => setSelected(profile.id)}>{profile.name}</button>)}
          </div>
          <ReviewCard key={active.id} profile={active} review={reviews[active.id] ?? {}} status={statusOf(active)} save={save} move={move} />
        </div>
      )}
      <p role="status" className="text-sm text-slate-400">{feedback}</p>
    </section>
  );
}

type SpeechSession = {
  lang: string; onend: (() => void) | null; onerror: (() => void) | null;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  start(): void; stop(): void; abort(): void;
};

function ReviewCard({ profile, review, status, save, move }: {
  profile: Profile;
  review: Review;
  status: Status;
  save: (profile: Profile, update: Review, message: string) => void;
  move: (profile: Profile, status: Status) => void;
}) {
  const [session,setSession] = useState<SpeechSession | null>(null);
  const [voiceStatus,setVoiceStatus] = useState('');
  const notesInput = useRef<HTMLTextAreaElement>(null);
  const speechWindow = window as Window & { SpeechRecognition?: new () => SpeechSession; webkitSpeechRecognition?: new () => SpeechSession };
  const Speech = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
  useEffect(() => () => {
    if (!session) return;
    session.onresult = session.onerror = session.onend = null;
    session.abort();
  },[session]);

  const dictate = () => {
    if (session) { session.stop(); return; }
    if (!Speech) return;
    const speech = new Speech();
    speech.lang = 'en-US';
    speech.onend = () => setSession(null);
    speech.onerror = () => setVoiceStatus('Dictation unavailable. Try keyboard dictation or type your note.');
    speech.onresult = event => {
      const transcript = Array.from(event.results).filter(result => result.isFinal).map(result => result[0].transcript.trim()).join(' ');
      if (!transcript) return;
      const notes = notesInput.current;
      if (!notes) return;
      const updated = [notes.value.trimEnd(),transcript].filter(Boolean).join(' ');
      save(profile,{notes:updated},'Dictated note saved.');
    };
    try {
      speech.start();
      setVoiceStatus('');
      setSession(speech);
    } catch { setVoiceStatus('Dictation could not start. Try keyboard dictation or type your note.'); }
  };

  return (
    <article className="glass min-w-0 space-y-4 rounded-xl p-5">
      <div className="flex items-center gap-4">
        <Photo profile={profile} />
        <div><h2 className="text-2xl font-bold">{profile.name}</h2><p className="text-slate-400">{profile.title}</p></div>
      </div>
      {profile.linkedin && <a className="text-blue-300 underline" href={profile.linkedin} target="_blank" rel="noreferrer">Open LinkedIn to check link</a>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt>School</dt><dd>{profile.schools || 'Unverified'}</dd>
        <dt>Fun fact</dt><dd>{profile.fact || 'Unverified'}</dd>
        {profile.portraitSource && <><dt>Photo</dt><dd><a className="text-blue-300 underline" href={profile.portraitSource} target="_blank" rel="noreferrer">Source</a></dd></>}
      </dl>
      {profile.flag && <p className="rounded-lg bg-amber-950/60 p-3 text-sm text-amber-200">{profile.flag}</p>}
      <fieldset className="grid gap-2 rounded-lg border border-slate-700 p-3">
        <legend>Checked fields</legend>
        {fields.map(([id,label]) => <label key={id}><input type="checkbox" checked={Boolean(review.checks?.[id])} onChange={event => save(profile,{checks:{...review.checks,[id]:event.target.checked}},'Checklist saved.')} /> {label}</label>)}
      </fieldset>
      <label htmlFor="review-notes" className="block">Update notes</label>
      <textarea ref={notesInput} id="review-notes" className="min-h-24 w-full rounded-lg border border-slate-700 bg-slate-900 p-3" value={review.notes ?? ''} onChange={event => save(profile,{notes:event.target.value},'Notes saved.')} />
      {Speech ? <button className={control} onClick={dictate}>{session ? 'Stop dictation' : 'Dictate note'}</button> : <p className="text-sm text-slate-400">You can use your device’s keyboard dictation in the notes field.</p>}
      {voiceStatus && <p role="status">{voiceStatus}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button className={control + ' bg-blue-900'} onClick={() => move(profile,status === 'pending' ? 'complete' : 'pending')}>{status === 'pending' ? 'Mark complete' : 'Return to review'}</button>
        {status !== 'excluded' && <label><input type="checkbox" checked={false} onChange={event => { if (event.target.checked) move(profile,'excluded'); }} /> Remove from directory</label>}
      </div>
    </article>
  );
}
