#!/usr/bin/env node
/**
 * Kelasi 360 — e2e du parcours « qui encaisse » (P0 du conseil).
 *
 * Prérequis : serveur démarré avec une base seedée (SAG admin@edugest.app /
 * admin123), comme scripts/security-tests.
 *
 * Usage : node scripts/e2e-tests/run-money-loop.mjs [baseUrl]
 *
 * Scénario : école → matière → import CSV élèves → frais → paiement partiel →
 * reçu PDF → bulletin (verrou) → note refusée → déverrouillage → note acceptée
 * → audit école → relances impayés → rapprochement Mobile Money → nettoyage.
 */
const BASE = process.argv[2] || process.env.BASE_URL || 'http://localhost:3000';
const PWD = 'admin123';
const TS = Date.now().toString(36);

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log(`  ❌ ${name}${extra ? ` — ${extra}` : ''}`); }
}

async function api(method, path, { token, body, raw = false } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Cookie: token } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
  if (raw) return { status: res.status, headers: res.headers, buffer: Buffer.from(await res.arrayBuffer()) };
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json, setCookies };
}

async function login(email, password = PWD) {
  const r = await api('POST', '/api/auth', { body: { email, password } });
  const cookie = (r.setCookies || []).filter(c => c.startsWith('edugest_token=')).map(c => c.split(';')[0]).join('; ');
  if (r.status !== 200 || !cookie) throw new Error(`Login impossible ${email} (${r.status})`);
  return cookie;
}

