import { reactive } from 'vue'
import {
  DEFAULT_NAV_SITES,
  extractSiteDomain,
  normalizeSiteUrl,
  type NavSite
} from '../../../shared/sites'

const NAV_SITES_STORAGE_KEY = 'verina.navSites'

export const navSites = reactive<NavSite[]>([])
export const loadingNavSiteIds = reactive<Record<string, boolean>>({})

let initialized = false

function cloneDefaultSites(): NavSite[] {
  return DEFAULT_NAV_SITES.map((site) => ({ ...site }))
}

export function createNavSiteId(): string {
  return `site-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
}

export function saveNavSites(): void {
  try {
    localStorage.setItem(NAV_SITES_STORAGE_KEY, JSON.stringify(navSites))
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadNavSites(): void {
  if (initialized) return
  initialized = true

  const raw = localStorage.getItem(NAV_SITES_STORAGE_KEY)
  if (!raw) {
    navSites.splice(0, navSites.length, ...cloneDefaultSites())
    return
  }

  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) {
      navSites.splice(0, navSites.length, ...cloneDefaultSites())
      return
    }

    const validSites: NavSite[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue
      const record = item as Partial<NavSite>
      if (typeof record.url !== 'string') continue
      const normalizedUrl = normalizeSiteUrl(record.url)
      if (!normalizedUrl) continue

      const domain =
        typeof record.domain === 'string' && record.domain.trim()
          ? record.domain.trim()
          : extractSiteDomain(normalizedUrl)

      validSites.push({
        id: typeof record.id === 'string' && record.id ? record.id : createNavSiteId(),
        name: typeof record.name === 'string' && record.name.trim() ? record.name.trim() : domain,
        domain,
        description: typeof record.description === 'string' ? record.description.trim() : '',
        url: normalizedUrl,
        favicon: typeof record.favicon === 'string' ? record.favicon : '',
        accent: typeof record.accent === 'string' ? record.accent : undefined,
        glow: typeof record.glow === 'string' ? record.glow : undefined
      })
    }

    navSites.splice(0, navSites.length, ...validSites)
  } catch {
    navSites.splice(0, navSites.length, ...cloneDefaultSites())
  }
}

export async function refreshNavSiteMetadataInBackground(
  siteId: string,
  url: string,
  fillTitle: boolean,
  fillDescription: boolean
): Promise<void> {
  loadingNavSiteIds[siteId] = true
  try {
    const result = await window.api.fetchSiteMetadata(url)
    const target = navSites.find((item) => item.id === siteId)
    if (!target || target.url !== url) return

    if (result.favicon) {
      target.favicon = result.favicon
    }
    if (fillTitle && result.title) {
      target.name = result.title
    }
    if (fillDescription && result.description) {
      target.description = result.description
    }
    saveNavSites()
  } catch {
    // Keep existing site data on background fetch failure.
  } finally {
    delete loadingNavSiteIds[siteId]
  }
}

export function hydrateMissingNavSiteFavicons(): void {
  for (const site of navSites) {
    if (!site.favicon && !loadingNavSiteIds[site.id]) {
      void refreshNavSiteMetadataInBackground(site.id, site.url, false, false)
    }
  }
}

export function findNavSiteByUrl(rawUrl?: string): NavSite | undefined {
  if (!rawUrl) return undefined
  const normalized = normalizeSiteUrl(rawUrl)
  if (!normalized) return undefined
  return navSites.find((item) => item.url === normalized)
}

export function addNavSite(input: {
  url: string
  name?: string
  description?: string
  favicon?: string
  fetchMetadataIfMissing?: boolean
}): NavSite | null {
  const normalized = normalizeSiteUrl(input.url)
  if (!normalized) return null

  const domain = extractSiteDomain(normalized)
  const rawName = (input.name ?? '').trim()
  const rawDescription = (input.description ?? '').trim()
  const favicon = (input.favicon ?? '').trim()

  const newSite: NavSite = {
    id: createNavSiteId(),
    name: rawName || domain,
    domain,
    description: rawDescription,
    url: normalized,
    favicon
  }

  navSites.push(newSite)
  saveNavSites()

  if (input.fetchMetadataIfMissing) {
    void refreshNavSiteMetadataInBackground(newSite.id, normalized, !rawName, !rawDescription)
  }

  return newSite
}

export function removeNavSite(id: string): void {
  const index = navSites.findIndex((item) => item.id === id)
  if (index === -1) return
  navSites.splice(index, 1)
  delete loadingNavSiteIds[id]
  saveNavSites()
}

export function reorderNavSites(fromId: string, targetId: string): void {
  if (!fromId || !targetId || fromId === targetId) return
  const fromIndex = navSites.findIndex((item) => item.id === fromId)
  const toIndex = navSites.findIndex((item) => item.id === targetId)
  if (fromIndex === -1 || toIndex === -1) return

  const [moved] = navSites.splice(fromIndex, 1)
  navSites.splice(toIndex, 0, moved)
  saveNavSites()
}
