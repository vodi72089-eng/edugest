'use client';

import { useState, useEffect, useRef } from 'react';
import {
  School as SchoolIcon, CheckCircle2, ArrowRight, ArrowLeft, Loader2,
  UserRound, Phone, Mail, Lock, GraduationCap, Users, ImagePlus, Plus, X, Star, Upload, Loader2 as Spinner,
} from 'lucide-react';
import { parseClassFile } from '@/lib/class-import';

interface SchoolInfo { id: string; name: string; shortName: string; logo: string | null; city: string }
interface ClassInfo { id: string; name: string; section: string | null; level: string | null; studentCount: number }

type Step = 'loading' | 'identity' | 'classes' | 'courses' | 'titulaire' | 'password' | 'done' | 'error';

const STEPS: { id: Step; label: string }[] = [
  { id: 'identity', label: 'Identité' },
  { id: 'classes', label: 'Classes' },
  { id: 'courses', label: 'Cours' },
  { id: 'titulaire', label: 'Titulaire' },
  { id: 'password', label: 'Mot de passe' },
];

/**
 * Page publique d'inscription d'un professeur via le lien/QR fourni par
 * l'admin de son école. Formulaire pas à pas (todo liste) : chaque réponse
 * est validée avant de passer à l'étape suivante. La demande part ensuite
 * en validation à l'admin, qui voit tous les détails sauf le mot de passe.
 */
