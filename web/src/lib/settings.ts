import registry from './settings.json'
import { request } from './api'

export type Value = string | number | boolean
/** One entry of settings.json, which the server reads too. Adding a setting is adding an entry there. */
export type Setting = {
  id: string; group: string; name: string; description: string; type: 'toggle' | 'number' | 'choice'; default: Value
  options?: { value: Value; label: string }[]; min?: number; max?: number; step?: number; unit?: string
  /** Kept by the server rather than with the preferences. */
  store?: string
  /** Reaches VMs or the internet, so a person has to agree to the change. */
  confirm?: boolean
  keywords?: string; noAssistant?: boolean
}

export const settings = registry as Setting[]

export type Change = { id: string; name: string; from: Value; to: Value; fromText: string; toText: string; confirm: boolean }
export type Plan = { changes: Change[]; skipped: string[] }
/** Changes someone asked for, and how far each has got. */
export type Proposal = Plan & { state: Record<string, 'waiting' | 'done' | 'undone' | 'dismissed'> }

export const preview = (changes: Record<string, unknown>, lenient = false) =>
  request<Plan>('/api/settings/preview', 'POST', { changes, lenient })

export const askSettings = (text: string, signal?: AbortSignal) =>
  request<Plan>('/api/settings/ask', 'POST', { request: text }, signal)

// Words too common to say which setting is meant.
const common = new Set('that this with from when your the and for not are off how what show some make they them'.split(' '))
const words = new Set(settings.flatMap((s) => `${s.name} ${s.keywords ?? ''}`.toLowerCase().split(/[^a-z]+/))
  .filter((w) => w.length > 2 && !common.has(w)))
const asking = /^\s*(please\s+)?((can|could|would|will) you\s+(please\s+)?)?(make|turn|switch|set|change|stop|start|show|hide|use|enable|disable|increase|decrease|raise|lower|shut|open|keep|remove|allow|never|always|only|don'?t|do not|no more|i want|i'?d like|put|reset|give me|let)\b/i

/**
 * Whether one typed line reads like a request to change a setting, so the model is only asked about settings when it
 * may be one. Anything longer or on several lines, as pasted text is, never is.
 */
export const mayBeSetting = (text: string) => text.length <= 200 && !text.includes('\n') && asking.test(text)
  && text.toLowerCase().split(/[^a-z]+/).some((w) => words.has(w) || words.has(w.replace(/s$/, '')))
