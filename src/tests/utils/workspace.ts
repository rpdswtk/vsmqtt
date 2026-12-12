import { randomBytes } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"
import { Key, ModalDialog, NotificationsCenter, VSBrowser, Workbench } from "vscode-extension-tester"
import { BROKER_PROFILE } from "./constants.js"
import { log } from "./logging.js"
import sleep from "./sleep.js"

const TEST_PROJECT_FOLDER_PREFIX = "testProject"

const waitForWorkbench = async (): Promise<void> => {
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
}

export const initWorkspace = async (dirname: string): Promise<string> => {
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
}

export const createSettingsWithProfile = async (
  projectPath: string,
  propertyOverrides = {},
  settingsOverrides = {}
): Promise<void> => {
  log("Creating settings.json")

  const settings = {
    "vsmqtt.brokerProfiles": [{ ...BROKER_PROFILE, ...propertyOverrides }],
    ...settingsOverrides,
  }

  const vscodeDirectory = path.join(projectPath, ".vscode")
  fs.mkdirSync(vscodeDirectory, { recursive: true })
  fs.writeFileSync(path.join(vscodeDirectory, "settings.json"), JSON.stringify(settings, null, 2))
  log("Settings file created")
}

export const getUserSettingsPath = (): string =>
  path.join(process.cwd(), "test-resources", "settings", "User", "settings.json")

export const createUserSettingsWithProfile = async (
  propertyOverrides = {},
  settingsOverrides = {}
): Promise<void> => {
  const settingsPath = getUserSettingsPath()
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true })

  let existing: Record<string, unknown> = {}
  if (fs.existsSync(settingsPath)) {
    existing = JSON.parse(fs.readFileSync(settingsPath, "utf8")) as Record<string, unknown>
  }

  fs.writeFileSync(
    settingsPath,
    JSON.stringify(
      {
        ...existing,
        "vsmqtt.brokerProfiles": [{ ...BROKER_PROFILE, ...propertyOverrides }],
        ...settingsOverrides,
      },
      null,
      2
    )
  )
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

export const closeWorkSpace = async (currentTest?: Mocha.Test): Promise<void> => {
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
      await sleep(300)
      return
    } catch (e) {
      // swallow all errors — closing editors is best-effort
      await sleep(500)
    }
  }
}
