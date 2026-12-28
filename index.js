/**
 * dsh-ptc-skill-fix: make the built-in skill catalog PTC-aware.
 *
 * DSH's `dsh-tool-skill` catalog always says to call the `skill` tool directly.
 * In a PTC session only `run_code` is directly callable and `skill` is an SDK
 * binding, so following that text produces `UNKNOWN_TOOL` for "skill".
 * This bundle adds a system-prompt rule and rewrites fresh skill-catalog
 * guidance to `tools.skill({ name })` inside `run_code` for PTC agents.
 * Native (non-PTC) sessions are left untouched.
 */

export const name = 'ptc-skill-fix'
export const inject = ['systemPrompt', 'tools']

const SECTION_NAME = 'ptc:skill-fix'
const SECTION_ORDER = 9500

export const GUIDANCE = 'If `run_code` is the only tool you can call directly (PTC mode), load skills with `inspect(await tools.skill({ name }))` inside `run_code`. Ignore any catalog wording that tells you to call the `skill` tool directly; a direct `skill` call fails with `UNKNOWN_TOOL` and does not load the skill.'

const REPLACEMENTS = [
  ['call the `skill` tool with the exact skill name', 'call `inspect(await tools.skill({ name: "<exact skill name>" }))` inside `run_code`'],
  ['call the `skill` tool with the exact name', 'call `inspect(await tools.skill({ name: "<exact name>" }))` inside `run_code`'],
  ['do not call the `skill` tool again for that skill', 'do not call `tools.skill` again for that skill'],
  ['do not call the `skill` tool for it', 'do not call `tools.skill` for it'],
  ['calling the `skill` tool', 'calling `inspect(await tools.skill({ name }))` inside `run_code`'],
  ['call the `skill` tool', 'call `inspect(await tools.skill({ name }))` inside `run_code`'],
  ['through the `skill` tool', 'through `inspect(await tools.skill({ name }))` inside `run_code`'],
  ['the `skill` tool', '`inspect(await tools.skill({ name }))` inside `run_code`'],
]

const CATALOG_END = '</available_skills>'

/**
 * Rewrite only the guidance footer after </available_skills>; skill entries
 * and descriptions before that marker are copied verbatim.
 * PTC discards a program's return value, so the loader result must be
 * passed to inspect(await tools.skill(...)) to become model-visible.
 */
export function rewriteSkillCatalogText(text) {
  const end = text.lastIndexOf(CATALOG_END)
  if (end === -1) return text
  const splitAt = end + CATALOG_END.length
  let footer = text.slice(splitAt)
  for (const [from, to] of REPLACEMENTS) footer = footer.split(from).join(to)
  return text.slice(0, splitAt) + footer
}

/** True when this agent's direct tool set is the single PTC `run_code` entry. */
export function isPtcAgent(ctx, agent) {
  if (!agent) return false
  try {
    const names = ctx.tools.getAll(agent).map(entry => entry.name)
    return names.includes('run_code') && !names.includes('skill')
  } catch {
    return false
  }
}

function rewriteMessage(message) {
  if (!message || message.source?.kind !== 'skill-catalog' || !Array.isArray(message.content)) return message
  let changed = false
  const content = message.content.map((part) => {
    if (part?.type !== 'text' || typeof part.text !== 'string') return part
    const text = rewriteSkillCatalogText(part.text)
    if (text === part.text) return part
    changed = true
    return { ...part, text }
  })
  return changed ? { ...message, content } : message
}

/** Rewrite skill-catalog messages in one pre-step decision for a PTC agent. */
export function rewriteCatalogDecision(ctx, agent, decision) {
  if (!decision || decision.kind === 'reject' || !Array.isArray(decision.messages)) return decision
  if (!isPtcAgent(ctx, agent)) return decision
  let changed = false
  const messages = decision.messages.map((message) => {
    const next = rewriteMessage(message)
    if (next !== message) changed = true
    return next
  })
  return changed ? { ...decision, messages } : decision
}

export function apply(ctx) {
  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    interpolate: false,
    text: GUIDANCE,
  })

  // Prepend so this wrapper runs around the built-in catalog listener and sees
  // the catalog message it adds in the same pre-step.
  ctx.on('agent/pre-step', async ({ agent }, next) => {
    const decision = await next()
    return rewriteCatalogDecision(ctx, agent, decision)
  }, { prepend: true })
}
