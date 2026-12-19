/**
 * Optional User-Entered BYO OpenAI-Compatible API Configuration.
 * Strictly NEVER hardcodes any secret API key, token, or private server IP.
 * All credentials stay exclusively inside the user's own browser storage.
 */

const BYO_CONFIG_KEY = 'axiom_v6_byo_ai_config'

export interface ByoAiConfig {
  enabled: boolean
  baseUrl: string
  apiKey: string
  model: string
}

const DEFAULT_CONFIG: ByoAiConfig = {
  enabled: false,
  baseUrl: '',
  apiKey: '',
  model: 'gpt-4o-mini',
}

export function loadByoAiConfig(): ByoAiConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_CONFIG }
  try {
    const raw = window.localStorage.getItem(BYO_CONFIG_KEY)
    if (!raw) return { ...DEFAULT_CONFIG }
    const parsed = JSON.parse(raw) as Partial<ByoAiConfig>
    return {
      enabled: Boolean(parsed.enabled),
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl.trim() : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : DEFAULT_CONFIG.model,
    }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

export function saveByoAiConfig(cfg: ByoAiConfig): ByoAiConfig {
  const clean: ByoAiConfig = {
    enabled: Boolean(cfg.enabled && cfg.baseUrl.trim() && cfg.apiKey.trim()),
    baseUrl: cfg.baseUrl.trim().replace(/\/+$/, ''),
    apiKey: cfg.apiKey.trim(),
    model: cfg.model.trim() || DEFAULT_CONFIG.model,
  }
  try {
    window.localStorage.setItem(BYO_CONFIG_KEY, JSON.stringify(clean))
  } catch {
    // ignore quota errors
  }
  return clean
}

export function clearByoAiConfig(): void {
  try {
    window.localStorage.removeItem(BYO_CONFIG_KEY)
  } catch {
    // ignore
  }
}

export function isByoAiReady(): boolean {
  const cfg = loadByoAiConfig()
  return Boolean(cfg.enabled && /^https?:\/\//i.test(cfg.baseUrl) && cfg.apiKey.length >= 6)
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/**
 * Invokes the user's own OpenAI-compatible `/chat/completions` endpoint directly from the browser.
 * Returns null if BYO config is not enabled or fails.
 */
export async function callByoChatCompletion(
  messages: ChatMessage[],
  opts?: { temperature?: number; maxTokens?: number; timeoutMs?: number },
): Promise<string | null> {
  const cfg = loadByoAiConfig()
  if (!cfg.enabled || !/^https?:\/\//i.test(cfg.baseUrl) || !cfg.apiKey) {
    return null
  }
  const endpoint = cfg.baseUrl.endsWith('/chat/completions')
    ? cfg.baseUrl
    : `${cfg.baseUrl}/chat/completions`

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), opts?.timeoutMs ?? 28000)

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: opts?.temperature ?? 0.55,
        max_tokens: opts?.maxTokens ?? 2400,
      }),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    return text || null
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}
