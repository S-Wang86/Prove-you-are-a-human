export const endings = {
  machine: ['Perfect Machine', '完美机器'],
  human: ['Certified Human', '人类认证'],
  beyond: ['Beyond Human', '超越人类'],
  denied: ['Access Denied', '拒绝访问'],
  admin: ['Administrator', '管理员'],
}
export const maxLives = 3
export const serverChecks = 8
export const lastCheck = 14
export const newRun = () => ({
  step: 0,
  mistakes: 0,
  lives: maxLives,
  rejected: false,
  failed: false,
  appeals: 0,
  cleared: false,
  inspected: false,
})
export function judgment(run) {
  return run.mistakes || run.appeals ? 'human' : 'machine'
}
export function loseLife(state) {
  if (state.failed || !state.lives) return false
  state.mistakes++
  state.lives--
  state.failed = true
  state.rejected = false
  return true
}
export function challenge(state) {
  if (
    !state.failed ||
    state.rejected ||
    !state.cleared ||
    state.step <= serverChecks ||
    state.step > lastCheck
  )
    return false
  state.appeals++
  state.lives = Math.min(maxLives, state.lives + 1)
  state.failed = false
  state.step++
  return true
}
export function administrator(run, entry) {
  return (
    run.inspected && run.step >= 10 && run.cleared && entry.trim().toLowerCase() === 'human.txt'
  )
}
export function shuffle(values) {
  const out = values.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
export function downloadText(id) {
  const line = {
    human: 'I changed my mind. That was enough.',
    admin: 'The first rule was written by someone who forgot they were human.',
    beyond: 'No process is left to certify you. The file is yours.',
  }[id]
  if (!line) throw Error('No file for this ending')
  return ['HUMANITY OS / human.txt', endings[id][0], '', line, '', 'End of file.']
    .join('\n')
    .padEnd(1024, ' ')
}

export const arenaKeys = 'QWEASDZXC'
export function duelPattern(step, pick = (n) => Math.floor(Math.random() * n)) {
  let result = ''
  for (let i = 0; i < 9 + Math.floor((step - 1) / 3); i++) {
    const pool = arenaKeys.replace(result.slice(-1), '')
    result += pool[pick(pool.length)]
  }
  return result
}
