import { appendFile, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { ApiClient, collectUrls, parseBoolean, validateUrls } from './lib.js'

function input(name, fallback = '') {
  const key = `INPUT_${name.replaceAll('-', '_').toUpperCase()}`
  return process.env[key]?.trim() || fallback
}

function command(name, value) {
  process.stdout.write(`::${name}::${String(value).replaceAll('\r', '%0D').replaceAll('\n', '%0A')}\n`)
}

async function setOutput(name, value) {
  const rendered = typeof value === 'string' ? value : JSON.stringify(value)
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `${name}<<INDEX_NOW_RU_EOF\n${rendered}\nINDEX_NOW_RU_EOF\n`)
  } else {
    process.stdout.write(`OUTPUT ${name}=${rendered}\n`)
  }
}

async function summary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`, { flag: 'a' })
  }
}

async function run() {
  const token = input('api-token')
  const siteId = input('site-id')
  const failOnError = parseBoolean(input('fail-on-api-error'), true)

  if (token) command('add-mask', token)
  if (!siteId) throw new TypeError('Не указан site-id.')

  const client = new ApiClient({
    token,
    baseUrl: input('api-base-url', 'https://index-now.ru/api/v1'),
  })

  const urls = await collectUrls(input('urls'), input('url-file'))
  validateUrls(urls)

  const report = ['## Index-Now.ru', '']
  try {
    if (urls.length > 0) {
      const engines = input('engines', 'indexnow_org,indexnow_bing,ping')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
      const submission = await client.submit(siteId, urls, engines, input('submission-mode', 'normal'))
      const ids = Array.isArray(submission.data) ? submission.data.map((item) => item.id).filter(Boolean) : []
      await setOutput('submitted', submission.submitted ?? ids.length)
      await setOutput('submission-ids', ids)
      report.push(`- URL принято: **${submission.submitted ?? ids.length}**`)
    } else {
      await setOutput('submitted', 0)
      await setOutput('submission-ids', [])
      report.push('- URL для отправки не переданы.')
    }

    const sitemapId = input('sitemap-id')
    if (sitemapId) {
      const sitemap = await client.checkSitemap(sitemapId)
      await setOutput('sitemap-check', sitemap)
      report.push('- Проверка Sitemap поставлена в очередь.')
    }

    if (parseBoolean(input('start-crawl-audit'))) {
      const maxDepth = Math.min(Math.max(Number.parseInt(input('crawl-max-depth', '50'), 10) || 50, 0), 100)
      const crawl = await client.startCrawlAudit(siteId, maxDepth)
      const runId = crawl?.data?.runId ?? ''
      await setOutput('crawl-run-id', runId)
      report.push(`- Облачный краулинг запущен${runId ? `: \`${runId}\`` : '.'}`)
    }

    report.push('', '[Открыть дашборд Index-Now.ru](https://index-now.ru/dashboard)')
    await summary(report)
  } catch (error) {
    report.push(`- Ошибка: ${error instanceof Error ? error.message : String(error)}`)
    await summary(report)
    if (failOnError) throw error
    command('warning', error instanceof Error ? error.message : String(error))
  }
}

run().catch((error) => {
  command('error', error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
