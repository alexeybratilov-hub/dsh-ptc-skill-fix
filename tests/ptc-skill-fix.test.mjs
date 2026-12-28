import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, GUIDANCE, isPtcAgent, rewriteCatalogDecision, rewriteSkillCatalogText } from '../index.js'

const CATALOG_SOURCE = { kind: 'skill-catalog', form: 'catalog', entries: [{ name: 'plan-first', description: 'x' }] }
const wrap = (footer) => '<system-reminder>\n<available_skills>\n- **plan-first**: call the `skill` tool for this description.\n</available_skills>\n\n' + footer + '\n</system-reminder>'

function catalogMessage(text) {
  return { id: 'cat-1', source: CATALOG_SOURCE, content: [{ type: 'text', text }] }
}

function enterDecision(text) {
  return { kind: 'enter', messages: [catalogMessage(text), { id: 'other', content: [{ type: 'text', text: 'keep me' }] }] }
}

function ctxWith(directNames) {
  return {
    tools: { getAll() { return directNames.map(name => ({ name })) } },
  }
}

test('apply registers prompt guidance and a prepended pre-step rewriter', async () => {
  let section, listener, options
  const ctx = {
    systemPrompt: { section(value) { section = value } },
    on(event, fn, opts) { assert.equal(event, 'agent/pre-step'); listener = fn; options = opts },
    tools: { getAll() { return [{ name: 'run_code' }] } },
  }
  apply(ctx)
  assert.equal(section.name, 'ptc:skill-fix')
  assert.equal(section.order, 9500)
  assert.equal(section.interpolate, false)
  assert.equal(section.text, GUIDANCE)
  assert.match(section.text, /inspect\(await tools\.skill\(\{ name \}\)\)/)
  assert.match(section.text, /UNKNOWN_TOOL/)
  assert.deepEqual(options, { prepend: true })

  const before = wrap('If the user names a skill, call the `skill` tool with the exact skill name before taking task actions.\nA user may also invoke a skill directly; do not call the `skill` tool again for that skill.')
  const original = enterDecision(before)
  const result = await listener({ agent: {} }, async () => original)
  const rewritten = result.messages[0].content[0].text
  // The skills list before </available_skills> is preserved verbatim, including any description wording.
  assert.match(rewritten, /- \*\*plan-first\*\*: call the `skill` tool for this description\./)
  // Footer guidance must inspect the nested result, otherwise run_code discards it.
  assert.match(rewritten, /call `inspect\(await tools\.skill\(\{ name: "<exact skill name>" \}\)\)` inside `run_code`/)
  assert.match(rewritten, /do not call `tools\.skill` again for that skill/)
  assert.doesNotMatch(rewritten.slice(rewritten.indexOf('</available_skills>')), /call the `skill` tool/)
  assert.equal(result.messages[1], original.messages[1])
  assert.equal(result.messages[0].source, CATALOG_SOURCE)
})

test('rewriteSkillCatalogText covers initial, empty and replacement catalog phrasing', () => {
  const cases = [
    'call the `skill` tool with the exact skill name before taking task actions',
    'call the `skill` tool with the exact name before acting',
    'do not call the `skill` tool again for that skill',
    'Wait for an updated catalog before calling the `skill` tool.',
    'No skills are currently available through the `skill` tool.',
    'A user may still invoke a skill directly; do not call the `skill` tool for it.',
    'No skills are available through the `skill` tool.',
  ]
  for (const before of cases) {
    const after = rewriteSkillCatalogText(wrap(before))
    assert.match(after, /tools\.skill/)
    const footer = after.slice(after.indexOf('</available_skills>'))
    if (!/do not call/.test(before)) assert.match(footer, /inspect\(await tools\.skill/)
    assert.doesNotMatch(footer, /the `skill` tool|call the `skill`/)
  }
})

test('PTC detection, native safety and enter/reject decisions', async () => {
  const ptcCtx = ctxWith(['run_code'])
  const nativeCtx = ctxWith(['skill', 'read', 'write'])
  const mixedCtx = ctxWith(['run_code', 'skill'])
  assert.equal(isPtcAgent(ptcCtx, {}), true)
  assert.equal(isPtcAgent(nativeCtx, {}), false)
  assert.equal(isPtcAgent(mixedCtx, {}), false)
  assert.equal(isPtcAgent(ptcCtx, undefined), false)

  const before = wrap('call the `skill` tool with the exact skill name')
  const ptcDecision = enterDecision(before)
  const rewritten = rewriteCatalogDecision(ptcCtx, {}, ptcDecision)
  assert.notEqual(rewritten, ptcDecision)
  assert.match(rewritten.messages[0].content[0].text, /inspect\(await tools\.skill/)
  assert.equal(rewriteCatalogDecision(nativeCtx, {}, ptcDecision), ptcDecision)
  assert.equal(rewriteCatalogDecision(mixedCtx, {}, ptcDecision), ptcDecision)
  const rejected = { kind: 'reject', messages: [catalogMessage(before)] }
  assert.equal(rewriteCatalogDecision(ptcCtx, {}, rejected), rejected)
})

test('non-catalog, malformed, unchanged and markerless texts keep identity', () => {
  const ctx = ctxWith(['run_code'])
  const noCatalog = { kind: 'enter', messages: [{ id: 'x', source: { kind: 'user' }, content: [{ type: 'text', text: 'call the `skill` tool' }] }] }
  assert.equal(rewriteCatalogDecision(ctx, {}, noCatalog), noCatalog)
  const alreadyFine = { kind: 'enter', messages: [catalogMessage(wrap('Use `inspect(await tools.skill({ name }))` inside `run_code`.'))] }
  assert.equal(rewriteCatalogDecision(ctx, {}, alreadyFine), alreadyFine)
  const withoutClosingTag = 'call the `skill` tool'
  assert.equal(rewriteSkillCatalogText(withoutClosingTag), withoutClosingTag)
})
