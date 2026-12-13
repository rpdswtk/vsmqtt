import { randomBytes } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"
import {
  EditorView,
  Key,
  ModalDialog,
  NotificationsCenter,
  VSBrowser,
  Workbench,
} from "vscode-extension-tester"
import { BROKER_PROFILE } from "./constants.js"
import { log, timed } from "./logging.js"
import sleep from "./sleep.js"
import { waitFor } from "./waitFor.js"

const TEST_PROJECT_FOLDER_PREFIX = "testProject"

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

export const initWorkspace = async (dirname: string): Promise<string> => {
  return timed("initWorkspace", async () => {
    await waitForWorkbench()
    log("Initializing workspace")
    const folder = TEST_PROJECT_FOLDER_PREFIX + randomBytes(4).toString("hex")
    const projectPath = path.join(dirname, folder)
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

interface BrokerProfile {
  name: string
  host: string
  port: number
  clientId: string
  [key: string]: unknown
}

export const createSettingsWithProfile = async (
  projectPath: string,
  propertyOverrides = {},
  settingsOverrides = {}
): Promise<BrokerProfile> => {
  log("Creating settings.json")

  const profile = {
    ...BROKER_PROFILE,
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

export const applyRetries = (ctx: { retries(retries: number): unknown }, fallback: number): void => {
  const override = process.env.E2E_RETRIES
  const retries = override === undefined ? fallback : Math.max(0, Number.parseInt(override, 10))
  ctx.retries(Number.isNaN(retries) ? fallback : retries)
}

export const closeWorkSpace = async (currentTest?: Mocha.Test): Promise<void> => {
  await timed("closeWorkSpace", async () => {
    if (currentTest?.state === "passed" || currentTest?.state === "failed") {
      try {
        const dialog = new ModalDialog()
        await dialog.wait(100)
        await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform()
      } catch (e) {
        // No modal, continue normally
      }
      await waitForWorkbench()
      await new Workbench().executeCommand("close workspace")
      log("Workspace closed")
    }
  })
}

export const openWorkSpace = async (projectPath: string): Promise<void> => {
  await waitForWorkbench()

  // Dismiss any lingering quickinput overlay from the previous test
  try {
    await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform()
  } catch (e) {
    // ignore
  }

  try {
    const center = new NotificationsCenter()
    await center.clearAllNotifications()
    await center.close()
  } catch (e) {
    // No notifications, continue
  }

  await safeCloseAllEditors()

  log("Opening project folder: " + projectPath)
  await VSBrowser.instance.openResources(projectPath)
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
    } catch (e) {
      // swallow all errors — closing editors is best-effort
      await sleep(500)
    }
  }
}
