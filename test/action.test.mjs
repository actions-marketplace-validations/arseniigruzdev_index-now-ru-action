import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiClient, parseBoolean, parseUrls, validateUrls } from '../src/lib.js'

test('разбирает уникальные URL из строк и запятых', () => {
  assert.deepEqual(parseUrls('https://a.test/one,\nhttps://a.test/two\nhttps://a.test/one'), [
    'https://a.test/one',
    'https://a.test/two',
  ])
})

test('проверяет булевы значения', () => {
  assert.equal(parseBoolean('true'), true)
  assert.equal(parseBoolean('OFF', true), false)
  assert.equal(parseBoolean('', true), true)
})

test('ограничивает пакет ста URL', () => {
  assert.throws(() => validateUrls(Array.from({ length: 101 }, (_, index) => `https://a.test/${index}`)), /100/)
})

test('API-ключ находится только в Authorization', async () => {
  let request
  const client = new ApiClient({
    token: 'secret',
    baseUrl: 'http://localhost:3777/api/v1',
    fetchImpl: async (url, init) => {
      request = { url, init }
      return new Response(JSON.stringify({ submitted: 1, data: [] }), { status: 200 })
    },
  })

  await client.submit('site', ['https://a.test/new'], ['indexnow_org'], 'normal')
  assert.equal(request.url.includes('secret'), false)
  assert.equal(request.init.headers.Authorization, 'Bearer secret')
})
