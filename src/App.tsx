import { useState, useEffect, useMemo } from 'react';
import type { ElementType, ReactNode } from 'react';
import {
  Users, ChevronRight, CheckCircle2,
  XCircle, Target, Brain, BookOpen,
  Linkedin, GraduationCap, Wrench, Link as LinkIcon, AlertTriangle,
  Lightbulb, Hammer, School, Trophy
} from 'lucide-react';
import type { Person } from './types';
import { RosterReview } from './RosterReview';
import { loadReviews, toPerson, type Profile, type Reviews } from './roster';
import confetti from 'canvas-confetti';
import {
  eligibleFor, pickPool, makeQuestion, loadProgress, saveProgress, recordAnswer,
  learnedCount, dueCount, resetProgress
} from './learning';
import type { Mode, Progress, Question } from './learning';

const MAX_ROUNDS = 10;
// Hotlinked profile pictures (no license) can be switched off at build time: VITE_HOTLINK_AVATARS=off.
const HOTLINK_AVATARS = import.meta.env.VITE_HOTLINK_AVATARS !== 'off';
const hasFace = (p: Person) => Boolean(p.image.url && p.image.face !== false &&
  (p.image.kind !== 'hotlink' || HOTLINK_AVATARS));
const photoSrc = (url: string) => /^(?:https?:|data:)/.test(url) ? url : import.meta.env.BASE_URL + url;


const formatUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
// Stable hue per person so initials avatars are distinguishable.
const hueFor = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

