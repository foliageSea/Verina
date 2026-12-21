import { nativeImage, net } from 'electron'
import { extractSiteDomain, normalizeSiteUrl, type SiteMetadataResult } from '../shared/sites'

const PAGE_TIMEOUT_MS = 8000
const ICON_TIMEOUT_MS = 5000
const MAX_HTML_BYTES = 256 * 1024
const MAX_ICON_DOWNLOAD_BYTES = 512 * 1024
const MAX_RAW_ICON_DATA_BYTES = 128 * 1024
const MAX_SVG_BYTES = 64 * 1024
const MAX_ICON_CANDIDATES = 6
const TARGET_ICON_SIZE = 128

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'

type IconCandidate = {
  url: string
  score: number
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function parseTagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const attrRegex = /([a-zA-Z0-9:-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match: RegExpExecArray | null

  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase()
    if (key === 'link' || key === 'meta') continue
    const value = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[key] = value.trim()
  }

  return attrs
}

function extractTitle(html: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  if (titleMatch?.[1]) {
    const cleaned = decodeHtmlEntities(titleMatch[1])
    if (cleaned) return cleaned
  }

  const metaRegex = /<meta\b[^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(match[0])
    const prop = (attrs.property || attrs.name || '').toLowerCase()
    if ((prop === 'og:title' || prop === 'twitter:title') && attrs.content) {
      const cleaned = decodeHtmlEntities(attrs.content)
      if (cleaned) return cleaned
    }
  }

  return ''
}

function extractDescription(html: string): string {
  const metaRegex = /<meta\b[^>]*>/gi
  let match: RegExpExecArray | null
  let fallback = ''

  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(match[0])
    const name = (attrs.name || '').toLowerCase()
    const prop = (attrs.property || '').toLowerCase()
    if (!attrs.content) continue

    if (name === 'description') {
      const cleaned = decodeHtmlEntities(attrs.content)
      if (cleaned) return cleaned
    } else if (!fallback && (prop === 'og:description' || name === 'twitter:description')) {
      fallback = decodeHtmlEntities(attrs.content)
    }
  }

  return fallback
}

function parseMaxIconSize(sizes?: string): number {
  if (!sizes) return 0
  if (sizes.toLowerCase() === 'any') return 256
  let best = 0
  for (const part of sizes.split(/\s+/)) {
    const match = /^(\d+)x(\d+)$/i.exec(part)
    if (match) {
      const size = Math.max(parseInt(match[1], 10), parseInt(match[2], 10))
      if (size > best) best = size
    }
  }
  return best
}

function scoreIconCandidate(rel: string, href: string, type?: string, sizes?: string): number {
  let score = 0
  const lowerRel = rel.toLowerCase()
  const lowerHref = href.toLowerCase()
  const lowerType = (type || '').toLowerCase()

  if (lowerRel.includes('apple-touch-icon')) {
    score += 75
  } else if (lowerRel.includes('icon')) {
    score += 60
  } else {
    score += 30
  }

  if (lowerType.includes('svg') || lowerHref.endsWith('.svg')) {
    score += 35
  } else if (lowerType.includes('png') || lowerHref.endsWith('.png')) {
    score += 20
  } else if (lowerType.includes('webp') || lowerHref.endsWith('.webp')) {
    score += 15
  }

  const maxSize = parseMaxIconSize(sizes)
  if (maxSize >= 64 && maxSize <= 256) {
    score += 30
  } else if (maxSize >= 32) {
    score += 18
  } else if (maxSize > 256) {
    score += 12
  } else if (maxSize > 0) {
    score += 5
  }

  return score
}

function extractIconCandidates(html: string, baseUrl: string, initialUrl: string): string[] {
  const candidates = new Map<string, number>()

  const addCandidate = (rawHref: string, score: number): void => {
    if (!rawHref) return
    const trimmed = rawHref.trim()
    if (!trimmed) return

    if (/^data:image\//i.test(trimmed)) {
      const existing = candidates.get(trimmed) ?? -1
      if (score > existing) candidates.set(trimmed, score)
      return
    }

    try {
      const resolved = new URL(trimmed, baseUrl)
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return
      const existing = candidates.get(resolved.href) ?? -1
      if (score > existing) candidates.set(resolved.href, score)
    } catch {
      // Ignore invalid icon href.
    }
  }

  const linkRegex = /<link\b[^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = linkRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(match[0])
    const rel = (attrs.rel || '').toLowerCase()
    if (!attrs.href || !rel) continue

    const isIconRel =
      rel === 'icon' ||
      rel === 'shortcut icon' ||
      rel.includes('apple-touch-icon') ||
      rel === 'fluid-icon' ||
      /\bicon\b/.test(rel)

    if (!isIconRel || rel === 'mask-icon') continue

    const score = scoreIconCandidate(rel, attrs.href, attrs.type, attrs.sizes)
    addCandidate(attrs.href, score)
  }

  try {
    const finalOrigin = new URL(baseUrl).origin
    addCandidate(`${finalOrigin}/favicon.ico`, 10)
  } catch {
    // Ignore invalid baseUrl.
  }

  try {
    const initialOrigin = new URL(initialUrl).origin
    addCandidate(`${initialOrigin}/favicon.ico`, 5)
  } catch {
    // Ignore invalid initialUrl.
  }

  const sorted: IconCandidate[] = Array.from(candidates.entries())
    .map(([url, score]) => ({ url, score }))
    .sort((a, b) => b.score - a.score)

  return sorted.slice(0, MAX_ICON_CANDIDATES).map((item) => item.url)
}

