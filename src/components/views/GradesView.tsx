'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'
import type { GradeData, ClassData, StudentData } from '@/lib/types'
import { GOLD, TEXT_PRIMARY, TEXT_MUTED_LUXE, ACCENT, IVORY, DANGER } from '@/lib/constants'
import { getInitials } from '@/lib/helpers'
import StudentAvatar from '@/components/ui/StudentAvatar'
import AppSelect from '@/components/ui/AppSelect'
import { Plus, Check, BookOpen } from 'lucide-react'
import { toast } from 'sonner'
import SearchAutocomplete from './SearchAutocomplete'
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { tierAllowsParentGrades } from '@/lib/subscription';
import { useRouter } from 'next/navigation';

// Notifications de notes deja resolues (anti-boucle : une seule resolution par note).
const resolvedGradeNotifs = new Set<string>()

export default function GradesView() {
  const { userRole, userData, highlightedId, pendingStudentFocus, setPendingStudentFocus } = useEduGestStore()
  const { hasAccess, requiredTier } = useFeatureAccess('grades');
  const router = useRouter();

  // Parents : interface Notes retirée si le forfait de l'école ne les inclut pas (Freemium/Essentiel)
  const parentBlocked = userRole === 'PARENT' && !tierAllowsParentGrades(userData?.subscriptionTier || 'FREEMIUM');

  useEffect(() => {
    if (!hasAccess) {
      router.push(`/subscription-required?feature=notes&requiredTier=${requiredTier}`);
    }
  }, [hasAccess, requiredTier, router]);

  useEffect(() => {
    if (parentBlocked) {
      router.push('/subscription-required?feature=notes pour les parents&requiredTier=STANDARD');
    }
  }, [parentBlocked, router]);

  const highlightedRef = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    if (highlightedId && highlightedRef.current) {
      highlightedRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [highlightedId])
  const [grades, setGrades] = useState<GradeData[]>([])
  const [classes, setClasses] = useState<ClassData[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedClass, setSelectedClass] = useState('')
  const [selectedTrimester, setSelectedTrimester] = useState('T1')
  const [selectedChildId, setSelectedChildId] = useState('')
  const [myChildren, setMyChildren] = useState<StudentData[]>([])
  const [childSearch, setChildSearch] = useState('')
  const [classSearch, setClassSearch] = useState('')
  const [selectedClassSearchId, setSelectedClassSearchId] = useState<string | null>(null)
  const [selectedChildSearchId, setSelectedChildSearchId] = useState<string | null>(null)
  const isParent = userRole === 'PARENT'
  const isTeacher = userRole === 'TEACHER' || userRole === 'HEAD_TEACHER'
  const canCreate = ['SUPER_ADMIN_GLOBAL', 'SECRETARY', 'DIRECTION_MATERNELLE', 'DIRECTION_PRIMAIRE', 'DIRECTION_SECONDAIRE'].includes(userRole || '')
  const [totalUsers, setTotalUsers] = useState(0)
  const [expandedGrade, setExpandedGrade] = useState<string | null>(null)
  const [showGradeForm, setShowGradeForm] = useState(false)
  const [gradeStudentId, setGradeStudentId] = useState('')
  const [gradeStudentSearch, setGradeStudentSearch] = useState('')
  const [gradeStudentSearchId, setGradeStudentSearchId] = useState<string | null>(null)
  const [gradeSubjectId, setGradeSubjectId] = useState('')
  const [gradeClassId, setGradeClassId] = useState('')
  const [gradeScore, setGradeScore] = useState('')
  const [gradeComment, setGradeComment] = useState('')
  const [gradeTrimester, setGradeTrimester] = useState('T1')
  const [gradeSubmitting, setGradeSubmitting] = useState(false)
  const [subjects, setSubjects] = useState<{ id: string; name: string; coefficient: number }[]>([])
  const [classStudents, setClassStudents] = useState<StudentData[]>([])
  const [teacherAssignments, setTeacherAssignments] = useState<{ classId: string; subjectId: string; class: { name: string }; subject: { name: string } }[]>([])
  const [teacherClassIds, setTeacherClassIds] = useState<string[]>([])

  useEffect(() => {
    if (isTeacher && userData?.id) {
      authFetch(`/api/teacher-assignments?teacherId=${userData.id}`).then(r => r.json()).then(j => {
        const assignments: { classId: string; subjectId: string; class: { name: string }; subject: { name: string } }[] = j.data || []
        setTeacherAssignments(assignments)
        setTeacherClassIds([...new Set(assignments.map(a => a.classId))])
      }).catch(() => {})
    }
  }, [isTeacher, userData?.id])

  useEffect(() => {
    if (gradeClassId) {
      authFetch(`/api/subjects?classId=${gradeClassId}&limit=20`).then(r => r.json()).then(j => {
        const allSubjects = j.data || []
        if (isTeacher && teacherAssignments.length > 0) {
          const allowedSubjectIds = teacherAssignments.filter(a => a.classId === gradeClassId).map(a => a.subjectId)
          const filtered = allSubjects.filter((s: { id: string }) => allowedSubjectIds.includes(s.id))
          setSubjects(filtered)
          if (filtered.length === 1) setGradeSubjectId(filtered[0].id)
        } else {
          setSubjects(allSubjects)
        }
      }).catch(() => {})
      authFetch(`/api/students?classId=${gradeClassId}&limit=50`).then(r => r.json()).then(j => setClassStudents(j.data || [])).catch(() => {})
    }
  }, [gradeClassId, isTeacher, teacherAssignments])

  const gradeStudentSuggestions = useMemo(() => {
    if (gradeStudentSearch.length < 1) return classStudents.map(s => ({ id: s.id, label: `${s.firstName} ${s.lastName}`, sublabel: s.matricule }))
    return classStudents.filter(s =>
      `${s.firstName} ${s.lastName}`.toLowerCase().includes(gradeStudentSearch.toLowerCase()) || s.matricule.toLowerCase().includes(gradeStudentSearch.toLowerCase())
    ).map(s => ({ id: s.id, label: `${s.firstName} ${s.lastName}`, sublabel: s.matricule }))
  }, [gradeStudentSearch, classStudents])

  useEffect(() => {
    authFetch(`/api/classes?limit=50${getActiveSchoolId() ? `&schoolId=${getActiveSchoolId()}` : ''}`).then(r => r.json()).then(j => {
      const allClasses = j.data || []
      if (userRole === 'HEAD_TEACHER' && userData?.id) {
        const myClass = allClasses.find((c: any) => c.headTeacherId === userData.id)
        if (myClass) {
          setClasses([myClass])
          if (!selectedClass) setSelectedClass(myClass.id)
        } else {
          setClasses([])
        }
      } else if (isTeacher && teacherClassIds.length > 0) {
        // Classe titulaire TOUJOURS en première position dans la liste du prof
        const mine = allClasses.filter((c: { id: string }) => teacherClassIds.includes(c.id))
        mine.sort((a: any, b: any) => {
          const aTit = a.headTeacherId === userData?.id ? 0 : 1
          const bTit = b.headTeacherId === userData?.id ? 0 : 1
          return aTit - bTit
        })
        setClasses(mine)
      } else {
        setClasses(allClasses)
      }
    }).catch(() => {})
    if (isParent && userData?.id) {
      authFetch(`/api/students?parentId=${userData.id}&limit=20`)
        .then(r => r.json())
        .then(j => setMyChildren(j.data || []))
        .catch(() => {})
    }
  }, [getActiveSchoolId(), isParent, userData?.id, isTeacher, teacherClassIds, userRole])

  useEffect(() => {
    // Enfant ciblé depuis le dashboard parent (puce « Notes ») : présélection directe.
    // Early-return : le re-run (selectedChildId mis à jour) lance le fetch ciblé,
    // évitant la course entre le fetch parentId et le fetch studentId.
    if (pendingStudentFocus && userRole === 'PARENT') {
      const focus = pendingStudentFocus
      setPendingStudentFocus(null)
      setSelectedChildSearchId(focus.id)
      setSelectedChildId(focus.id)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    loadGrades()
  }, [selectedClass, selectedTrimester, selectedChildId, isParent, userData?.id])

  async function loadGrades() {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (isParent && userData?.id) {
        params.set('parentId', userData.id)
        if (selectedChildId) {
          params.delete('parentId')
          params.set('studentId', selectedChildId)
        }
      } else {
        // L'API exige l'école : sans ce paramètre elle répond 403
        // « School ID required » (vue Notes vide pour l'admin plateforme).
        const schoolId = getActiveSchoolId() || userData?.schoolId
        if (schoolId) params.set('schoolId', schoolId)
        if (selectedClass) params.set('classId', selectedClass)
      }
      params.set('trimester', selectedTrimester)
      params.set('limit', '100')
      const res = await authFetch(`/api/grades?${params}`)
      const json = await res.json()
      setGrades(json.data || [])
      setTotalUsers(json.totalUsers || 0)
      // Surlignage notification pose avant le chargement : re-tente le scroll
      // une fois les lignes rendues.
      if (useEduGestStore.getState().highlightedId) {
        setTimeout(() => highlightedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
      }
      // Clic notification GRADE_CREATED / GRADE_UPDATED : la note peut concerner
      // un autre enfant ou trimestre que le filtre courant -> retrouver la note
      // (tous trimestres) puis aligner enfant + trimestre dessus (une seule fois).
      const hid = useEduGestStore.getState().highlightedId
      const list = json.data || []
      if (hid && isParent && userData?.id && !list.some((g: GradeData) => g.id === hid) && !resolvedGradeNotifs.has(hid)) {
        resolvedGradeNotifs.add(hid)
        setTimeout(() => resolvedGradeNotifs.delete(hid), 15000)
        authFetch(`/api/grades?parentId=${userData.id}&limit=100`).then(r => r.json()).then(j => {
          const found = (j.data || []).find((g: GradeData) => g.id === hid)
          if (found) {
            if (found.studentId && found.studentId !== selectedChildId) {
              setSelectedChildId(found.studentId)
              setSelectedChildSearchId(found.studentId)
            }
            if (found.trimester && found.trimester !== selectedTrimester) {
              setSelectedTrimester(found.trimester)
            }
          }
        }).catch(() => {})
      }
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function handleAddGrade() {
    if (!gradeStudentId || !gradeSubjectId || !gradeClassId || !gradeScore || !getActiveSchoolId()) {
      toast.error('Veuillez remplir tous les champs obligatoires')
      return
    }
    const score = parseFloat(gradeScore)
    if (isNaN(score) || score < 0 || score > 20) {
      toast.error('La note doit être entre 0 et 20')
      return
    }
    setGradeSubmitting(true)
    try {
      const res = await authFetch('/api/grades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: gradeStudentId,
          subjectId: gradeSubjectId,
          classId: gradeClassId,
          trimester: gradeTrimester,
          score,
          comment: gradeComment || null,
          schoolId: getActiveSchoolId(),
        }),
      })
      if (res.ok) {
        toast.success('Note enregistrée !')
        setShowGradeForm(false)
        setGradeStudentId(''); setGradeScore(''); setGradeComment('')
        setGradeStudentSearchId(null); setGradeStudentSearch('')
        loadGrades()
      } else {
        const errData = await res.json().catch(() => ({}))
        toast.error(errData?.error || 'Erreur lors de l\'enregistrement')
      }
    } catch {
      toast.error('Erreur de connexion')
    }
    setGradeSubmitting(false)
  }

  const childSuggestions = useMemo(() => {
    if (!isParent) return []
    if (childSearch.length < 1) return myChildren.map(c => ({ id: c.id, label: `${c.firstName} ${c.lastName}`, sublabel: c.matricule }))
    return myChildren.filter(c =>
      `${c.firstName} ${c.lastName}`.toLowerCase().includes(childSearch.toLowerCase()) || c.matricule.toLowerCase().includes(childSearch.toLowerCase())
    ).map(c => ({ id: c.id, label: `${c.firstName} ${c.lastName}`, sublabel: c.matricule }))
  }, [childSearch, myChildren, isParent])

  const classSuggestions = useMemo(() => {
    if (isParent) return []
    if (classSearch.length < 1) return classes.map(c => ({ id: c.id, label: c.name, sublabel: `${c._count?.students || 0} élèves` }))
    return classes.filter(c => c.name.toLowerCase().includes(classSearch.toLowerCase())).map(c => ({ id: c.id, label: c.name, sublabel: `${c._count?.students || 0} élèves` }))
  }, [classSearch, classes, isParent])

  // ── Garde d'accès APRÈS tous les hooks (règles React) : `hasAccess` et
  // `parentBlocked` dépendent du forfait, resynchronisé en cours de session —
  // un `return null` placé avant les hooks faisait lever « Rendered more/fewer
  // hooks than during the previous render » (écran blanc : aucun error boundary
  // dans l'application). Les effets de redirection ci-dessus envoient déjà vers
  // /subscription-required.
  if (!hasAccess || parentBlocked) return null

  const gradesByStudent = isParent ? Object.entries(
    grades.reduce((acc, g) => {
      const key = g.studentId
      if (!acc[key]) acc[key] = { student: g.student, grades: [] }
      acc[key].grades.push(g)
      return acc
    }, {} as Record<string, { student: GradeData['student']; grades: GradeData[] }>)
  ).filter(([id]) => !selectedChildId || id === selectedChildId) : []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-1 h-8 rounded-full" style={{ background: GOLD }} />
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tighter edu-heading-display" style={{ color: TEXT_PRIMARY }}>Notes</h1>
        </div>
        {isTeacher && (
          <button onClick={() => setShowGradeForm(!showGradeForm)} className="edu-gold-cta px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2">
            <Plus size={14} /> Nouvelle note
          </button>
        )}
      </div>

      {isTeacher && showGradeForm && (
        <div className="bg-white border-2 border-[oklch(72%_0.15_65_/_0.3)] rounded-2xl p-6 shadow-md mb-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
            <BookOpen size={16} style={{ color: GOLD }} /> Saisir une note
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Classe</label>
              <AppSelect value={gradeClassId} onChange={(val) => { setGradeClassId(val); setGradeStudentId(''); setGradeStudentSearchId(null) }} placeholder="Sélectionner une classe" options={[{ value: '', label: 'Sélectionner une classe' }, ...classes.map(c => ({ value: c.id, label: c.name }))]} />
            </div>
            <div>
              {/* Matière : le sélecteur n'apparaît que si le prof enseigne 2+
                  matières dans cette classe. Une seule matière → auto-sélectionnée
                  et affichée en lecture seule ; aucune → champ masqué. */}
              {isTeacher && gradeClassId && subjects.length < 2 ? (
                subjects.length === 1 ? (
                  <>
                    <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Matière</label>
                    <div className="px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm bg-[oklch(97%_0.005_175)]" style={{ color: TEXT_PRIMARY }}>
                      {subjects[0].name} <span className="text-[11px]" style={{ color: TEXT_MUTED_LUXE }}>(coef. {subjects[0].coefficient})</span>
                    </div>
                  </>
                ) : null
              ) : (
                <>
                  <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Matière</label>
                  <AppSelect value={gradeSubjectId} onChange={setGradeSubjectId} disabled={!gradeClassId} placeholder="Sélectionner une matière" options={[{ value: '', label: gradeClassId ? 'Sélectionner une matière' : 'D\'abord choisir une classe' }, ...subjects.map(s => ({ value: s.id, label: `${s.name} (coef. ${s.coefficient})` }))]} />
                </>
              )}
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Trimestre</label>
              <AppSelect value={gradeTrimester} onChange={setGradeTrimester} options={['Trimestre 1', 'Trimestre 2', 'Trimestre 3'].map((label, i) => ({ value: `T${i + 1}`, label }))} />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Élève</label>
              {!gradeClassId ? (
                <div className="px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm" style={{ color: TEXT_MUTED_LUXE }}>D'abord choisir une classe</div>
              ) : (
                <SearchAutocomplete
                  label=""
                  placeholder="Tapez le nom de l'élève..."
                  items={gradeStudentSuggestions}
                  selectedId={gradeStudentSearchId}
                  onSelect={(item) => { setGradeStudentSearchId(item.id); setGradeStudentId(item.id) }}
                  onClear={() => { setGradeStudentSearchId(null); setGradeStudentId(''); setGradeStudentSearch('') }}
                  searchQuery={gradeStudentSearch}
                  onSearchChange={setGradeStudentSearch}
                  itemTypeName="élève"
                />
              )}
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Note /20</label>
              <input type="number" min="0" max="20" step="0.5" value={gradeScore} onChange={e => setGradeScore(e.target.value)} placeholder="0-20" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Commentaire</label>
              <input value={gradeComment} onChange={e => setGradeComment(e.target.value)} placeholder="Optionnel" className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
            </div>
          </div>
          <div className="flex gap-3 mt-4">
            <button onClick={handleAddGrade} disabled={gradeSubmitting || !gradeStudentId || !gradeSubjectId || !gradeClassId || !gradeScore} className="edu-gold-cta px-6 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2 disabled:opacity-50">
              {gradeSubmitting ? <div className="h-4 w-4 border-2 border-[oklch(15%_0.02_250)] border-t-transparent rounded-full animate-spin" /> : <Check size={14} />}
              Enregistrer la note
            </button>
            <button onClick={() => setShowGradeForm(false)} className="px-4 py-2.5 rounded-xl text-sm font-medium border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.005_175)]" style={{ color: TEXT_MUTED_LUXE }}>Annuler</button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-start gap-3 mb-5 bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-4 shadow-sm" style={{ background: IVORY }}>
        {isParent ? (
          <SearchAutocomplete
            label="Mes enfants"
            placeholder="Tapez le nom de l'enfant..."
            items={childSuggestions}
            selectedId={selectedChildSearchId}
            onSelect={(item) => { setSelectedChildSearchId(item.id); setSelectedChildId(item.id) }}
            onClear={() => { setSelectedChildSearchId(null); setSelectedChildId(''); setChildSearch('') }}
            searchQuery={childSearch}
            onSearchChange={setChildSearch}
            itemTypeName="enfant"
            className="w-full max-w-xs"
          />
        ) : (
          <SearchAutocomplete
            label="Filtrer par classe"
            placeholder="Tapez le nom de la classe..."
            items={classSuggestions}
            selectedId={selectedClassSearchId}
            onSelect={(item) => { setSelectedClassSearchId(item.id); setSelectedClass(item.id) }}
            onClear={() => { setSelectedClassSearchId(null); setSelectedClass(''); setClassSearch('') }}
            searchQuery={classSearch}
            onSearchChange={setClassSearch}
            itemTypeName="classe"
            className="w-full max-w-xs"
          />
        )}
        <div className={isParent ? 'mt-6' : 'mt-6'}>
          <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Trimestre</label>
          <AppSelect value={selectedTrimester} onChange={setSelectedTrimester} options={['Trimestre 1', 'Trimestre 2', 'Trimestre 3'].map((label, i) => ({ value: `T${i + 1}`, label }))} />
        </div>
      </div>

      {isParent && gradesByStudent.length > 0 ? (
        <div className="space-y-6">
          {gradesByStudent.map(([studentId, { student, grades: studentGrades }]) => {
            const avg = studentGrades.length > 0
              ? studentGrades.reduce((sum, g) => sum + g.score * (g.subject?.coefficient || 1), 0) / studentGrades.reduce((sum, g) => sum + (g.subject?.coefficient || 1), 0)
              : 0
            return (
              <div key={studentId} className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl overflow-hidden shadow-sm">
                <div className="p-4 flex items-center gap-3" style={{ background: IVORY }}>
                  {student ? (
                    <StudentAvatar firstName={student.firstName} lastName={student.lastName} photoUrl={student.photoUrl} size={40} className="text-white font-semibold" style={{ background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` }} />
                  ) : (
                    <div className="w-10 h-10 rounded-full grid place-items-center text-white font-bold text-sm" style={{ background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` }}>??</div>
                  )}
                  <div className="flex-1">
                    <div className="font-semibold" style={{ color: TEXT_PRIMARY }}>{student?.firstName} {student?.lastName}</div>
                    <div className="text-xs" style={{ color: TEXT_MUTED_LUXE }}>{studentGrades.length} notes · Moyenne: <span className="font-semibold" style={{ color: avg >= 10 ? GOLD : DANGER }}>{avg.toFixed(1)}/20</span></div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2" style={{ color: GOLD }}>Matière</th>
                        <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2" style={{ color: GOLD }}>Note /20</th>
                        <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2" style={{ color: GOLD }}>Coef.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentGrades.map(g => (
                        <tr ref={highlightedId === g.id ? highlightedRef : undefined} key={g.id} className={`hover:bg-[oklch(97%_0.005_175)] transition border-b border-[oklch(90%_0.01_175)] last:border-0 ${highlightedId === g.id ? 'edu-highlight' : ''}`}>
                          <td className="px-3 py-2 text-[13px]" style={{ color: TEXT_MUTED_LUXE }}>{g.subject?.name}</td>
                          <td className="px-3 py-2">
                            <span className="text-[13px] font-semibold" style={{ color: g.score >= 10 ? GOLD : DANGER }}>{g.score.toFixed(1)}</span>
                          </td>
                          <td className="px-3 py-2 text-[13px]" style={{ color: TEXT_MUTED_LUXE }}>×{g.subject?.coefficient || 1}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ background: IVORY }}>
                  <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2.5" style={{ color: GOLD }}>Élève</th>
                  <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2.5" style={{ color: GOLD }}>Matière</th>
                  <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2.5" style={{ color: GOLD }}>Note /20</th>
                  <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2.5" style={{ color: GOLD }}>Coef.</th>
                  {canCreate && <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-3 py-2.5" style={{ color: GOLD }}>Lu par</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="text-center py-8" style={{ color: TEXT_MUTED_LUXE }}>Chargement...</td></tr>
                ) : grades.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-8" style={{ color: TEXT_MUTED_LUXE }}>Aucune note</td></tr>
                ) : grades.slice(0, 30).map(g => {
                  const reads = g.reads || []
                  const readCount = reads.length
                  const readPercentage = totalUsers > 0 ? Math.round((readCount / totalUsers) * 100) : 0
                  const isExpanded = expandedGrade === g.id
                  return (
                    <tr ref={highlightedId === g.id ? highlightedRef : undefined} key={g.id} className={`hover:bg-[oklch(97%_0.005_175)] transition border-b border-[oklch(90%_0.01_175)] last:border-0 ${highlightedId === g.id ? 'edu-highlight' : ''}`}>
                      <td className="px-3 py-2.5 text-[13px] font-medium" style={{ color: TEXT_PRIMARY }}>{g.student?.firstName} {g.student?.lastName}</td>
                      <td className="px-3 py-2.5 text-[13px]" style={{ color: TEXT_MUTED_LUXE }}>{g.subject?.name}</td>
                      <td className="px-3 py-2.5">
                        <span className="text-[13px] font-semibold" style={{ color: g.score >= 10 ? GOLD : DANGER }}>
                          {g.score.toFixed(1)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[13px]" style={{ color: TEXT_MUTED_LUXE }}>×{g.subject?.coefficient || 1}</td>
                      {canCreate && (
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ background: readPercentage >= 80 ? '#22c55e' : readPercentage >= 50 ? '#f59e0b' : '#ef4444' }} />
                            <span className="text-[11px] font-medium" style={{ color: TEXT_PRIMARY }}>{readCount}/{totalUsers} lu</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: readPercentage >= 80 ? 'rgba(34,197,94,0.15)' : readPercentage >= 50 ? 'rgba(245,158,11,0.15)' : 'rgba(239,68,68,0.15)', color: readPercentage >= 80 ? '#22c55e' : readPercentage >= 50 ? '#f59e0b' : '#ef4444' }}>{readPercentage}%</span>
                            <button onClick={() => setExpandedGrade(isExpanded ? null : g.id)} className="text-[10px] px-2 py-0.5 rounded-lg hover:bg-[oklch(95%_0.01_175)] transition" style={{ color: TEXT_MUTED_LUXE }}>
                              {isExpanded ? 'Masquer' : 'Détails'}
                            </button>
                          </div>
                          {isExpanded && (
                            <div className="mt-2 space-y-1">
                              {reads.length > 0 ? (
                                reads.map(r => (
                                  <div key={r.id} className="flex items-center justify-between text-[11px] py-1 px-2 rounded-lg bg-[oklch(97%_0.005_175)]">
                                    <div className="flex items-center gap-2">
                                      <div className="w-5 h-5 rounded-full flex items-center justify-center text-[8px] font-bold" style={{ background: `${ACCENT}20`, color: ACCENT }}>{r.user?.name?.charAt(0) || '?'}</div>
                                      <span style={{ color: TEXT_PRIMARY }}>{r.user?.name || 'Inconnu'}</span>
                                      <span className="text-[9px] px-1 py-0.5 rounded" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6' }}>{r.user?.role}</span>
                                    </div>
                                    <span style={{ color: TEXT_MUTED_LUXE }}>{r.readAt ? new Date(r.readAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</span>
                                  </div>
                                ))
                              ) : (
                                <div className="text-[11px] py-2 text-center" style={{ color: TEXT_MUTED_LUXE }}>Aucune lecture pour le moment</div>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
