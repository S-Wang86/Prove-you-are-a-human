export const endings = {
  machine: ['Perfect Machine', '完美机器'],
  human: ['Certified Human', '人类认证'],
  beyond: ['Beyond Human', '超越人类'],
  denied: ['Access Denied', '拒绝访问'],
  admin: ['Administrator', '管理员'],
}
export const newRun = () => ({ step: 0, mistakes: 0, appeals: 0, receipt: '', inspected: false })
export function judgment(run) {
  return run.mistakes || run.appeals ? 'human' : 'machine'
}
export function challenge(state) {
  if (state.appeals || !state.receipt || state.step < 3 || state.step > 12) return false
  state.appeals++
  state.step++
  return true
}
export function administrator(run, entry) {
  return (
    run.inspected && run.step >= 8 && !!run.receipt && entry.trim().toUpperCase() === run.receipt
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
export function downloadText(id, receipt) {
  const line = {
    human: 'I changed my mind. That was enough.',
    admin: 'The first rule was written by someone who forgot they were human.',
    beyond: 'No process is left to certify you. The file is yours.',
  }[id]
  if (!line) throw Error('No file for this ending')
  return ['HUMANITY OS / human.txt', receipt, endings[id][0], '', line, '', 'End of file.']
    .join('\n')
    .padEnd(1024, ' ')
}
