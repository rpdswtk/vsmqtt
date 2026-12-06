export interface WaitForOptions {
  timeoutMs?: number
  intervalMs?: number
  message?: string
}

export const waitFor = async <T>(
  condition: () => Promise<T>,
  options: WaitForOptions = {}
): Promise<NonNullable<T>> => {
  const timeoutMs = options.timeoutMs ?? 10000
  const intervalMs = options.intervalMs ?? 100
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    const result = await condition()
    if (result) {
      return result as NonNullable<T>
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }

  throw new Error(options.message ?? `Timed out after ${timeoutMs}ms`)
}