const pick = (obj, ...paths) => {
  for (const p of paths) {
    const v = p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
};

console.log(`\n🧪 Kelasi 360 — e2e parcours payant sur ${BASE}\n`);

let SAG;
try {
  SAG = await login('admin@edugest.app');
  console.log('✔ Connexion SUPER_ADMIN_GLOBAL');
} catch (e) {
  console.error(`⛔ ${e.message} — le serveur est-il démarré avec la base seedée ?`);
  process.exit(1);
}

let schoolId = null;
try {
  // ── 1. École STANDARD + admin ─────────────────────────────────────────────
  const adminEmail = `e2e-admin-${TS}@edugest-test.app`;
  const schoolRes = await api('POST', '/api/schools', {
    token: SAG,
    body: {
      name: `École E2E ${TS}`, shortName: `E2${TS.slice(-3)}`, email: `e2e-${TS}@edugest-test.app`,
      phone: `+243910${TS.slice(-5)}`, city: 'Kinshasa', province: 'Kinshasa', country: 'RDC',
      subscriptionTier: 'STANDARD', adminName: `Admin E2E`, adminEmail, adminPassword: PWD,
    },
  });
  schoolId = pick(schoolRes.json, 'data.school.id', 'data.id');
  ok('École STANDARD créée', (schoolRes.status === 200 || schoolRes.status === 201) && !!schoolId, `status ${schoolRes.status}`);

  const ADMIN = await login(adminEmail);

  // ── 2. Classe + année (créées avec l'école) ──────────────────────────────
  const classesRes = await api('GET', `/api/classes?schoolId=${schoolId}`, { token: ADMIN });
  const classes = pick(classesRes.json, 'data') || [];
  const firstClass = classes[0];
  const classId = firstClass?.id;
  const schoolYearId = pick(firstClass, 'schoolYearId', 'schoolYear.id');
  ok('Classe et année scolaire disponibles', !!classId && !!schoolYearId, `${classes.length} classe(s)`);
  if (!classId || !schoolYearId) throw new Error('classe/année introuvables');

  // ── 3. Matière ────────────────────────────────────────────────────────────
  const subjectRes = await api('POST', '/api/subjects', {
    token: ADMIN,
    body: { name: `Maths ${TS}`, schoolId, schoolYearId, classId, coefficient: 2 },
  });
  const subjectId = pick(subjectRes.json, 'data.id', 'data.subject.id', 'id');
  ok('Matière créée', subjectRes.status === 200 || subjectRes.status === 201, `status ${subjectRes.status}`);

  // ── 4. Import CSV élèves (dry-run puis réel) ─────────────────────────────
  const csv = [
    'prénom,nom,classe,sexe,téléphone parent',
    `Alice,E2E-${TS},${firstClass.name},F,`,
    `Bob,E2E-${TS},${firstClass.name},M,`,
    `,Sans-Prenom,${firstClass.name},M,`,
  ].join('\n');
  const dry = await api('POST', '/api/school/import-csv', { token: ADMIN, body: { type: 'students', schoolId, csv, dryRun: true } });
  ok('Import CSV dry-run : 2 valides, 1 rejetée',
    dry.status === 200 && pick(dry.json, 'data.created') === 2 && pick(dry.json, 'data.errors')?.length === 1,
    JSON.stringify(pick(dry.json, 'data') ?? dry.json));

  const real = await api('POST', '/api/school/import-csv', { token: ADMIN, body: { type: 'students', schoolId, csv } });
  ok('Import CSV réel : 2 élèves créés', real.status === 200 && pick(real.json, 'data.created') === 2,
    JSON.stringify(pick(real.json, 'data') ?? real.json));

  const studentsRes = await api('GET', `/api/students?schoolId=${schoolId}&limit=10`, { token: ADMIN });
  const students = pick(studentsRes.json, 'data') || [];
  const studentId = students.find(s => s.firstName === 'Alice')?.id;
  ok('Élèves visibles via l’API', !!studentId);

  // ── 5. Frais + paiement partiel ──────────────────────────────────────────
  const feeRes = await api('POST', '/api/school-fees', {
    token: ADMIN,
    body: { name: `Frais T1 ${TS}`, amount: 50000, trimester: 'T1', classId, schoolId },
  });
  ok('Frais T1 créés', feeRes.status === 200 || feeRes.status === 201, `status ${feeRes.status}`);

  const payRes = await api('POST', '/api/payments', {
    token: ADMIN,
    body: { studentId, schoolId, amount: 50000, paidAmount: 20000, trimester: 'T1', paymentMethod: 'CASH' },
  });
  const paymentId = pick(payRes.json, 'data.id', 'payment.id', 'id');
  ok('Paiement partiel enregistré', payRes.status === 200 || payRes.status === 201, `status ${payRes.status} ${JSON.stringify(payRes.json).slice(0, 160)}`);

  if (paymentId) {
    const receipt = await api('GET', `/api/payments/receipt/${paymentId}`, { token: ADMIN, raw: true });
    ok('Reçu PDF généré', receipt.status === 200 && (receipt.headers.get('content-type') || '').includes('pdf'),
      `status ${receipt.status} type ${receipt.headers.get('content-type')}`);
  } else {
    ok('Reçu PDF généré', false, 'id de paiement introuvable dans la réponse');
  }

  // ── 6. Enseignant ────────────────────────────────────────────────────────
  const teacherEmail = `e2e-teacher-${TS}@edugest-test.app`;
  const teacherPhone = `+243920${TS.slice(-5)}`;
  const teacherRes = await api('POST', '/api/users', {
    token: ADMIN,
    body: { name: `Prof E2E ${TS}`, email: teacherEmail, phone: teacherPhone, password: PWD, role: 'TEACHER', schoolId },
  });
  ok('Enseignant créé', teacherRes.status === 200 || teacherRes.status === 201, `status ${teacherRes.status}`);
  const TEACHER = await login(teacherEmail);

  const gradeBody = { studentId, subjectId, classId, trimester: 'T1', score: 14, schoolYearId };
  const gradeBefore = await api('POST', '/api/grades', { token: TEACHER, body: gradeBody });
  ok('Note créée avant publication du bulletin', gradeBefore.status === 200 || gradeBefore.status === 201,
    `status ${gradeBefore.status} ${JSON.stringify(gradeBefore.json).slice(0, 120)}`);

  // ── 7. Bulletin → verrouillage ───────────────────────────────────────────
  const cardRes = await api('POST', '/api/report-cards', {
    token: ADMIN,
    body: { studentId, trimester: 'T1', decision: 'PASSED', schoolId, average: 14 },
  });
  ok('Bulletin enregistré (verrouillé par défaut)', cardRes.status === 200 || cardRes.status === 201, `status ${cardRes.status}`);

  const gradeLocked = await api('POST', '/api/grades', { token: TEACHER, body: { ...gradeBody, score: 16 } });
  ok('Modification de note REFUSÉE après publication', gradeLocked.status === 403 && pick(gradeLocked.json, 'code') === 'GRADES_LOCKED',
    `status ${gradeLocked.status} ${JSON.stringify(gradeLocked.json).slice(0, 120)}`);

  const unlock = await api('PATCH', '/api/report-cards', { token: ADMIN, body: { studentId, trimester: 'T1', schoolYearId, isUnlocked: true } });
  ok('Déverrouillage par la direction', unlock.status === 200, `status ${unlock.status}`);

  const gradeAfter = await api('POST', '/api/grades', { token: TEACHER, body: { ...gradeBody, score: 16 } });
  ok('Note modifiée après déverrouillage', gradeAfter.status === 200 || gradeAfter.status === 201, `status ${gradeAfter.status}`);

  // ── 8. Audit côté école ─────────────────────────────────────────────────
  const audit = await api('GET', `/api/audit?schoolId=${schoolId}&limit=100`, { token: ADMIN });
  const auditActions = (pick(audit.json, 'data') || []).map(a => a.action);
  ok('Audit école lisible par l’admin', audit.status === 200, `status ${audit.status}`);
  ok('Audit contient l’import CSV et le déverrouillage',
    auditActions.includes('BULK_IMPORT') && auditActions.includes('REPORT_CARD_UNLOCKED'),
    auditActions.slice(0, 8).join(','));

  const auditCsv = await api('GET', `/api/audit?schoolId=${schoolId}&format=csv`, { token: ADMIN, raw: true });
  ok('Export CSV de l’audit', auditCsv.status === 200 && auditCsv.buffer.toString('utf8').includes('action'),
    `status ${auditCsv.status}`);

  // ── 9. Relances impayés ──────────────────────────────────────────────────
  const reminders = await api('GET', `/api/debts/reminders?schoolId=${schoolId}`, { token: ADMIN });
  const family = pick(reminders.json, 'data.families')?.[0];
  ok('Liste des familles en retard', reminders.status === 200 && !!family && family.total > 0,
    `status ${reminders.status} total ${family?.total}`);

  // ── 10. Rapprochement Mobile Money ──────────────────────────────────────
  const statement = 'date,reference,montant,devise,telephone\n2026-12-19,MPESA-INCONNU-999,12345,KES,+254700000000';
  const recon = await api('POST', '/api/payment-transactions/reconcile', { token: ADMIN, body: { schoolId, csv: statement } });
  ok('Rapprochement : ligne de relevé sans transaction = signalée',
    recon.status === 200 && pick(recon.json, 'data.summary.unmatchedStatement') === 1,
    JSON.stringify(pick(recon.json, 'data.summary') ?? recon.json).slice(0, 160));
} catch (e) {
  failed++;
  failures.push(`exception : ${e.message}`);
  console.error(`\n⛔ Exception du scénario : ${e.message}`);
} finally {
  // ── Nettoyage : suppression de l'école de test (cascade) ────────────────
  if (schoolId) {
    try {
      const del = await api('DELETE', `/api/schools/${schoolId}`, { token: SAG });
      console.log(del.status === 200 ? '✔ École de test supprimée' : `⚠ Nettoyage : status ${del.status}`);
    } catch { console.warn('⚠ Nettoyage impossible'); }
  }
}

console.log('\n════════════════════════════════════');
console.log(`  RÉSULTAT : ${passed} réussis / ${failed} échoués`);
if (failures.length) { console.log('  Échecs :'); for (const f of failures) console.log(`   - ${f}`); }
process.exit(failed ? 1 : 0);
