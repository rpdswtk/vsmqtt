import { randomBytes } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"
import {
  EditorView,
  InputBox,
  Key,
  ModalDialog,
  NotificationsCenter,
  VSBrowser,
  Workbench,
} from "vscode-extension-tester"
import { BROKER_PROFILE } from "./constants.js"
import {
  resolveVsmqttCommandLabel,
  VSMQTT_COMMANDS,
  type VsmqttCommandKey,
  type VsmqttCommandLabel,
} from "./commands.js"
import { log, timed } from "./logging.js"
import {
  cancelQuickInputBounded,
  executeCommandBounded,
  findQuickPickBounded,
  formatQuickPickLabels,
  getQuickPickLabels,
} from "./quickPick.js"
import sleep from "./sleep.js"
import { waitFor } from "./waitFor.js"

const TEST_PROJECT_FOLDER_PREFIX = "testProject"
const QUICK_PICK_PROFILE_TIMEOUT = 15000
const QUICK_PICK_PROFILE_CREATE_TIMEOUT = 5000
const QUICK_PICK_PROFILE_LOOKUP_TIMEOUT = 4000
const QUICK_PICK_PROFILE_RETRY_DELAY = 250
const SETTINGS_PROPAGATION_TIMEOUT = 15000

let projectPath: string | undefined

export interface BrokerProfile {
  name: string
  host: string
  port: number
  clientId: string
  [key: string]: unknown
}

export interface BrokerSettings {
  "vsmqtt.brokerProfiles"?: BrokerProfile[]
  "vsmqtt.profileStorageTarget"?: string
  [key: string]: unknown
}

export interface OpenBrokerSettingsResult {
  title: string
  settings: BrokerSettings
}

// Opt back into the old behaviour of opening and closing a fresh workspace for every test.
// By default all tests share the workspace opened once in the root `before` hook.
export const useFreshWorkspace = (): boolean => process.env.E2E_FRESH_WORKSPACE === "1"

export const getProjectPath = (): string => {
  if (!projectPath) {
    throw new Error("Test workspace has not been initialized")
  }
  return projectPath
}

export const createTestProfileName = (prefix = "test_broker"): string =>
  `${prefix}_${randomBytes(4).toString("hex")}`

const waitForWorkbench = async (): Promise<void> => {
  await timed("waitForWorkbench", async () => {
    let lastError: unknown
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await VSBrowser.instance.waitForWorkbench(30_000)
        return
      } catch (error) {
        lastError = error
        await sleep(1000)
      }
    }
    throw lastError
  })
}

const switchToDefaultContent = async (): Promise<void> => {
  try {
    await VSBrowser.instance.driver.switchTo().defaultContent()
  } catch (error) {
    log(`Could not switch to the default frame: ${String(error)}`)
  }
}

const dismissModal = async (): Promise<void> => {
  try {
    const dialog = new ModalDialog()
    await dialog.wait(100)
    await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform()
  } catch (_error) {
    // No modal, continue normally
  }
}

const clearNotifications = async (): Promise<void> => {
  try {
    const center = new NotificationsCenter()
    await center.clearAllNotifications()
    await center.close()
  } catch (_error) {
    // No notifications, continue
  }
}

export const initWorkspace = async (dirname: string): Promise<string> => {
  return timed("initWorkspace", async () => {
    await waitForWorkbench()
    log("Initializing workspace")
    const folder = TEST_PROJECT_FOLDER_PREFIX + randomBytes(4).toString("hex")
    projectPath = path.join(dirname, folder)
    log("Project path: " + projectPath)

    if (!fs.existsSync(projectPath)) {
      log("Creating folder...")
      fs.mkdirSync(projectPath)
    }

    log("Folder created")
    await createSettingsWithProfile(projectPath)
    await openWorkSpace(projectPath)
    return projectPath
  })
}

export const createSettingsWithProfile = async (
  projectPath: string,
  propertyOverrides = {},
  settingsOverrides = {}
): Promise<BrokerProfile> => {
  log("Creating settings.json")

  const profile = {
    ...BROKER_PROFILE,
    name: createTestProfileName(),
    clientId: `vsmqtt_e2e_${randomBytes(6).toString("hex")}`,
    ...propertyOverrides,
  } as BrokerProfile
  const settings = {
    "vsmqtt.brokerProfiles": [profile],
    ...settingsOverrides,
  }

  const vscodeDirectory = path.join(projectPath, ".vscode")
  fs.mkdirSync(vscodeDirectory, { recursive: true })
  fs.writeFileSync(path.join(vscodeDirectory, "settings.json"), JSON.stringify(settings, null, 2))
  log("Settings file created")
  return profile
}