export default function TeacherSignupPage() {
  const [step, setStep] = useState<Step>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [token, setToken] = useState('');

  const [school, setSchool] = useState<SchoolInfo | null>(null);
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [knownSubjects, setKnownSubjects] = useState<string[]>([]);

  // Réponses
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [newClasses, setNewClasses] = useState<{ name: string; section: string; level: string }[]>([]);
  const [newClassName, setNewClassName] = useState('');
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subjectDraft, setSubjectDraft] = useState('');
  const [isTitulaire, setIsTitulaire] = useState(false);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token');
    if (!t) { setErrorMsg('Lien invalide : aucun QR code détecté.'); setStep('error'); return; }
    setToken(t);
    fetch(`/api/public/teacher-signup?token=${encodeURIComponent(t)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Lien invalide');
        setSchool(j.data.school);
        setClasses((j.data.classes || []).map((c: any) => ({ ...c, studentCount: c._count?.students ?? 0 })));

        setKnownSubjects(j.data.subjects || []);
        setStep('identity');
      })
      .catch((e: Error) => { setErrorMsg(e.message); setStep('error'); });
  }, []);

  const stepIndex = STEPS.findIndex(s => s.id === step);
  const totalClasses = selectedClassIds.length + newClasses.length;

  function next(target: Step) {
    setErrorMsg('');
    setStep(target);
  }

  function validateIdentity(): string | null {
    if (!name.trim()) return 'Indiquez votre nom complet.';
    if (!phone.trim()) return 'Indiquez votre numéro de téléphone.';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Adresse email invalide.';
    return null;
  }
  function validateClasses(): string | null {
    if (totalClasses === 0) return 'Choisissez au moins une classe (existante ou nouvelle).';
    // Import d'élèves : uniquement dans une classe vide.
    const nonEmpty = classes.filter(c => selectedClassIds.includes(c.id) && c.studentCount > 0);
    if (nonEmpty.length > 0) return `Import d'élèves impossible : ${nonEmpty.map(c => c.name).join(', ')} n'est pas vide.`;
    return null;
  }
  function validateCourses(): string | null {
    if (subjects.length === 0) return 'Indiquez au moins un cours enseigné.';
    return null;
  }
  function validatePassword(): string | null {
    if (password.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.';
    if (password !== password2) return 'Les deux mots de passe ne correspondent pas.';
    return null;
  }

  function toggleClass(id: string) {
    setSelectedClassIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }
  function addNewClass() {
    const n = newClassName.trim();
    if (!n || newClasses.some(c => c.name.toLowerCase() === n.toLowerCase())) return;
    setNewClasses(prev => [...prev, { name: n, section: '', level: '' }]);
    setNewClassName('');
  }
  // Import Excel/CSV : les classes du fichier sont ajoutées à celles à créer.
  async function importClasses(file: File) {
    setImporting(true);
    try {
      const imported = await parseClassFile(file);
      if (imported.length === 0) throw new Error('Aucune classe détectée dans le fichier.');
      setNewClasses(prev => {
        const known = new Set(prev.map(c => c.name.toLowerCase()));
        const next = [...prev];
        for (const c of imported) {
          if (known.has(c.name.toLowerCase())) continue;
          known.add(c.name.toLowerCase());
          next.push({ name: c.name, section: c.section || '', level: c.level || '' });
        }
        return next;
      });
      setErrorMsg('');
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function addSubject(raw?: string) {
    const s = (raw ?? subjectDraft).trim();
    if (!s) return;
    setSubjects(prev => prev.some(x => x.toLowerCase() === s.toLowerCase()) ? prev : [...prev, s]);
    setSubjectDraft('');
  }

  async function submit() {
    const err = validatePassword();
    if (err) { setErrorMsg(err); return; }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const r = await fetch('/api/public/teacher-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token, name, phone, email, photoUrl, password,
          classIds: selectedClassIds,
          newClasses,
          subjectNames: subjects,
          isTitulaire,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Échec de l'envoi");
      setStep('done');
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  // ── Rendu ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'oklch(97% 0.01 80)' }}>
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-[oklch(90%_0.01_175)] overflow-hidden">
        {/* En-tête école */}
        <div className="px-6 py-5 border-b border-[oklch(94%_0.01_175)] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[oklch(72%_0.15_65_/_0.12)] flex items-center justify-center overflow-hidden">
            {school?.logo
              ? <img src={school.logo} alt="" className="w-full h-full object-cover" />
              : <SchoolIcon size={18} className="text-[oklch(72%_0.15_65)]" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate" style={{ color: 'oklch(25% 0.02 175)' }}>{school?.name || 'Inscription professeur'}</div>
            <div className="text-xs truncate" style={{ color: 'oklch(55% 0.02 175)' }}>{school?.city || 'Espace enseignant'}</div>
          </div>
        </div>

        {/* Barre de progression (todo liste) */}
        {school && step !== 'done' && step !== 'error' && (
          <div className="px-6 pt-5 flex flex-wrap gap-2">
            {STEPS.map((s, i) => {
              const done = i < stepIndex;
              const active = i === stepIndex;
              return (
                <div key={s.id}
                  className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border ${done ? 'bg-[oklch(72%_0.15_65_/_0.12)] border-[oklch(72%_0.15_65_/_0.35)] text-[oklch(55%_0.12_65)]' : active ? 'border-[oklch(72%_0.15_65)] text-[oklch(55%_0.12_65)]' : 'border-[oklch(90%_0.01_175)] text-[oklch(60%_0.02_175)]'}`}>
                  {done ? <CheckCircle2 size={12} /> : <span className={`w-3.5 h-3.5 rounded-full text-[9px] flex items-center justify-center ${active ? 'bg-[oklch(72%_0.15_65)] text-white' : 'bg-[oklch(90%_0.01_175)]'}`}>{i + 1}</span>}
                  {s.label}
                </div>
              );
            })}
          </div>
        )}

        <div className="p-6">
          {errorMsg && (
            <div className="mb-4 text-sm rounded-xl px-4 py-3 bg-red-50 text-red-700 border border-red-100">{errorMsg}</div>
          )}

          {step === 'loading' && (
            <div className="flex items-center gap-2 text-sm" style={{ color: 'oklch(55% 0.02 175)' }}><Loader2 size={16} className="animate-spin" /> Chargement de votre invitation…</div>
          )}

          {step === 'error' && (
            <div className="text-center py-8">
              <X size={36} className="mx-auto mb-3 text-red-400" />
              <p className="text-sm" style={{ color: 'oklch(35% 0.02 175)' }}>{errorMsg}</p>
              <p className="text-xs mt-2" style={{ color: 'oklch(55% 0.02 175)' }}>Demandez un nouveau lien à l’administration de votre école.</p>
            </div>
          )}

          {step === 'identity' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'oklch(25% 0.02 175)' }}><UserRound size={16} /> Qui êtes-vous ?</h2>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: 'oklch(55% 0.02 175)' }}>Nom complet *</label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex : Jean Mukendi" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 flex items-center gap-1" style={{ color: 'oklch(55% 0.02 175)' }}><Phone size={12} /> Téléphone *</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+243 …" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 flex items-center gap-1" style={{ color: 'oklch(55% 0.02 175)' }}><Mail size={12} /> Email (optionnel)</label>
                <input value={email} onChange={e => setEmail(e.target.value)} placeholder="vous@exemple.cd" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 flex items-center gap-1" style={{ color: 'oklch(55% 0.02 175)' }}><ImagePlus size={12} /> Photo de profil (lien, optionnel)</label>
                <input value={photoUrl} onChange={e => setPhotoUrl(e.target.value)} placeholder="https://…" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <button onClick={() => { const e = validateIdentity(); if (e) setErrorMsg(e); else next('classes'); }} className="w-full py-3 rounded-xl text-sm font-semibold bg-[oklch(72%_0.15_65)] text-white hover:opacity-90 transition flex items-center justify-center gap-2">
                Continuer <ArrowRight size={15} />
              </button>
            </div>
          )}

          {step === 'classes' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'oklch(25% 0.02 175)' }}><Users size={16} /> Quelles classes enseignez-vous ?</h2>
              <p className="text-xs" style={{ color: 'oklch(55% 0.02 175)' }}>Sélectionnez vos classes. Introuvable dans la liste ? Ajoutez-la manuellement : elle sera créée par l’admin si elle n’existe pas.</p>
              <div className="max-h-56 overflow-y-auto border border-[oklch(90%_0.01_175)] rounded-xl divide-y divide-[oklch(94%_0.01_175)]">
                {classes.length === 0 && <div className="p-4 text-xs" style={{ color: 'oklch(55% 0.02 175)' }}>Aucune classe dans la base. Ajoutez-les manuellement ci-dessous.</div>}
                {classes.map(c => (
                  <label key={c.id} className="flex items-center gap-3 px-3 py-2.5 text-sm cursor-pointer hover:bg-[oklch(97%_0.01_80)]">
                    <input type="checkbox" checked={selectedClassIds.includes(c.id)} onChange={() => toggleClass(c.id)} className="accent-[oklch(72%_0.15_65)]" />
                    <span style={{ color: 'oklch(30% 0.02 175)' }}>{c.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[oklch(94%_0.01_175)]" style={{ color: 'oklch(55% 0.02 175)' }}>{c.studentCount} élève{c.studentCount > 1 ? 's' : ''}</span>
                    {c.studentCount > 0 && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600">non vide</span>}
                    {c.section && <span className="text-[10px] px-1.5 py-0.5 rounded bg-[oklch(94%_0.01_175)]" style={{ color: 'oklch(55% 0.02 175)' }}>{c.section}</span>}
                  </label>
                ))}
              </div>
              <div className="flex gap-2">
                <input type="file" ref={fileRef} className="hidden" accept=".xlsx,.csv,.txt" onChange={e => { const f = e.target.files?.[0]; if (f) importClasses(f) }} />
                <button onClick={() => fileRef.current?.click()} disabled={importing} className="px-3 py-2 rounded-xl text-xs font-semibold border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.01_80)] disabled:opacity-50 inline-flex items-center gap-1.5">
                  {importing ? <Spinner size={13} className="animate-spin" /> : <Upload size={13} />} Importer Excel/CSV
                </button>
              </div>
              <div className="flex gap-2">
                <input value={newClassName} onChange={e => setNewClassName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addNewClass(); } }} placeholder="Ajouter une classe (ex : 3ème A)" className="flex-1 px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none" />
                <button onClick={addNewClass} className="px-3 rounded-xl border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.01_80)]"><Plus size={16} /></button>
              </div>
              {newClasses.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {newClasses.map(c => (
                    <span key={c.name} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-[oklch(72%_0.15_65_/_0.12)] text-[oklch(55%_0.12_65)]">
                      {c.name} (à créer)
                      <button onClick={() => setNewClasses(prev => prev.filter(x => x.name !== c.name))}><X size={11} /></button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => next('identity')} className="flex-1 py-3 rounded-xl text-sm font-semibold border border-[oklch(90%_0.01_175)] flex items-center justify-center gap-2"><ArrowLeft size={15} /> Retour</button>
                <button onClick={() => { const e = validateClasses(); if (e) setErrorMsg(e); else next('courses'); }} className="flex-1 py-3 rounded-xl text-sm font-semibold bg-[oklch(72%_0.15_65)] text-white hover:opacity-90 transition flex items-center justify-center gap-2">Continuer <ArrowRight size={15} /></button>
              </div>
            </div>
          )}

          {step === 'courses' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'oklch(25% 0.02 175)' }}><GraduationCap size={16} /> Quels cours donnez-vous ?</h2>
              <p className="text-xs" style={{ color: 'oklch(55% 0.02 175)' }}>Un même cours ne peut pas être donné par deux professeurs dans la même classe : l’admin le vérifiera à la validation.</p>
              {knownSubjects.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {knownSubjects.slice(0, 20).map(s => (
                    <button key={s} onClick={() => addSubject(s)} className={`text-[11px] px-2 py-1 rounded-full border ${subjects.includes(s) ? 'bg-[oklch(72%_0.15_65_/_0.12)] border-[oklch(72%_0.15_65_/_0.35)]' : 'border-[oklch(90%_0.01_175)]'}`}>{s}</button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input value={subjectDraft} onChange={e => setSubjectDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSubject(); } }} placeholder="Ajouter un cours (ex : Mathématiques)" className="flex-1 px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none" />
                <button onClick={() => addSubject()} className="px-3 rounded-xl border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.01_80)]"><Plus size={16} /></button>
              </div>
              {subjects.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {subjects.map(s => (
                    <span key={s} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-[oklch(72%_0.15_65_/_0.12)] text-[oklch(55%_0.12_65)]">
                      {s}<button onClick={() => setSubjects(prev => prev.filter(x => x !== s))}><X size={11} /></button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => next('classes')} className="flex-1 py-3 rounded-xl text-sm font-semibold border border-[oklch(90%_0.01_175)] flex items-center justify-center gap-2"><ArrowLeft size={15} /> Retour</button>
                <button onClick={() => { const e = validateCourses(); if (e) setErrorMsg(e); else next('titulaire'); }} className="flex-1 py-3 rounded-xl text-sm font-semibold bg-[oklch(72%_0.15_65)] text-white hover:opacity-90 transition flex items-center justify-center gap-2">Continuer <ArrowRight size={15} /></button>
              </div>
            </div>
          )}

          {step === 'titulaire' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'oklch(25% 0.02 175)' }}><Star size={16} /> Êtes-vous titulaire ?</h2>
              <div className="grid grid-cols-2 gap-2">
                {[{ v: true, l: 'Oui, titulaire' }, { v: false, l: 'Non, professeur' }].map(o => (
                  <button key={String(o.v)} onClick={() => setIsTitulaire(o.v)}
                    className={`py-3 rounded-xl border text-sm font-medium transition ${isTitulaire === o.v ? 'border-[oklch(72%_0.15_65)] bg-[oklch(72%_0.15_65_/_0.1)] text-[oklch(55%_0.12_65)]' : 'border-[oklch(90%_0.01_175)] text-[oklch(55%_0.02_175)]'}`}>
                    {o.l}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={() => next('courses')} className="flex-1 py-3 rounded-xl text-sm font-semibold border border-[oklch(90%_0.01_175)] flex items-center justify-center gap-2"><ArrowLeft size={15} /> Retour</button>
                <button onClick={() => next('password')} className="flex-1 py-3 rounded-xl text-sm font-semibold bg-[oklch(72%_0.15_65)] text-white hover:opacity-90 transition flex items-center justify-center gap-2">Continuer <ArrowRight size={15} /></button>
              </div>
            </div>
          )}

          {step === 'password' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'oklch(25% 0.02 175)' }}><Lock size={16} /> Choisissez votre mot de passe</h2>
              <p className="text-xs" style={{ color: 'oklch(55% 0.02 175)' }}>C’est avec ce mot de passe que vous vous connecterez à l’application.</p>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mot de passe (8 caractères min.)" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none" />
              <input type="password" value={password2} onChange={e => setPassword2(e.target.value)} placeholder="Confirmer le mot de passe" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none" />
              <div className="text-xs rounded-xl px-4 py-3 bg-[oklch(97%_0.01_80)] border border-[oklch(90%_0.01_175)]" style={{ color: 'oklch(45% 0.02 175)' }}>
                <div className="font-semibold mb-1">Récapitulatif</div>
                <div>{name} · {phone}</div>
                <div>{totalClasses} classe(s) · {subjects.join(', ')}</div>
                <div>{isTitulaire ? 'Titulaire' : 'Professeur'}</div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => next('titulaire')} className="flex-1 py-3 rounded-xl text-sm font-semibold border border-[oklch(90%_0.01_175)] flex items-center justify-center gap-2"><ArrowLeft size={15} /> Retour</button>
                <button onClick={submit} disabled={submitting} className="flex-1 py-3 rounded-xl text-sm font-semibold bg-[oklch(72%_0.15_65)] text-white hover:opacity-90 transition flex items-center justify-center gap-2 disabled:opacity-50">
                  {submitting ? <Loader2 size={15} className="animate-spin" /> : null} Envoyer la demande
                </button>
              </div>
            </div>
          )}

          {step === 'done' && (
            <div className="text-center py-8">
              <CheckCircle2 size={40} className="mx-auto mb-3 text-emerald-500" />
              <h2 className="text-base font-semibold mb-1" style={{ color: 'oklch(25% 0.02 175)' }}>Demande envoyée !</h2>
              <p className="text-sm" style={{ color: 'oklch(50% 0.02 175)' }}>L’administration de {school?.name || 'votre école'} va vérifier vos informations. Vous pourrez vous connecter dès qu’elle l’aura approuvée.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
