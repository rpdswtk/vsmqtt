import * as path from "path"
import { rimraf } from "rimraf"
import { TEST_PROJECT_FOLDER } from "./utils/constants.js"
import { log, printTimingSummary } from "./utils/logging.js"
import {
  cleanupAfterTest,
  closeWorkSpace,
  initWorkspace,
  resetUserSettings,
  resetWorkspaceState,
  useFreshWorkspace,
} from "./utils/workspace.js"

let sharedWorkspaceReady = false

const removeTestFolders = async () => {
  console.log("Removing project folders")
  await rimraf(path.join(__dirname, TEST_PROJECT_FOLDER + "*"), {
    glob: true,
  })
}

before(async function () {
  if (useFreshWorkspace()) {
    log("Using a fresh workspace per test (E2E_FRESH_WORKSPACE=1)")
    return
  }

  log("Opening shared test workspace")
  await initWorkspace(__dirname)
  sharedWorkspaceReady = true
})

beforeEach(async function () {
  log(`Starting test setup for: ${this.currentTest?.title || "unknown"}`)
  if (useFreshWorkspace()) {
    await initWorkspace(__dirname)
  } else {
    await resetWorkspaceState()
  }
})

afterEach(async function () {
  const retryInfo = this.currentTest as (Mocha.Test & { currentRetry(): number }) | undefined
  if (retryInfo && retryInfo.currentRetry() > 0) {
    log(`Passed on retry ${retryInfo.currentRetry()}: ${retryInfo.title}`)
  }

  if (useFreshWorkspace()) {
    await resetUserSettings()
    await closeWorkSpace(this.currentTest)
  } else {
    await cleanupAfterTest()
  }
  log(`Finished test cleanup for: ${this.currentTest?.title || "unknown"}`)
})

after(async function () {
  if (sharedWorkspaceReady) {
    try {
      await closeWorkSpace()
    } catch (error) {
      log(`Could not close shared workspace: ${String(error)}`)
    }
  }
  await resetUserSettings()
  await removeTestFolders()
  printTimingSummary()
})