export const getUserSettingsPath = (): string =>
  path.join(process.cwd(), "test-resources", "settings", "User", "settings.json")

export const createUserSettingsWithProfile = async (
  propertyOverrides = {},
  settingsOverrides = {}
): Promise<BrokerProfile> => {
  const settingsPath = getUserSettingsPath()
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true })

  let existing: Record<string, unknown> = {}
  if (fs.existsSync(settingsPath)) {
    existing = JSON.parse(fs.readFileSync(settingsPath, "utf8")) as Record<string, unknown>
  }

  const profile = {
    ...BROKER_PROFILE,
    name: createTestProfileName(),
    clientId: `vsmqtt_e2e_${randomBytes(6).toString("hex")}`,
    ...propertyOverrides,
  } as BrokerProfile
  fs.writeFileSync(
    settingsPath,
    JSON.stringify(
      {
        ...existing,
        "vsmqtt.brokerProfiles": [profile],
        ...settingsOverrides,
      },
      null,
      2
    )
  )
  return profile
}

export const resetUserSettings = async (): Promise<void> => {
  const settingsPath = getUserSettingsPath()
  if (!fs.existsSync(settingsPath)) {
    return
  }

  const existing = JSON.parse(fs.readFileSync(settingsPath, "utf8")) as Record<string, unknown>
  delete existing["vsmqtt.brokerProfiles"]
  existing["vsmqtt.profileStorageTarget"] = "workspace"
  fs.writeFileSync(settingsPath, JSON.stringify(existing, null, 2))
}

const resetWorkspaceSettings = (): void => {
  const vscodeDirectory = path.join(getProjectPath(), ".vscode")
  fs.mkdirSync(vscodeDirectory, { recursive: true })
  fs.writeFileSync(
    path.join(vscodeDirectory, "settings.json"),
    JSON.stringify({ "vsmqtt.brokerProfiles": [] }, null, 2)
  )
}

export const applyRetries = (ctx: { retries(retries: number): unknown }, fallback: number): void => {
  const override = process.env.E2E_RETRIES
  const retries = override === undefined ? fallback : Math.max(0, Number.parseInt(override, 10))
  ctx.retries(Number.isNaN(retries) ? fallback : retries)
}

export const resetWorkspaceState = async (): Promise<void> => {
  await timed("resetWorkspaceState", async () => {
    // A failed test can leave the driver inside the webview frame.
    await switchToDefaultContent()

    try {
      await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform()
    } catch (_error) {
      // No quick input or modal, continue
    }

    await clearNotifications()
    await safeCloseAllEditors()
    resetWorkspaceSettings()
    await resetUserSettings()

    const openEditorTitles = await new EditorView().getOpenEditorTitles()
    if (openEditorTitles.length > 0) {
      log(`WARNING: editors still open after workspace reset: ${openEditorTitles.join(", ")}`)
    }
  })
}

export const cleanupAfterTest = async (): Promise<void> => {
  await timed("cleanupAfterTest", async () => {
    await switchToDefaultContent()
    await dismissModal()
    await safeCloseAllEditors()
  })
}

export const closeWorkSpace = async (currentTest?: Mocha.Test): Promise<void> => {
  await timed("closeWorkSpace", async () => {
    if (currentTest && currentTest.state !== "passed" && currentTest.state !== "failed") {
      return
    }
    await switchToDefaultContent()
    await dismissModal()
    await waitForWorkbench()
    await new Workbench().executeCommand("close workspace")
    log("Workspace closed")
  })
}

export const openWorkSpace = async (folderPath: string): Promise<void> => {
  await waitForWorkbench()

  // Dismiss any lingering quickinput overlay from the previous test
  try {
    await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform()
  } catch (_error) {
    // ignore
  }

  await clearNotifications()
  await safeCloseAllEditors()

  log("Opening project folder: " + folderPath)
  await VSBrowser.instance.openResources(folderPath)
  await waitForWorkbench()
  log("Project folder opened")
}

