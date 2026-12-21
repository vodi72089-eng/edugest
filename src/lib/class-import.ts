// Import de classes depuis un fichier Excel (.xlsx) ou CSV, sans dépendance :
// un .xlsx est une archive ZIP de XML, on lit donc l'archive avec
// DecompressionStream('deflate-raw') et on extrait le texte des feuilles.
// Colonnes attendues (en-tête facultatif) : Nom, Section, Niveau.

export interface ImportedClass { name: string; section: string; level: string }

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
}

// ── CSV ────────────────────────────────────────────────────────────────────
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  // Séparateur le plus probable : ; (Excel FR) sinon , ou tabulation.
  const firstLine = text.split(/\r?\n/, 1)[0] || ''
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length
    ? (firstLine.includes(';') ? ';' : (firstLine.includes('\t') ? '\t' : ','))
    : (firstLine.includes('\t') ? '\t' : ',')
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (ch !== '\r') cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(c => c.trim()))
}

// ── Zip minimal (lecture) ───────────────────────────────────────────────────
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw')
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function readZipEntries(buf: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  // Fin du répertoire central (signature 0x06054b50), recherchée depuis la fin.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('Fichier .xlsx invalide (archive illisible)')
  const count = view.getUint16(eocd + 10, true)
  let ptr = view.getUint32(eocd + 16, true)
  const entries = new Map<string, Uint8Array>()
  const dec = new TextDecoder()
  for (let n = 0; n < count; n++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break
    const method = view.getUint16(ptr + 10, true)
    const compSize = view.getUint32(ptr + 20, true)
    const nameLen = view.getUint16(ptr + 28, true)
    const extraLen = view.getUint16(ptr + 30, true)
    const commentLen = view.getUint16(ptr + 32, true)
    const localOffset = view.getUint32(ptr + 42, true)
    const name = dec.decode(buf.subarray(ptr + 46, ptr + 46 + nameLen))
    // En-tête local : le nom et l'extra ont leurs propres longueurs.
    const lNameLen = view.getUint16(localOffset + 26, true)
    const lExtraLen = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + lNameLen + lExtraLen
    const raw = buf.subarray(dataStart, dataStart + compSize)
    entries.set(name, method === 0 ? raw : await inflateRaw(raw))
    ptr += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

// ── XLSX ───────────────────────────────────────────────────────────────────
function sharedStrings(xml: string): string[] {
  const out: string[] = []
  for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    const text = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => decodeXml(m[1])).join('')
    out.push(text)
  }
  return out
}

function columnIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '').toUpperCase()
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export async function parseXlsx(buf: Uint8Array): Promise<string[][]> {
  const entries = await readZipEntries(buf)
  const dec = new TextDecoder()
  const sheetEntry = [...entries.keys()].find(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
  if (!sheetEntry) throw new Error('Aucune feuille trouvée dans le fichier Excel')
  const shared = entries.has('xl/sharedStrings.xml')
    ? sharedStrings(dec.decode(entries.get('xl/sharedStrings.xml')!))
    : []
  const sheetXml = dec.decode(entries.get(sheetEntry)!)
  const rows: string[][] = []
  for (const rowMatch of sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = []
    for (const cellMatch of rowMatch[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1]
      const body = cellMatch[2]
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1]
      const type = /t="([^"]+)"/.exec(attrs)?.[1]
      const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? ''
      let value = ''
      if (type === 's') value = shared[parseInt(raw, 10)] ?? ''
      else if (type === 'inlineStr') value = decodeXml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join(''))
      else value = decodeXml(raw)
      if (ref) row[columnIndex(ref)] = value
      else row.push(value)
    }
    if (row.some(c => c && c.trim())) rows.push(row)
  }
  return rows
}

// ── Normalisation ─────────────────────────────────────────────────────────
const HEADER_WORDS = ['nom', 'classe', 'section', 'niveau', 'level', 'name', 'class', 'grade']

export function rowsToClasses(rows: string[][]): ImportedClass[] {
  if (rows.length === 0) return []
  const first = rows[0].map(c => (c || '').trim().toLowerCase())
  const hasHeader = first.some(c => HEADER_WORDS.includes(c))
  const body = hasHeader ? rows.slice(1) : rows
  const col = (word: string, fallback: number) => {
    const i = first.indexOf(word)
    return hasHeader && i >= 0 ? i : fallback
  }
  const iName = col('nom', 0), iSection = col('section', 1), iLevel = col('niveau', 2)
  const seen = new Set<string>()
  const out: ImportedClass[] = []
  for (const r of body) {
    const name = (r[iName] || '').trim()
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    out.push({ name, section: (r[iSection] || '').trim(), level: (r[iLevel] || '').trim() })
  }
  return out
}

export async function parseClassFile(file: File): Promise<ImportedClass[]> {
  const isXlsx = /\.xlsx$/i.test(file.name) || file.type.includes('spreadsheetml')
  if (isXlsx) return rowsToClasses(await parseXlsx(new Uint8Array(await file.arrayBuffer())))
  const text = await file.text()
  return rowsToClasses(parseCsv(text))
}
