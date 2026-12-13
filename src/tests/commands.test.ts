import { expect } from "chai"
import * as fs from "node:fs"
import * as path from "path"
import { By, EditorView, InputBox, ModalDialog, VSBrowser, WebView, Workbench } from "vscode-extension-tester"
import { BROKER_PROFILE, WEBSOCKET_PORT } from "./utils/constants.js"
import { log } from "./utils/logging.js"
import { waitFor } from "./utils/waitFor.js"
import {
  closeWorkSpace,
  createSettingsWithProfile,
  createUserSettingsWithProfile,
  initWorkspace,
  resetUserSettings,
  applyRetries,
} from "./utils/workspace.js"

describe("Commands", function () {
  let projectPath: string

  this.beforeEach(async function () {
    log(`Starting test setup for: ${this.currentTest?.title || "unknown"}`)
    projectPath = await initWorkspace(__dirname)
  })

  this.afterEach(async function () {
    const retryInfo = this.currentTest as (Mocha.Test & { currentRetry(): number }) | undefined
    if (retryInfo && retryInfo.currentRetry() > 0) {
      log(`Passed on retry ${retryInfo.currentRetry()}: ${retryInfo.title}`)
    }
    await resetUserSettings()
    await closeWorkSpace(this.currentTest)
    log(`Finished test cleanup for: ${this.currentTest?.title || "unknown"}`)
  })

  describe("Add broker profile", function () {
    applyRetries(this, 2)

    it("saves profile to settings.json", async function () {
      await new Workbench().executeCommand("add broker profile")

      let input = await waitFor(async () => {
        try {
          const prompt = await InputBox.create(3000)
          await prompt.wait()
          return prompt
        } catch {
          return undefined
        }
      }, 10000)
      await input.setText(BROKER_PROFILE.name)
      await input.confirm()
      input = await waitFor(async () => {
        try {
          const prompt = await InputBox.create(3000)
          await prompt.wait()
          return prompt
        } catch {
          return undefined
        }
      }, 10000)
      await input.setText(BROKER_PROFILE.host)
      await input.confirm()
      input = await waitFor(async () => {
        try {
          const prompt = await InputBox.create(3000)
          await prompt.wait()
          return prompt
        } catch {
          return undefined
        }
      }, 10000)
      await input.setText(BROKER_PROFILE.port.toString())
      await input.confirm()

      const savedProfile = await waitFor(async () => {
        const settingsPath = path.join(projectPath, ".vscode/settings.json")
        if (!fs.existsSync(settingsPath)) {
          return undefined
        }
        const settings = JSON.parse(fs.readFileSync(settingsPath).toString())
        return settings["vsmqtt.brokerProfiles"]?.find(
          (profile: { name: string }) => profile.name === BROKER_PROFILE.name
        )
      }, 10000)

      expect(savedProfile.name).to.equal(BROKER_PROFILE.name)
      expect(savedProfile.host).to.equal(BROKER_PROFILE.host)
      expect(savedProfile.port).to.equal(BROKER_PROFILE.port)
      log(`Finished test: ${this.test?.title || "unknown"}`)
    })
  })

  describe("Remove broker profile", function () {
    applyRetries(this, 3)

    it("removes profile from settings.json", async function () {
      await createSettingsWithProfile(projectPath)

      log("Removing broker profile")
      await new Workbench().executeCommand("remove broker profile")
      const input = await InputBox.create()
      await input.wait()

      log("Selecting broker profile to remove")
      await input.selectQuickPick(0)

      log("Confirming removal")
      const dialog = new ModalDialog()
      await dialog.wait(5000)
      await VSBrowser.instance.waitForWorkbench(60_000)
      await dialog.pushButton("Yes")

      log("Verifying settings file")
      const settings = await waitFor(async () => {
        const settingsPath = path.join(projectPath, ".vscode/settings.json")
        if (!fs.existsSync(settingsPath)) {
          return undefined
        }
        const parsed = JSON.parse(fs.readFileSync(settingsPath, "utf8")) as {
          "vsmqtt.brokerProfiles": Array<{ name: string }>
        }
        const stillPresent = parsed["vsmqtt.brokerProfiles"].some(
          (profile) => profile.name === BROKER_PROFILE.name
        )
        return stillPresent ? undefined : parsed
      }, 10000)

      expect(
        settings["vsmqtt.brokerProfiles"].some(
          (profile: { name: string }) => profile.name === BROKER_PROFILE.name
        )
      ).to.equal(false)
    })
  })

  describe("Edit broker profile", function () {
    applyRetries(this, 3)

    it("opens workspace settings.json", async function () {
      log("Editing broker profile")
      await createSettingsWithProfile(projectPath, { name: "workspace_profile" })

      await new Workbench().executeCommand("Edit broker profile")

      try {
        const input = await InputBox.create(1000)
        const message = await input.getMessage()
        if (/open settings \(json\)/i.test(message)) {
          await input.confirm()
        } else {
          await input.cancel()
        }
      } catch {
        log("No quick input detected")
      }

      const settingsFile = await new EditorView().openEditor("settings.json")
      expect(await settingsFile.getTitle()).to.equal("settings.json")
      const settingsText = await settingsFile.getText()
      const settings = JSON.parse(settingsText)
      expect(settings["vsmqtt.brokerProfiles"][0].name).to.equal("workspace_profile")
    })

    it("opens user settings.json", async function () {
      await createSettingsWithProfile(projectPath, { name: "workspace_profile" })
      await createUserSettingsWithProfile({ name: "user_profile" }, { "vsmqtt.profileStorageTarget": "user" })

      await new Workbench().executeCommand("Edit broker profile")

      try {
        const input = await InputBox.create(1000)
        const message = await input.getMessage()
        if (/open settings \(json\)/i.test(message)) {
          await input.confirm()
        } else {
          await input.cancel()
        }
      } catch {
        log("No quick input detected")
      }

      const settingsFile = await new EditorView().openEditor("settings.json")
      expect(await settingsFile.getTitle()).to.equal("settings.json")
      const settingsText = await settingsFile.getText()
      const settings = JSON.parse(settingsText)
      expect(settings["vsmqtt.brokerProfiles"][0].name).to.equal("user_profile")
      expect(settings["vsmqtt.profileStorageTarget"]).to.equal("user")
    })
  })

  describe("Connect to mqtt broker", function () {
    applyRetries(this, 2)

    it("connects to broker", async function () {
      log("Refreshing broker profile list")
      await new Workbench().executeCommand("VSMQTT: Refresh broker profile list")

      await createSettingsWithProfile(projectPath)

      log("Connecting to mqtt broker")
      await new Workbench().executeCommand("Connect to mqtt broker")
      const input = await InputBox.create()
      await input.selectQuickPick(0)

      log("Opening mqtt webview")
      const webview = await new EditorView().openEditor("VSMQTT")
      await webview.wait(10000)
      const mqttView = new WebView()
      await mqttView.switchToFrame()

      log("Checking connection state")
      const connectionState = await mqttView.findWebElement(By.className("status"))
      await waitFor(async () => ((await connectionState.getText()) === "ONLINE" ? true : undefined))
      expect(await connectionState.getText()).to.equal("ONLINE")
      await mqttView.switchBack()
    })

    it("prompts for password", async function () {
      await createSettingsWithProfile(projectPath, { promptCredentials: true })

      log("Connecting to mqtt broker with prompted credentials")
      await new Workbench().executeCommand("Connect to mqtt broker")
      const input = await InputBox.create()
      await input.selectQuickPick(0)

      log("Waiting for username prompt")
      await waitFor(async () => {
        const message = await input.getMessage()
        return message.startsWith("Username") ? message : undefined
      })
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      expect(await (await input.getMessage()).startsWith("Username"), "Should be username").to.be.true
      await input.setText("user")
      await input.confirm()

      log("Waiting for password prompt")
      await input.wait()
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      expect(await (await input.getMessage()).startsWith("Password"), "Should be password").to.be.true
      await input.cancel()
    })

    it("connects to broker using websocket", async function () {
      await createSettingsWithProfile(projectPath, {
        host: "ws://localhost",
        port: WEBSOCKET_PORT,
        protocol: "ws",
        path: "/mqtt",
      })

      log("Connecting to mqtt broker over websocket")
      await new Workbench().executeCommand("Connect to mqtt broker")
      const input = await InputBox.create()
      await input.selectQuickPick(0)

      log("Opening mqtt webview")
      const webview = await new EditorView().openEditor("VSMQTT")
      await webview.wait(10000)
      const mqttView = new WebView()
      await mqttView.switchToFrame()

      log("Checking connection state")
      const connectionState = await mqttView.findWebElement(By.className("status"))
      await waitFor(async () => ((await connectionState.getText()) === "ONLINE" ? true : undefined))
      expect(await connectionState.getText()).to.equal("ONLINE")
      await mqttView.switchBack()
    })
  })
})
