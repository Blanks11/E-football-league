export function fetchWithTimeout(input, init = {}, timeoutMs = 8000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const externalSignal = init.signal
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer)
      controller.abort()
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true })
    }
  }

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer)
  })
}

export async function retryAsync(fn, { retries = 2, baseDelayMs = 900 } = {}) {
  let lastErr
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn(attempt)
    } catch (err) {
      lastErr = err
      if (attempt < retries) {
        const waitMs = baseDelayMs * (attempt + 1)
        await new Promise((r) => setTimeout(r, waitMs))
      }
    }
  }
  throw lastErr
}

export function subscribeConnection(onChange) {
  const notify = () => {
    onChange({
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    })
  }
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}
