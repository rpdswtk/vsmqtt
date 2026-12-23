import { expect } from "chai"
import * as fs from "node:fs"
import * as path from "path"
import { By, EditorView, InputBox, ModalDialog, VSBrowser, WebView } from "vscode-extension-tester"
import { BROKER_PROFILE, WEBSOCKET_PORT } from "./utils/constants.js"
import { VSMQTT_COMMANDS } from "./utils/commands.js"
import { log } from "./utils/logging.js"
import { executeCommandBounded } from "./utils/quickPick.js"
import { waitFor } from "./utils/waitFor.js"
import {
  applyRetries,
  createSettingsWithProfile,
  createTestProfileName,
  createUserSettingsWithProfile,
  getProjectPath,
  openBrokerProfileSettings,
  selectBrokerProfileFromQuickPick,
} from "./utils/workspace.js"

describe("Commands", function () {
  describe("Add broker profile", function () {
    applyRetries(this, 2)

    it("saves profile to settings.json", async function () {
      const profileName = createTestProfileName()
      await executeCommandBounded(VSMQTT_COMMANDS.addBrokerProfile)

      let input = await waitFor(async () => {
        try {
          const prompt = await InputBox.create(3000)
          await prompt.wait()
          return prompt
        } catch {
          return undefined
        }
      }, 10000)
      await input.setText(profileName)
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
        const settingsPath = path.join(getProjectPath(), ".vscode/settings.json")
        if (!fs.existsSync(settingsPath)) {
          return undefined
        }
        const settings = JSON.parse(fs.readFileSync(settingsPath).toString())
        return settings["vsmqtt.brokerProfiles"]?.find(
          (profile: { name: string }) => profile.name === profileName
        )
      }, 10000)

      expect(savedProfile.name).to.equal(profileName)
      expect(savedProfile.host).to.equal(BROKER_PROFILE.host)
      expect(savedProfile.port).to.equal(BROKER_PROFILE.port)
      log(`Finished test: ${this.test?.title || "unknown"}`)
    })
  })

  describe("Remove broker profile", function () {
    applyRetries(this, 3)

    it("removes profile from settings.json", async function () {
      const profile = await createSettingsWithProfile(getProjectPath())

      log("Removing broker profile")
      await selectBrokerProfileFromQuickPick(VSMQTT_COMMANDS.removeBrokerProfile, profile.name)

      log("Confirming removal")
      const dialog = new ModalDialog()
      await dialog.wait(5000)
      await VSBrowser.instance.waitForWorkbench(60_000)
      await dialog.pushButton("Yes")

      log("Verifying settings file")
      const settings = await waitFor(async () => {
        const settingsPath = path.join(getProjectPath(), ".vscode/settings.json")
        if (!fs.existsSync(settingsPath)) {
          return undefined
        }
        const parsed = JSON.parse(fs.readFileSync(settingsPath, "utf8")) as {
          "vsmqtt.brokerProfiles": Array<{ name: string }>
        }
        const stillPresent = parsed["vsmqtt.brokerProfiles"].some(
          (savedProfile) => savedProfile.name === profile.name
        )
        return stillPresent ? undefined : parsed
      }, 10000)

      expect(
        settings["vsmqtt.brokerProfiles"].some(
          (savedProfile: { name: string }) => savedProfile.name === profile.name
        )
      ).to.equal(false)
    })
  })

  describe("Edit broker profile", function () {
    applyRetries(this, 3)

    it("opens workspace settings.json", async function () {
      const profile = await createSettingsWithProfile(getProjectPath(), {
        name: createTestProfileName("workspace_profile"),
      })

      log("Editing broker profile")
      const { title, settings } = await openBrokerProfileSettings(profile.name)

      expect(title).to.equal("settings.json")
      expect(settings["vsmqtt.brokerProfiles"]?.[0]?.name).to.equal(profile.name)
    })

    it("opens user settings.json", async function () {
      await createSettingsWithProfile(getProjectPath(), {
        name: createTestProfileName("workspace_profile"),
      })
      const userProfile = await createUserSettingsWithProfile(
        { name: createTestProfileName("user_profile") },
        { "vsmqtt.profileStorageTarget": "user" }
      )

      log("Editing broker profile")
      const { title, settings } = await openBrokerProfileSettings(userProfile.name)

      expect(title).to.equal("settings.json")
      expect(settings["vsmqtt.brokerProfiles"]?.[0]?.name).to.equal(userProfile.name)
      expect(settings["vsmqtt.profileStorageTarget"]).to.equal("user")
    })
  })

  describe("Connect to mqtt broker", function () {
    applyRetries(this, 2)

    it("connects to broker", async function () {
      log("Refreshing broker profile list")
      await executeCommandBounded(VSMQTT_COMMANDS.refreshBrokerProfiles)

      const profile = await createSettingsWithProfile(getProjectPath())

      log("Connecting to mqtt broker")
      await selectBrokerProfileFromQuickPick(VSMQTT_COMMANDS.connectToBroker, profile.name)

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
      const profile = await createSettingsWithProfile(getProjectPath(), { promptCredentials: true })

      log("Connecting to mqtt broker with prompted credentials")
      await selectBrokerProfileFromQuickPick(VSMQTT_COMMANDS.connectToBroker, profile.name)
      const input = await InputBox.create()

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
      const profile = await createSettingsWithProfile(getProjectPath(), {
        host: "ws://localhost",
        port: WEBSOCKET_PORT,
        protocol: "ws",
        path: "/mqtt",
      })

      log("Connecting to mqtt broker over websocket")
      await selectBrokerProfileFromQuickPick(VSMQTT_COMMANDS.connectToBroker, profile.name)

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
