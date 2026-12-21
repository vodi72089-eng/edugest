import { NextRequest, NextResponse } from 'next/server'
import { computeSchoolDebts } from '@/lib/debts'
import { requirePermission, verifySchoolAccess } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission(request, 'payments:read')
    if ('error' in authResult) return authResult.error

    const { searchParams } = new URL(request.url)
    const schoolId = searchParams.get('schoolId')

    if (!schoolId) {
      return NextResponse.json({ error: 'schoolId required' }, { status: 400 })
    }

    if (!verifySchoolAccess(authResult.user, schoolId)) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 })
    }

    // Calcul partagé avec les relances (src/lib/debts.ts) : même vérité.
    const debts = await computeSchoolDebts(schoolId)
    return NextResponse.json(debts)
  } catch (error) {
    console.error('GET /api/debts error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
