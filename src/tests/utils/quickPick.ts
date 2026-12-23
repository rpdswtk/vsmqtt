import { InputBox, Key, VSBrowser, Workbench } from "vscode-extension-tester"
import { log } from "./logging.js"
import sleep from "./sleep.js"

export const DEFAULT_COMMAND_TIMEOUT = 10000
export const COMMAND_PALETTE_LOOKUP_TIMEOUT = 4000

const QUICK_PICK_POLL_INTERVAL = 100

const TRANSIENT_QUICK_PICK_ERRORS = new Set([
  "NoSuchElementError",
  "NoSuchWindowError",
  "StaleElementReferenceError",
])

const IGNORED_CANCEL_ERRORS = new Set([
  "ElementNotInteractableError",
  "NoSuchElementError",
  "NoSuchWindowError",
  "StaleElementReferenceError",
])

export interface QuickPickCandidate {
  getLabel(): Promise<string>
}

export interface QuickPickSource<T extends QuickPickCandidate = QuickPickCandidate> {
  getQuickPicks(): Promise<T[]>
}

export interface CancellableQuickInput {
  cancel(): Promise<void>
}

const getErrorName = (error: unknown): string | undefined => {
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = (error as { name?: unknown }).name
    return typeof name === "string" ? name : undefined
  }
  return undefined
}

export const isTransientQuickPickError = (error: unknown): boolean => {
  const name = getErrorName(error)
  return name !== undefined && TRANSIENT_QUICK_PICK_ERRORS.has(name)
}

export const findQuickPickBounded = async <T extends QuickPickCandidate>(
  input: QuickPickSource<T>,
  label: string,
  timeoutMs: number,
  intervalMs = QUICK_PICK_POLL_INTERVAL
): Promise<T | undefined> => {
  const targetLabel = label.trim()
  const deadline = Date.now() + Math.max(0, timeoutMs)
  const pollInterval = Math.max(1, intervalMs)

  while (Date.now() < deadline) {
    try {
      const picks = await input.getQuickPicks()
      for (const pick of picks) {
        try {
          const pickLabel = (await pick.getLabel()).trim()
          if (pickLabel === targetLabel) {
            return pick
          }
        } catch (error) {
          if (!isTransientQuickPickError(error)) {
            throw error
          }
        }
      }
    } catch (error) {
      if (!isTransientQuickPickError(error)) {
        throw error
      }
    }

    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      break
    }
    await sleep(Math.min(pollInterval, remaining))
  }

  return undefined
}

export const getQuickPickLabels = async (input: QuickPickSource<QuickPickCandidate>): Promise<string[]> => {
  try {
    const picks = await input.getQuickPicks()
    const labels: string[] = []
    for (const pick of picks) {
      try {
        const label = (await pick.getLabel()).trim()
        if (label.length > 0) {
          labels.push(label)
        }
      } catch (error) {
        if (!isTransientQuickPickError(error)) {
          throw error
        }
      }
    }
    return labels
  } catch (error) {
    if (isTransientQuickPickError(error)) {
      return []
    }
    throw error
  }
}

export const formatQuickPickLabels = (labels: string[], maxItems = 5): string => {
  if (labels.length === 0) {
    return "none"
  }
  const compact = labels
    .slice(0, maxItems)
    .map((label) => (label.length > 80 ? `${label.slice(0, 77)}...` : label))
  const suffix = labels.length > maxItems ? `, +${labels.length - maxItems} more` : ""
  return `${compact.join(", ")}${suffix}`
}

export const cancelQuickInputBounded = async (input: CancellableQuickInput | undefined): Promise<void> => {
  if (input) {
    try {
      await input.cancel()
    } catch (error) {
      const name = getErrorName(error)
      if (name === undefined || !IGNORED_CANCEL_ERRORS.has(name)) {
        log(`Could not cancel quick input: ${String(error)}`)
      }
    }
  }

  try {
    await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform()
  } catch (_error) {
    // The quick input may already be closed or the driver may be unavailable.
  }
}

export const executeCommandBounded = async (
  fullLabel: string,
  timeoutMs = DEFAULT_COMMAND_TIMEOUT
): Promise<void> => {
  const commandLabel = fullLabel.trim()
  const deadline = Date.now() + Math.max(0, timeoutMs)
  let prompt: InputBox | undefined

  try {
    const openedPrompt = await new Workbench().openCommandPrompt()
    if (!(openedPrompt instanceof InputBox)) {
      await cancelQuickInputBounded(openedPrompt)
      throw new Error(`Unsupported command prompt type for "${commandLabel}"`)
    }
    prompt = openedPrompt

    if (Date.now() >= deadline) {
      throw new Error(`Timed out after ${timeoutMs}ms opening command prompt for "${commandLabel}"`)
    }

    await prompt.setText(`>${commandLabel}`)

    const lookupTimeout = Math.min(COMMAND_PALETTE_LOOKUP_TIMEOUT, deadline - Date.now())
    if (lookupTimeout <= 0) {
      throw new Error(`Timed out after ${timeoutMs}ms typing command "${commandLabel}"`)
    }

    const pick = await findQuickPickBounded(prompt, commandLabel, lookupTimeout)
    if (!pick) {
      const visibleLabels = await getQuickPickLabels(prompt)
      throw new Error(
        `Command palette entry "${commandLabel}" not found within ${lookupTimeout}ms ` +
          `(visible: ${formatQuickPickLabels(visibleLabels)})`
      )
    }

    await pick.select()
  } catch (error) {
    await cancelQuickInputBounded(prompt)
    throw error
  }
}