// --- Avatar: licensed photo if present, otherwise local initials ---
function PhotoAvatar({ member, size = 'md' }: { member: Person; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const [imgError, setImgError] = useState(false);
  const sizeClasses = { sm: 'w-12 h-12 text-base', md: 'w-20 h-20 text-2xl', lg: 'w-32 h-32 text-4xl', xl: 'w-48 h-48 text-6xl' };
  const showPhoto = hasFace(member) && !imgError;
  const hue = hueFor(member.id);

  return (
    <div className={`${sizeClasses[size]} photo-frame rounded-full overflow-hidden flex-shrink-0 bg-slate-700 shadow-xl`}>
      {showPhoto ? (
        <img src={photoSrc(member.image.url!)} alt={member.full_name} referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" onError={() => setImgError(true)} />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center font-black text-white"
          style={{ background: `linear-gradient(135deg, hsl(${hue} 55% 38%), hsl(${(hue + 40) % 360} 60% 28%))` }}
          aria-label={member.full_name}
        >
          {initials(member.full_name)}
        </div>
      )}
    </div>
  );
}

// --- Detail card shared by quiz reveal and study mode ---
function PersonDetails({ person }: { person: Person }) {
  const unverified = new Set(person.unverified);
  return (
    <div className="text-left space-y-4">
      <div>
        <h3 className="text-3xl font-black text-white leading-tight">{person.full_name}</h3>
        <p className="text-blue-400 font-bold text-lg">
          {person.title || 'Title not confirmed'}
          {unverified.has('title') && <UnverifiedTag />}
        </p>
        <p className="text-slate-400 font-semibold uppercase tracking-wider text-xs mt-1">{person.organization}</p>
      </div>

      {person.working_on && (
        <DetailRow icon={Wrench} label="Working on at Basis Theory">
          {person.working_on}
          {unverified.has('working_on') && <UnverifiedTag />}
        </DetailRow>
      )}

      {person.schools.length > 0 && (
        <DetailRow icon={GraduationCap} label="School">
          {person.schools.join('; ')}
          {unverified.has('schools') && <UnverifiedTag />}
        </DetailRow>
      )}

      {person.fun_facts.length > 0 && (
        <div className="bg-slate-900/40 rounded-2xl p-4 border border-white/5">
          <p className="text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
            Fun facts{unverified.has('fun_facts') && <UnverifiedTag />}
          </p>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            {person.fun_facts.map((f, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-[10px] font-black uppercase text-blue-400/70 mt-1 w-12 flex-shrink-0">{f.kind}</span>
                <span>
                  {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline decoration-blue-500/30 underline-offset-4 hover:text-white">{f.text}</a> : f.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasFace(person) && person.image.credit && (
        <p className="text-[10px] text-slate-500">Photo: {person.image.credit}{person.image.license ? ` (license: ${person.image.license})` : ''}</p>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {person.linkedin_url && (
          <a href={person.linkedin_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-400 hover:text-white transition-colors font-bold text-sm">
            <Linkedin className="w-4 h-4" />
            <span className="underline decoration-blue-500/30 underline-offset-4">{formatUrl(person.linkedin_url)}</span>
            {unverified.has('linkedin_url') && <UnverifiedTag />}
          </a>
        )}
        {person.links.map(l => (
          <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-400 hover:text-white transition-colors font-bold text-sm">
            <LinkIcon className="w-4 h-4" />
            <span className="underline decoration-blue-500/30 underline-offset-4">{l.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function DetailRow({ icon: Icon, label, children }: { icon: ElementType; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 text-sm text-slate-300">
      <Icon className="w-4 h-4 mt-0.5 text-slate-500 flex-shrink-0" />
      <div><span className="text-slate-500 font-bold mr-2">{label}:</span>{children}</div>
    </div>
  );
}

function UnverifiedTag() {
  return (
    <span title="Not yet confirmed from a public source" className="inline-flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[10px] font-black uppercase tracking-wider align-middle">
      <AlertTriangle className="w-3 h-3" /> unverified
    </span>
  );
}

// Clock read lives outside components so render stays pure.
const now = () => Date.now();

const MODE_INFO: { id: Mode; title: string; desc: string; icon: ElementType }[] = [
  { id: 'face-to-name', title: 'Face → Name', desc: 'See a face, guess the name', icon: Users },
  { id: 'title-to-face', title: 'Title → Face', desc: 'See a job title, find the person', icon: Target },
  { id: 'face-to-title', title: 'Face → Title', desc: 'See a face, guess their role', icon: Brain },
  { id: 'fact-to-person', title: 'Fact → Person', desc: 'No photo needed: who did this?', icon: Lightbulb },
  { id: 'working-to-person', title: 'Working on → Person', desc: 'No photo needed: who works on this?', icon: Hammer },
  { id: 'school-to-person', title: 'School → Person', desc: 'No photo needed: who studied here?', icon: School }
];
const PROMPT_LABEL: Partial<Record<Mode, string>> = {
  'fact-to-person': 'Fun fact',
  'working-to-person': 'Working on at Basis Theory',
  'school-to-person': 'School'
};

export default function App() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [reviews, setReviews] = useState<Reviews>(loadReviews);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    if (import.meta.env.DEV) {
      fetch(import.meta.env.BASE_URL + 'local-roster.json', { signal: controller.signal })
        .then(response => response.ok ? response.json() : Promise.reject(new Error('Roster unavailable')))
        .then(setProfiles)
        .catch(error => {
          if (error.name !== 'AbortError') setLoadError('Could not load the local roster.');
        });
    }
    return () => controller.abort();
  }, []);
  const people = useMemo(() => profiles.filter(profile => {
    const status = reviews[profile.id]?.status ?? profile.initialStatus;
    return status === 'complete' || (status === 'pending' && !profile.scopeHold);
  }).map(toPerson), [profiles, reviews]);
  const [view, setView] = useState<'home' | 'play' | 'results' | 'complete' | 'study' | 'review'>('home');
  const [highScore, setHighScore] = useState(() => { try { return Number(localStorage.getItem('bt-faces-high-score')) || 0; } catch { return 0; } });
  const [progress, setProgress] = useState<Progress>(loadProgress);

  const [mode, setMode] = useState<Mode>('face-to-name');
  const [currentRound, setCurrentRound] = useState(0);
  const [score, setScore] = useState(0);
  const [isAnswered, setIsAnswered] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quizPool, setQuizPool] = useState<Person[]>([]);
  const [question, setQuestion] = useState<Question | null>(null);
  const [missed, setMissed] = useState<Person[]>([]);
  const [studyList, setStudyList] = useState<Person[]>([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [showStudyDetails, setShowStudyDetails] = useState(false);
  // Fixed per mount: "due" is judged against the time the page opened.
  const [openedAt] = useState(now);

  const learned = learnedCount(people, progress);
  const due = dueCount(people, progress, openedAt);
  const modeCounts = useMemo(
    () => Object.fromEntries(MODE_INFO.map(m => [m.id, eligibleFor(people, m.id, hasFace).length])) as Record<Mode, number>,
    [people]
  );
  const rounds = Math.min(MAX_ROUNDS, quizPool.length);

  const startGame = (gameMode: Mode) => {
    const eligible = eligibleFor(people, gameMode, hasFace);
    if (eligible.length < 2) return;
    const pool = pickPool(eligible, progress, MAX_ROUNDS, now());
    setQuizPool(pool);
    setMode(gameMode);
    setCurrentRound(1);
    setScore(0);
    setMissed([]);
    setQuestion(makeQuestion(pool[0], people, gameMode, hasFace));
    setIsAnswered(false);
    setSelectedId(null);
    setView('play');
  };

  const startStudy = (list: Person[]) => {
    if (!list.length) return;
    setStudyList(list);
    setStudyIndex(0);
    setShowStudyDetails(false);
    setView('study');
  };

  const target = quizPool[currentRound - 1];

  const handleGuess = (selected: Person) => {
    if (isAnswered || !target) return;
    const correct = selected.id === target.id;
    setIsAnswered(true);
    setSelectedId(selected.id);
    if (correct) setScore(s => s + 1);
    else setMissed(m => [...m, target]);
    const next = recordAnswer(progress, target.id, correct, now());
    setProgress(next);
    saveProgress(next);
  };

  const nextQuestion = () => {
    if (currentRound < rounds) {
      setQuestion(makeQuestion(quizPool[currentRound], people, mode, hasFace));
      setIsAnswered(false);
      setSelectedId(null);
      setCurrentRound(r => r + 1);
      return;
    }
    if (score > highScore) {
      setHighScore(score);
      try { localStorage.setItem('bt-faces-high-score', score.toString()); } catch { /* Keep the score in memory. */ }
    }
    if (people.length > 0 && learnedCount(people, progress) === people.length) {
      confetti({ particleCount: 250, spread: 100 });
      setView('complete');
      return;
    }
    if (score >= Math.ceil(rounds * 0.8)) confetti({ particleCount: 150, spread: 70 });
    setView('results');
  };

  const handleReset = () => {
    if (!window.confirm('Reset saved study progress?')) return;
    const next = resetProgress(progress, people);
    setProgress(next);
    saveProgress(next);
  };

  const options = question?.options ?? [];
  const photoMode = mode === 'face-to-name' || mode === 'face-to-title';

  return (
    <div className="min-h-screen bg-mesh px-4 py-8 md:py-12 text-slate-200">
      <div className="max-w-2xl mx-auto">

        {view === 'home' && (
          <div className="text-center animate-in fade-in duration-700">
            <h1 className="text-5xl font-black text-white mb-2 tracking-tight uppercase">BT Faces</h1>
            <p className="text-slate-400 text-lg mb-5">Learn who builds Basis Theory</p>
            <button onClick={() => setView('review')} className="glass px-5 py-3 rounded-xl mb-6">Directory and review</button>
            {loadError && <p role="status" className="text-amber-300 mb-4">{loadError}</p>}
            <div className="max-w-lg mx-auto mb-8 text-left">
              <div className="flex justify-between text-xs font-bold text-slate-400 mb-1">
                <span>{learned} of {people.length} learned</span>
                <span>{due} due now</span>
              </div>
              <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full progress-fill" style={{ width: `${people.length ? (learned / people.length) * 100 : 0}%` }} />
              </div>
              {people.some(p => !hasFace(p)) && (
                <p className="mt-2 text-[11px] text-slate-500">{people.filter(p => !hasFace(p)).length} without a face photo sit out the face modes.</p>
              )}
              <button onClick={handleReset} className="mt-2 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:text-slate-300">Reset study progress</button>
            </div>

            <div className="grid gap-4 max-w-lg mx-auto mb-12">
              {MODE_INFO.map(m => (
                <ModeCard
                  key={m.id}
                  icon={m.icon}
                  title={m.title}
                  desc={modeCounts[m.id] < 2 ? 'Needs 2+ people with this information' : m.desc}
                  disabled={modeCounts[m.id] < 2}
                  onClick={() => startGame(m.id)}
                />
              ))}
              <div className="pt-4 border-t border-white/10">
                <ModeCard icon={BookOpen} title="Study Mode" desc="Flashcards for the directory" onClick={() => startStudy(people)} />
              </div>
            </div>
            {highScore > 0 && <p className="text-xs text-slate-500">High score: {highScore}</p>}
          </div>
        )}

        {view === 'review' && (
          <RosterReview profiles={profiles} reviews={reviews} onChange={setReviews} onClose={() => setView('home')} />
        )}

        {view === 'play' && target && question && (
          <div className="animate-in slide-in-from-bottom-4 duration-500">
            <button onClick={() => setView('home')} className="mb-4 text-slate-500 hover:text-white flex items-center gap-2 font-black uppercase text-[10px] tracking-[0.2em] transition-colors">
              ← Exit to Home
            </button>
            <div className="flex justify-between items-end mb-4 text-sm font-bold text-slate-400">
              <span>Question {currentRound} of {rounds}</span>
              <span className="text-blue-400">{score} Correct</span>
            </div>
            <div className="h-2 w-full bg-slate-800 rounded-full mb-12 overflow-hidden">
              <div className="h-full progress-fill" style={{ width: `${(currentRound / rounds) * 100}%` }} />
            </div>

            <div className="flex flex-col items-center">
              {photoMode ? (
                <div className="mb-8"><PhotoAvatar member={target} size="xl" /></div>
              ) : (
                <div className="text-center mb-12 py-10 px-6 glass rounded-3xl w-full">
                  <p className="text-blue-400 uppercase tracking-widest text-xs font-black mb-2">
                    {mode === 'title-to-face' ? 'Find the person whose title is:' : `${PROMPT_LABEL[mode]}:`}
                  </p>
                  <h2 className="text-3xl font-bold text-white italic">"{mode === 'title-to-face' ? target.title : question.prompt}"</h2>
                </div>
              )}

              <h2 className="text-2xl font-bold text-white mb-8 text-center">
                {mode === 'face-to-name' && 'Who is this person?'}
                {mode === 'face-to-title' && 'What is their role?'}
                {mode === 'title-to-face' && 'Who is this?'}
                {mode === 'fact-to-person' && 'Who is this about?'}
                {mode === 'working-to-person' && 'Who works on this?'}
                {mode === 'school-to-person' && 'Who studied here?'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                {options.map(opt => {
                  const isCorrect = opt.id === target.id;
                  const isSelected = selectedId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      disabled={isAnswered}
                      onClick={() => handleGuess(opt)}
                      className={`option-btn p-5 rounded-2xl text-left font-bold flex items-center justify-between
                        ${isAnswered && isCorrect ? 'correct' : ''}
                        ${isAnswered && isSelected && !isCorrect ? 'incorrect' : ''}
                        ${isAnswered && !isSelected && isCorrect ? 'reveal-correct' : ''}`}
                    >
                      <div className="flex items-center gap-3">
                        {mode === 'title-to-face' && <PhotoAvatar member={opt} size="sm" />}
                        <span>{mode === 'face-to-title' ? opt.title : opt.full_name}</span>
                      </div>
                      {isAnswered && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-400" />}
                      {isAnswered && isSelected && !isCorrect && <XCircle className="w-5 h-5 text-red-400" />}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className="w-full mt-8 animate-in fade-in slide-in-from-top-4">
                  <div className="glass rounded-[32px] p-8 border border-white/10">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-8">
                      <PhotoAvatar member={target} size="lg" />
                      <div className="flex-1 w-full"><PersonDetails person={target} /></div>
                    </div>
                    <div className="flex justify-end mt-6">
                      <button onClick={nextQuestion} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white px-10 py-4 rounded-2xl font-black transition-all shadow-lg shadow-blue-900/20">
                        {currentRound < rounds ? 'NEXT →' : 'FINISH →'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {view === 'results' && (
          <div className="text-center py-12 animate-in zoom-in duration-500">
            <h2 className="text-4xl font-black text-white mb-8">Game Over!</h2>
            <div className="inline-flex items-center justify-center w-40 h-40 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 p-1 mb-6">
              <div className="w-full h-full bg-slate-900 rounded-full flex flex-col items-center justify-center">
                <span className="text-5xl font-black text-white">{score}/{rounds}</span>
                <span className="text-xs font-bold text-slate-500 uppercase">Correct</span>
              </div>
            </div>
            <p className="text-sm text-slate-400 mb-8">{learned} of {people.length} learned</p>

            {missed.length > 0 && (
              <div className="glass rounded-3xl p-6 mb-8 text-left max-w-md mx-auto">
                <p className="text-xs font-black uppercase tracking-widest text-slate-500 mb-4">Review your misses</p>
                <ul className="space-y-3">
                  {missed.map((p, i) => (
                    <li key={`${p.id}-${i}`} className="flex items-center gap-3">
                      <PhotoAvatar member={p} size="sm" />
                      <div>
                        <p className="font-bold text-white leading-tight">{p.full_name}</p>
                        <p className="text-xs text-slate-400">{p.title || 'Title not confirmed'}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <button onClick={() => startStudy(missed)} className="mt-5 w-full bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 px-6 py-3 rounded-2xl font-black border border-blue-500/30 uppercase text-xs tracking-widest transition-all">
                  Study these {missed.length}
                </button>
              </div>
            )}

            <div className="flex flex-col gap-4 max-w-sm mx-auto mb-12">
              <button onClick={() => startGame(mode)} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-5 rounded-3xl transition-all uppercase tracking-widest">Try Again</button>
              <button onClick={() => setView('home')} className="w-full bg-slate-800 hover:bg-slate-700 text-white font-black py-5 rounded-3xl transition-all uppercase tracking-widest border border-white/5">Back to Home</button>
            </div>
          </div>
        )}

        {view === 'complete' && (
          <div className="text-center py-12 animate-in zoom-in duration-500">
            <Trophy className="w-20 h-20 text-amber-400 mx-auto mb-6" />
            <h2 className="text-4xl font-black text-white mb-2">Study complete!</h2>
            <p className="text-lg font-bold text-blue-400 mb-8">All {people.length} people learned. Last game: {score}/{rounds}.</p>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mb-10">Learned people come back for review on a schedule (1, 3, 7 and 21 days), so a quick game later keeps them fresh.</p>
            <div className="flex flex-col gap-4 max-w-sm mx-auto mb-12">
              <button onClick={() => setView('home')} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-5 rounded-3xl transition-all uppercase tracking-widest">Back to Home</button>
              <button onClick={() => { handleReset(); }} className="w-full bg-slate-800 hover:bg-slate-700 text-white font-black py-5 rounded-3xl transition-all uppercase tracking-widest border border-white/5">Reset study progress</button>
            </div>
          </div>
        )}

        {view === 'study' && studyList[studyIndex] && (
          <div className="animate-in fade-in duration-500 text-center">
            <button onClick={() => { setView('home'); setShowStudyDetails(false); }} className="mb-8 text-slate-500 hover:text-white flex items-center gap-2 mx-auto font-black uppercase text-[10px] tracking-[0.2em] transition-colors">← Exit Study Mode</button>
            <div className="glass rounded-[40px] p-10">
              <div className="flex justify-center mb-8">
                <PhotoAvatar member={studyList[studyIndex]} size="xl" />
              </div>

              {showStudyDetails ? (
                <div className="animate-in zoom-in duration-300"><PersonDetails person={studyList[studyIndex]} /></div>
              ) : (
                <div className="py-12 animate-in fade-in">
                  <h2 className="text-2xl font-black text-white/20 mb-8 uppercase tracking-[0.3em]">Who is this?</h2>
                  <button onClick={() => setShowStudyDetails(true)} className="bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 px-10 py-4 rounded-2xl font-black transition-all border border-blue-500/30 uppercase text-sm tracking-widest">Show Details</button>
                </div>
              )}

              <div className="flex items-center gap-4 mt-10">
                <button disabled={studyIndex === 0} onClick={() => { setStudyIndex(s => s - 1); setShowStudyDetails(false); }} className="flex-1 bg-slate-800 p-5 rounded-2xl font-black disabled:opacity-20 transition-all uppercase text-xs tracking-widest">PREV</button>
                <div className="text-slate-500 font-mono text-xs font-bold">{studyIndex + 1} / {studyList.length}</div>
                <button disabled={studyIndex === studyList.length - 1} onClick={() => { setStudyIndex(s => s + 1); setShowStudyDetails(false); }} className="flex-1 bg-blue-600 p-5 rounded-2xl font-black disabled:opacity-20 transition-all uppercase text-xs tracking-widest">NEXT</button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

function ModeCard({ title, desc, icon: Icon, onClick, disabled }: { title: string; desc: string; icon: ElementType; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className="glass p-6 rounded-3xl text-left w-full hover:border-blue-500 hover:bg-blue-500/5 transition-all group disabled:opacity-40 disabled:pointer-events-none">
      <div className="flex items-center gap-5">
        <div className="p-4 rounded-2xl bg-blue-500/10 text-blue-400 group-hover:scale-110 transition-transform">
          <Icon className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <h3 className="font-black text-white text-lg group-hover:text-blue-400 transition-colors uppercase tracking-tight">{title}</h3>
          <p className="text-sm text-slate-500 font-medium">{desc}</p>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-700 group-hover:text-blue-500" />
      </div>
    </button>
  );
}
