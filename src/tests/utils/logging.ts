export function log(message: string) {
  const timestamp = Date.now() / 1000
  console.log(`[${timestamp}][DEBUG]: ${message}`)
}

export function logRetryPass(test: Mocha.Test | undefined): void {
  const retryCount = (test as (Mocha.Test & { currentRetry(): number }) | undefined)?.currentRetry() ?? 0

  if (test?.state === "passed" && retryCount > 0) {
    log(`Test passed only after retry: ${test.title}`)
  }
}
