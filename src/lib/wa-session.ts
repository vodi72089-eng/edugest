/**
 * Routage multi-sessions du serveur WhatsApp (BAILYS).
 *
 * Un seul serveur héberge une session isolée par école. Chaque appel doit donc
 * indiquer la session (= identifiant d'école) ; sans identifiant on retombe sur
 * la session « default » (rétrocompatibilité mono-session).
 */
export function withWaSession(url: string, schoolId?: string | null): string {
  const session = encodeURIComponent((schoolId || 'default').trim() || 'default');
  return `${url}${url.includes('?') ? '&' : '?'}session=${session}`;
}
