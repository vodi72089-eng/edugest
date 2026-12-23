import { NextResponse, type NextRequest } from 'next/server'
import {
  banIp,
  checkBan,
  checkRateLimit,
  classifyUserAgent,
  getBucket,
  getClientIp,
  isApiPath,
  isMachineEndpoint,
  isPublicApiPath,
  isStaticAsset,
  isTrapPath,
  shouldNoindex,
} from '@/lib/bot-guard'

/**
 * Proxy anti-scraping (Next 16 — ex-middleware).
 *
 * Couches :
 *  1. chemins pièges (/.env, /wp-admin…) → 403 + bannissement temporaire de l'IP ;
 *  2. filtrage User-Agent (robots IA et outils de scraping bloqués, SEO et
 *     aperçus de liens autorisés en GET/HEAD sur les pages publiques,
 *     application desktop et webhooks jamais touchés) ;
 *  3. limitation de débit par IP (pages, API publiques, narration, API) ;
 *  4. en-têtes X-Robots-Tag: noindex sur les API, /find-child et /verify/*.
 */

const NOINDEX_HEADER = 'noindex, nofollow, noarchive'

function textResponse(status: 403 | 429, body: string, extraHeaders?: Record<string, string>) {
  return new NextResponse(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const method = request.method
  const isRead = method === 'GET' || method === 'HEAD'
  const ip = getClientIp(request.headers)

  // 1. Chemins pièges — aucune route légitime de l'application.
  if (isTrapPath(pathname)) {
    banIp(ip, `trap ${pathname}`)
    return textResponse(403, 'Forbidden')
  }

  // Assets statiques et fichiers d'indexation : laissés passer sans contrôle.
  if (isStaticAsset(pathname) || pathname === '/robots.txt' || pathname === '/sitemap.xml') {
    return NextResponse.next()
  }

  // Endpoints machine (webhooks de paiement, WhatsApp, sync desktop) :
  // authentifiés/signés au niveau de la route — ne jamais les bloquer ici.
  if (isMachineEndpoint(pathname)) {
    return NextResponse.next()
  }

  const ua = request.headers.get('user-agent')
  const verdict = classifyUserAgent(ua)

  // Application Electron : toujours autorisée (pas de bannissement partagé).
  if (verdict === 'desktop-app') {
    return NextResponse.next()
  }

  // 2. IP bannie temporairement (suite à piège ou excès massif).
  const ban = checkBan(ip)
  if (ban.blocked) {
    return textResponse(403, 'Forbidden', {
      'Retry-After': String(ban.retryAfterSec ?? 600),
    })
  }

  const isApi = isApiPath(pathname)

  // 3. Filtrage User-Agent.
  if (verdict === 'ai-scraper') {
    return textResponse(403, 'Forbidden')
  }

  if (isApi) {
    if (isPublicApiPath(pathname)) {
      // API publiques : navigateur, application desktop ou robot autorisé en lecture.
      if (verdict === 'allowed-bot') {
        if (!isRead) return textResponse(403, 'Forbidden')
      } else if (verdict !== 'browser') {
        return textResponse(403, 'Forbidden')
      }
    }
    // API générale : seuls les UA IA/scrapers connus sont refusés (ci-dessus).
  } else {
    // Pages : navigateur ou robot SEO/social autorisé en lecture uniquement.
    if (verdict === 'allowed-bot') {
      if (!isRead) return textResponse(403, 'Forbidden')
    } else if (verdict !== 'browser') {
      return textResponse(403, 'Forbidden')
    }
  }

  // 4. Limitation de débit par IP.
  const bucket = getBucket(pathname)
  const rate = checkRateLimit(ip, bucket)
  if (rate.blocked) {
    return textResponse(429, 'Too Many Requests', {
      'Retry-After': String(rate.retryAfterSec ?? 60),
    })
  }

  // 5. Réponse normale + en-têtes noindex ciblés.
  const response = NextResponse.next()
  if (shouldNoindex(pathname)) {
    response.headers.set('X-Robots-Tag', NOINDEX_HEADER)
  }
  return response
}

export const config = {
  // Tout sauf les assets Next (le proxy gère lui-même les autres fichiers statiques).
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
