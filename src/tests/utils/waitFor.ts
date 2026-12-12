import sleep from "./sleep.js"

export async function waitFor<T>(
  condition: () => Promise<T | undefined | false | null>,
  timeoutMs = 10000,
  intervalMs = 100
): Promise<T> {
  const deadline = Date.now() + timeoutMs
  let lastError: unknown

  while (Date.now() < deadline) {
    try {
      const result = await condition()
      if (result) {
        return result
      }
    } catch (error) {
      lastError = error
    }
    await sleep(intervalMs)
  }

  const errorSuffix =
    lastError === undefined
      ? ""
      : `; last error: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition${errorSuffix}`)
}