async function readResponseBuffer(response: Response, maxBytes: number): Promise<Buffer> {
  if (!response.body) {
    const arrayBuffer = await response.arrayBuffer()
    return Buffer.from(arrayBuffer.slice(0, maxBytes))
  }

  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue

      const remaining = maxBytes - total
      if (remaining <= 0) {
        await reader.cancel().catch(() => {})
        break
      }

      if (value.byteLength > remaining) {
        chunks.push(Buffer.from(value.subarray(0, remaining)))
        total += remaining
        await reader.cancel().catch(() => {})
        break
      }

      chunks.push(Buffer.from(value))
      total += value.byteLength
    }
  } finally {
    reader.releaseLock()
  }

  return Buffer.concat(chunks, total)
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  headers: Record<string, string>
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    return await net.fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers
    })
  } finally {
    clearTimeout(timer)
  }
}

function detectImageMimeFromBuffer(buffer: Buffer): string | null {
  if (buffer.length < 4) return null

  // PNG
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png'
  }

  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }

  // GIF
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return 'image/gif'
  }

  // WEBP (RIFF....WEBP)
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }

  // ICO / CUR
  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    (buffer[2] === 0x01 || buffer[2] === 0x02) &&
    buffer[3] === 0x00
  ) {
    return 'image/x-icon'
  }

  // BMP
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return 'image/bmp'
  }

  return null
}

function isLikelySvg(buffer: Buffer, contentType: string): boolean {
  if (contentType.includes('image/svg+xml')) return true
  const head = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))
}

async function fetchIconAsDataUrl(candidateUrl: string, referer: string): Promise<string> {
  if (/^data:image\//i.test(candidateUrl)) {
    return candidateUrl.length <= MAX_RAW_ICON_DATA_BYTES * 1.5 ? candidateUrl : ''
  }

  try {
    const response = await fetchWithTimeout(candidateUrl, ICON_TIMEOUT_MS, {
      'User-Agent': BROWSER_USER_AGENT,
      Referer: referer,
      Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
    })

    if (!response.ok) return ''

    const contentType = (response.headers.get('content-type') || '').toLowerCase()
    const buffer = await readResponseBuffer(response, MAX_ICON_DOWNLOAD_BYTES)
    if (buffer.length === 0) return ''

    if (isLikelySvg(buffer, contentType)) {
      if (buffer.length > MAX_SVG_BYTES) return ''
      return `data:image/svg+xml;base64,${buffer.toString('base64')}`
    }

    const image = nativeImage.createFromBuffer(buffer)
    if (!image.isEmpty()) {
      const { width, height } = image.getSize()
      const finalImage =
        width > TARGET_ICON_SIZE || height > TARGET_ICON_SIZE
          ? image.resize(
              width >= height ? { width: TARGET_ICON_SIZE } : { height: TARGET_ICON_SIZE }
            )
          : image
      const pngBuffer = finalImage.toPNG()
      if (pngBuffer.length > 0 && pngBuffer.length <= MAX_RAW_ICON_DATA_BYTES) {
        return `data:image/png;base64,${pngBuffer.toString('base64')}`
      }
    }

    const detectedMime = detectImageMimeFromBuffer(buffer)
    if (detectedMime && buffer.length <= MAX_RAW_ICON_DATA_BYTES) {
      return `data:${detectedMime};base64,${buffer.toString('base64')}`
    }

    return ''
  } catch {
    return ''
  }
}

export async function fetchSiteMetadata(rawUrl: string): Promise<SiteMetadataResult> {
  const normalizedUrl = normalizeSiteUrl(rawUrl)
  if (!normalizedUrl) {
    return {
      ok: false,
      url: rawUrl,
      domain: '',
      title: '',
      description: '',
      favicon: '',
      error: '请输入有效的网址'
    }
  }

  let finalUrl = normalizedUrl
  let title = ''
  let description = ''
  let html = ''
  let pageFetchOk = false

  try {
    const response = await fetchWithTimeout(normalizedUrl, PAGE_TIMEOUT_MS, {
      'User-Agent': BROWSER_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
    })

    if (response.url) {
      finalUrl = response.url
    }

    if (response.ok) {
      pageFetchOk = true
      const contentType = (response.headers.get('content-type') || '').toLowerCase()
      if (!contentType || contentType.includes('text/html') || contentType.includes('xml')) {
        const buffer = await readResponseBuffer(response, MAX_HTML_BYTES)
        html = buffer.toString('utf8')
        title = extractTitle(html)
        description = extractDescription(html)
      }
    }
  } catch {
    // Even if HTML fetch fails, still attempt /favicon.ico below.
  }

  const candidates = extractIconCandidates(html, finalUrl, normalizedUrl)
  let favicon = ''

  for (const candidate of candidates) {
    favicon = await fetchIconAsDataUrl(candidate, finalUrl)
    if (favicon) break
  }

  const domain = extractSiteDomain(finalUrl)

  return {
    ok: pageFetchOk || Boolean(favicon),
    url: normalizedUrl,
    domain,
    title,
    description,
    favicon,
    ...(!pageFetchOk && !favicon ? { error: '未能连接到该网站，已保留当前网址' } : {})
  }
}
