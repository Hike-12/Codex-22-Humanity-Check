import { stages } from './game.ts'

export type Certificate = { milliseconds: number; attempts: number[] }

const storageKey = 'humanity-check:certificate:v1'

export function readCertificate(): Certificate | null {
  try {
    const stored = localStorage.getItem(storageKey)
    if (!stored) return null
    const candidate: unknown = JSON.parse(stored)
    if (
      typeof candidate === 'object' && candidate !== null &&
      'milliseconds' in candidate && typeof candidate.milliseconds === 'number' &&
      Number.isFinite(candidate.milliseconds) && candidate.milliseconds >= 0 &&
      'attempts' in candidate && Array.isArray(candidate.attempts) && candidate.attempts.length === stages.length &&
      candidate.attempts.every((value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1)
    ) {
      return { milliseconds: candidate.milliseconds, attempts: candidate.attempts }
    }
  } catch {
    // The certificate remains available in the current tab if storage is unavailable.
  }
  return null
}

export function saveCertificate(certificate: Certificate) {
  try { localStorage.setItem(storageKey, JSON.stringify(certificate)) } catch {
    // Storage can be disabled.
  }
}

export const timeLabel = (certificate: Certificate) => (Math.round(certificate.milliseconds / 100) / 10).toFixed(1) + 's'
export const totalFails = (certificate: Certificate) => certificate.attempts.reduce((sum, count) => sum + count - 1, 0)
export const retryTier = (attempts: number) => attempts === 1 ? 'first' : attempts <= 3 ? 'retried' : 'repeated'

export function rank(certificate: Certificate) {
  const score = Math.max(0, 100 - totalFails(certificate) * 1.8 - Math.max(0, certificate.milliseconds / 1000 - 18) * .12)
  const designation = score >= 90 ? 'Certified Human' : score >= 70 ? 'Provisionally Human' : 'Suspiciously Robotic'
  return score.toFixed(1) + '% ' + designation
}

export const retrySymbols = { first: '●', retried: '◐', repeated: '○' }

export function shareResult(certificate: Certificate, url: string) {
  const retryGrid = certificate.attempts.map((count) => retrySymbols[retryTier(count)]).join('')
  const fails = totalFails(certificate)
  return ['Humanity Check · Verified Human', retryGrid, timeLabel(certificate) + ' · ' + fails + (fails === 1 ? ' fail' : ' fails'), url].join('\n')
}
