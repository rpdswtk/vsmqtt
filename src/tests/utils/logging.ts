import * as fs from "node:fs"
import * as path from "node:path"

export function log(message: string) {
  const timestamp = Date.now() / 1000
  console.log(`[${timestamp}][DEBUG]: ${message}`)
}

interface Timing {
  label: string
  milliseconds: number
}

const timings: Timing[] = []

export async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const started = performance.now()
  try {
    return await fn()
  } finally {
    const milliseconds = performance.now() - started
    timings.push({ label, milliseconds })

    const logDirectory = path.join(process.cwd(), "logs")
    fs.mkdirSync(logDirectory, { recursive: true })
    fs.appendFileSync(
      path.join(logDirectory, "test-output.log"),
      `[timing] ${label}: ${milliseconds.toFixed(1)}ms\n`
    )
  }
}

export function printTimingSummary(): void {
  const totals = new Map<string, number>()
  for (const timing of timings) {
    totals.set(timing.label, (totals.get(timing.label) || 0) + timing.milliseconds)
  }

  const summary = [
    "[timing summary]",
    ...Array.from(totals.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([label, milliseconds]) => `${label} total: ${milliseconds.toFixed(1)}ms`),
    "slowest 5:",
    ...timings
      .sort((left, right) => right.milliseconds - left.milliseconds)
      .slice(0, 5)
      .map((timing) => `  ${timing.label}: ${timing.milliseconds.toFixed(1)}ms`),
  ]

  log(summary.join("\n"))
  const logPath = path.join(process.cwd(), "logs", "test-output.log")
  fs.appendFileSync(logPath, summary.join("\n") + "\n")
}
