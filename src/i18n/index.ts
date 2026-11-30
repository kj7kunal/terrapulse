import en from './en.json'

export type MessageKey = keyof typeof en
const messages: Record<MessageKey, string> = en

/** Look up a UI string and fill {placeholders}. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const s = messages[key] ?? key
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}
