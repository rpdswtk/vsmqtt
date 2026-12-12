import sleep from "./sleep.js"

export async function waitFor<T>(
  condition: () => Promise<T | undefined | false | null>,
  timeoutMs = 10000,
  intervalMs = 100
): Promise<T> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const result = await condition()
    if (result) {
      return result
    }
    await sleep(intervalMs)
  }

  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`)
}