const safeCloseAllEditors = async (): Promise<void> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await new Workbench().executeCommand("workbench.action.closeAllEditors")
      await waitFor(
        async () => ((await new EditorView().getOpenEditorTitles()).length === 0 ? true : undefined),
        3000
      )
      return
    } catch (_error) {
      // swallow all errors — closing editors is best-effort
      await sleep(500)
    }
  }
}

const dismissOptionalSettingsQuickInput = async (): Promise<void> => {
  try {
    const input = await InputBox.create(1000)
    const message = await input.getMessage()
    if (/open settings \(json\)/i.test(message)) {
      await input.confirm()
    } else {
      await input.cancel()
    }
  } catch (_error) {
    log("No quick input detected")
  }
}

const sleepUntilNextRetry = async (deadline: number): Promise<boolean> => {
  const remaining = deadline - Date.now()
  if (remaining <= 0) {
    return false
  }
  await sleep(Math.min(QUICK_PICK_PROFILE_RETRY_DELAY, remaining))
  return Date.now() < deadline
}

export const selectBrokerProfileFromQuickPick = async (
  command: VsmqttCommandKey | VsmqttCommandLabel,
  profileName: string,
  timeoutMs = QUICK_PICK_PROFILE_TIMEOUT
): Promise<void> => {
  const commandLabel = resolveVsmqttCommandLabel(command)
  const deadline = Date.now() + timeoutMs
  let lastError: unknown

  while (Date.now() < deadline) {
    try {
      await executeCommandBounded(commandLabel, deadline - Date.now())
    } catch (error) {
      lastError = error
      log(`Retrying "${commandLabel}" after command error: ${String(error)}`)
      await cancelQuickInputBounded(undefined)
      if (!(await sleepUntilNextRetry(deadline))) {
        break
      }
      continue
    }

    let input: InputBox | undefined
    try {
      const createTimeout = Math.min(QUICK_PICK_PROFILE_CREATE_TIMEOUT, deadline - Date.now())
      if (createTimeout <= 0) {
        break
      }
      input = await InputBox.create(createTimeout)

      const lookupTimeout = Math.max(0, Math.min(QUICK_PICK_PROFILE_LOOKUP_TIMEOUT, deadline - Date.now()))
      const item = await findQuickPickBounded(input, profileName, lookupTimeout)
      if (item) {
        log(`Selecting broker profile from quick pick: ${profileName}`)
        await item.select()
        return
      }

      const visibleLabels = await getQuickPickLabels(input)
      log(
        `Broker profile "${profileName}" not listed after "${commandLabel}" ` +
          `(visible: ${formatQuickPickLabels(visibleLabels)}), retrying`
      )
    } catch (error) {
      lastError = error
      log(`Retrying "${commandLabel}" after quick pick error: ${String(error)}`)
    }

    await cancelQuickInputBounded(input)

    if (!(await sleepUntilNextRetry(deadline))) {
      break
    }
  }

  const errorSuffix = lastError === undefined ? "" : `; last error: ${String(lastError)}`
  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for "${profileName}" in the "${commandLabel}" quick pick${errorSuffix}`
  )
}

export const openBrokerProfileSettings = async (
  expectedProfileName: string
): Promise<OpenBrokerSettingsResult> => {
  const deadline = Date.now() + SETTINGS_PROPAGATION_TIMEOUT
  let lastError: unknown

  while (Date.now() < deadline) {
    try {
      const remaining = deadline - Date.now()
      if (remaining <= 0) {
        break
      }
      await executeCommandBounded(VSMQTT_COMMANDS.editBrokerProfile, remaining)
      await dismissOptionalSettingsQuickInput()

      const settingsFile = await new EditorView().openEditor("settings.json")
      const title = await settingsFile.getTitle()
      const settings = JSON.parse(await settingsFile.getText()) as BrokerSettings
      const profiles = settings["vsmqtt.brokerProfiles"]

      if (profiles?.some((profile) => profile.name === expectedProfileName)) {
        return { title, settings }
      }
      log(`settings.json does not list profile "${expectedProfileName}" yet, retrying`)
    } catch (error) {
      lastError = error
      log(`Opening broker profile settings failed, retrying: ${String(error)}`)
    }

    await safeCloseAllEditors()
    await sleep(250)
  }

  const errorSuffix = lastError === undefined ? "" : `; last error: ${String(lastError)}`
  throw new Error(
    `Timed out after ${SETTINGS_PROPAGATION_TIMEOUT}ms waiting for profile "${expectedProfileName}" in settings.json${errorSuffix}`
  )
}
