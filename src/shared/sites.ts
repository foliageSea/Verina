export type NavSite = {
  id: string
  name: string
  domain: string
  description: string
  url: string
  favicon?: string
  accent?: string
  glow?: string
}

export type SiteMetadataResult = {
  ok: boolean
  url: string
  domain: string
  title: string
  description: string
  favicon: string
  error?: string
}

export const DEFAULT_NAV_SITES: NavSite[] = [
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    domain: 'bilibili.com',
    description: '干杯 (゜-゜)つロ 弹幕视频网',
    url: 'https://www.bilibili.com',
    accent: '#fb7299',
    glow: 'rgba(251, 114, 153, 0.22)'
  },
  {
    id: 'douyin',
    name: '抖音',
    domain: 'douyin.com',
    description: '记录美好生活 · 短视频与直播',
    url: 'https://www.douyin.com',
    accent: '#fe2c55',
    glow: 'rgba(254, 44, 85, 0.22)'
  }
]

export function normalizeSiteUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

  try {
    const parsed = new URL(withProtocol)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (!parsed.hostname) return null
    return parsed.href
  } catch {
    return null
  }
}

export function extractSiteDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return url
  }
}
