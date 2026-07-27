import { readFile } from 'node:fs/promises'

export function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase())
}

export function parseUrls(value) {
  if (!value) return []
  return [
    ...new Set(
      String(value)
        .split(/[\n,]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ]
}

export async function collectUrls(input, filePath) {
  const inline = parseUrls(input)
  if (!filePath) return inline
  const fromFile = parseUrls(await readFile(filePath, 'utf8'))
  return [...new Set([...inline, ...fromFile])]
}

export function validateUrls(urls) {
  if (urls.length > 100) throw new RangeError('За один запуск можно отправить не более 100 URL.')
  for (const value of urls) {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new TypeError(`Поддерживаются только HTTP(S) URL: ${value}`)
    }
  }
}

export class ApiClient {
  constructor({ token, baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 30_000 }) {
    if (!token) throw new TypeError('Не указан api-token.')
    const parsedBase = new URL(baseUrl)
    const isLocal = ['localhost', '127.0.0.1'].includes(parsedBase.hostname)
    if (parsedBase.protocol !== 'https:' && !isLocal) throw new TypeError('Для API разрешен только HTTPS.')

    this.token = token
    this.baseUrl = parsedBase.toString().replace(/\/$/, '')
    this.fetch = fetchImpl
    this.timeoutMs = timeoutMs
  }

  submit(siteId, urls, engines, submissionMode) {
    return this.request('POST', '/submit', { siteId, urls, engines, submissionMode })
  }

  checkSitemap(sitemapId) {
    return this.request('POST', `/sitemaps/${encodeURIComponent(sitemapId)}/check`, {})
  }

  startCrawlAudit(siteId, maxDepth) {
    return this.request('POST', `/sites/${encodeURIComponent(siteId)}/crawl-audit`, {
      respectRobots: true,
      respectNofollow: true,
      maxDepth,
    })
  }

  async request(method, path, body) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)
    try {
      const response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': 'index-now-ru-github-action/1.0',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      })
      const text = await response.text()
      let data
      try {
        data = text ? JSON.parse(text) : {}
      } catch {
        throw new Error(`API вернул ответ в неизвестном формате: HTTP ${response.status}`)
      }
      if (!response.ok) {
        const error = new Error(data?.error || `Ошибка API: HTTP ${response.status}`)
        error.status = response.status
        error.body = data
        throw error
      }
      return data
    } finally {
      clearTimeout(timer)
    }
  }
}
