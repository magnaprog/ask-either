// node tests/test_search.mjs (Node 24). Exercise the engine HTTP hook without a login or network.
import assert from 'node:assert/strict'
import { register } from '../mod/hooks/register.ts'

const hooks = {}
register((event, match, fn) => { hooks[event] = { match, fn } })
const engine = { plugin: 'engine' }
const next = Object.assign(e => e, { origin: engine })
const astra = 'gpt-6.3-astra'
const haiku = 'claude-haiku-5-5'
const luna = 'gpt-6-luna'
const tool = { name: 'web_search', type: 'web_search_20250305', allowed_domains: ['example.org'] }
const search = {
  model: haiku, messages: [{ role: 'user', content: 'Perform a web search for the query: example' }],
  tools: [tool], output_config: { effort: 'medium' },
  data_flow: { edges: [{ source: { tool_name: 'WebSearch' }, trigger: { tool_use_id: 'call_1' } }] },
}

async function send(request, selected = astra) {
  const $ = {
    session: { model: async () => selected }, plugin: { root: '/test' },
    process: { hookEnv: async () => ({}), async *spawn() { yield { stream: 'stdout', text: '/test/socket\n' } } },
  }
  const { match, fn } = hooks['http.fetch']
  const body = JSON.stringify(request)
  const e = { url: 'https://api.anthropic.com/v1/messages', init: { body, headers: { authorization: 'test' } } }
  const result = match.init.body.test(body) ? await fn($, e, next) : e
  if (result === e) return undefined
  assert.equal(result.init.socketPath, '/test/socket')
  assert.equal(result.init.headers, undefined)
  return JSON.parse(result.init.body)
}

const expected = { ...search, model: luna, output_config: { effort: 'low' } }
assert.deepEqual(await send(search), expected)
assert.deepEqual(await send({ ...search, model: astra }), expected)
assert.equal(await send(search, haiku), undefined)
assert.equal(await send({ ...search, data_flow: undefined }), undefined)
assert.equal(await send(JSON.parse(JSON.stringify(search).replace('call_1', 'toolu_1'))), undefined)
assert.equal(await send({ ...search, tools: [] }), undefined)
const chat = { model: astra, messages: [], output_config: { effort: 'high' } }
assert.deepEqual(await send(chat), chat)

const spawn = hooks['agent.spawn']
assert.deepEqual(spawn.match, { subagentType: 'web-fetch' })
const agent = { parentModel: astra, provider: engine }
assert.equal(spawn.fn({}, agent, next).model, luna)
assert.equal(spawn.fn({}, { ...agent, parentModel: haiku }, next).model, undefined)
assert.equal(spawn.fn({}, { ...agent, model: 'opus' }, next).model, 'opus')
const reader = { ...chat, model: luna, system: 'You are a web-reading specialist for Claude Code', tools: [{ name: 'WebFetch' }] }
assert.deepEqual(await send(reader), { ...reader, output_config: { effort: 'low' } })
assert.deepEqual(await send({ ...chat, model: luna }), { ...chat, model: luna })
