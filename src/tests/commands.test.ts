import { expect } from "chai"
import * as fs from "node:fs"
import * as path from "path"
import {
  By,
  EditorView,
  InputBox,
  ModalDialog,
  TextEditor,
  VSBrowser,
  WebView,
  Workbench,
} from "vscode-extension-tester"
import { BROKER_PROFILE, WEBSOCKET_PORT } from "./utils/constants.js"
import { log, logRetryPass } from "./utils/logging.js"
import { closeWorkSpace, createSettingsWithProfile, initWorkspace } from "./utils/workspace.js"
import { waitFor } from "./utils/waitFor.js"

describe("Commands", function () {
  let projectPath: string

  this.beforeEach(async function () {
    log(`Starting test setup for: ${this.currentTest?.title || "unknown"}`)
    projectPath = await initWorkspace(__dirname)
  })

  this.afterEach(async function () {
    logRetryPass(this.currentTest)
    await closeWorkSpace(this.currentTest)
    log(`Finished test cleanup for: ${this.currentTest?.title || "unknown"}`)
  })

  describe("Add broker profile", () => {
    this.retries(2)

    it("saves profile to settings.json", async function () {
      await new Workbench().executeCommand("add broker profile")

      let input = await InputBox.create()
      await input.wait(10000)
      await input.setText(BROKER_PROFILE.name)
      await input.confirm()

      input = await InputBox.create()
      await input.wait(10000)
      await input.setText(BROKER_PROFILE.host)
      await input.confirm()

      input = await InputBox.create()
      await input.wait(10000)
      await input.setText(BROKER_PROFILE.port.toString())
      await input.confirm()

      const settings = await waitFor(
        async () => {
          const settingsPath = path.join(projectPath, ".vscode/settings.json")
          if (!fs.existsSync(settingsPath)) {
            return undefined
          }
          const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"))
          const profile = settings["vsmqtt.brokerProfiles"]?.find(
            (candidate: { name: string }) => candidate.name === BROKER_PROFILE.name
          )
          return profile ? settings : undefined
        },
        { timeoutMs: 10000, message: "Added broker profile did not appear in settings.json" }
      )

      const savedProfile = settings["vsmqtt.brokerProfiles"][0]

      expect(savedProfile.name).to.equal(BROKER_PROFILE.name)
      expect(savedProfile.host).to.equal(BROKER_PROFILE.host)
      expect(savedProfile.port).to.equal(BROKER_PROFILE.port)
      log(`Finished test: ${this.test?.title || "unknown"}`)
    })
  })

  describe("Remove broker profile", () => {
    this.retries(3)

    it("removes profile from settings.json", async function () {
      await createSettingsWithProfile(projectPath)

      log("Removing broker profile")
      await new Workbench().executeCommand("remove broker profile")
      const input = await InputBox.create()
      await input.wait(5000)

      log("Selecting broker profile to remove")
      await input.selectQuickPick(0)

      log("Confirming removal")
      const dialog = new ModalDialog()
      await dialog.wait(5000)
      await VSBrowser.instance.waitForWorkbench()
      await dialog.pushButton("Yes")

      log("Opening editor")
      const settingsFile = await new EditorView().openEditor("settings.json")

      const settingsText = await settingsFile.getText()

      const settings = JSON.parse(settingsText)

      expect(
        settings["vsmqtt.brokerProfiles"].some(
          (profile: { name: string }) => profile.name === BROKER_PROFILE.name
        )
      ).to.equal(false)
    })
  })

  describe("Edit broker profile", () => {
    this.retries(3)

    it("opens workspace settings.json", async function () {
      log("Editing broker profile")
      await createSettingsWithProfile(
        projectPath,
        {},
        {
          "vsmqtt.profileStorageTarget": "workspace",
        }
      )

      await new Workbench().executeCommand("Edit broker profile")

      const settingsFile = await waitFor(
        async () => {
          const editor = await new EditorView().openEditor("settings.json")
          const textEditor = editor as TextEditor
          const filePath = await textEditor.getFilePath()
          return filePath.endsWith(`${path.sep}.vscode${path.sep}settings.json`) ? textEditor : undefined
        },
        { timeoutMs: 10000, message: "Workspace settings.json did not open" }
      )
      expect(await settingsFile.getTitle()).to.equal("settings.json")
    })

    it("opens user settings.json", async function () {
      await new Workbench().executeCommand("workbench.action.openSettingsJson")
      const userSettings = await waitFor(
        async () => {
          try {
            return (await new EditorView().openEditor("settings.json")) as TextEditor
          } catch (error) {
            return undefined
          }
        },
        { timeoutMs: 10000, message: "User settings editor did not open" }
      )
      await userSettings.setText('{\n  "vsmqtt.profileStorageTarget": "user"\n}')
      await userSettings.save()

      await new Workbench().executeCommand("Edit broker profile")

      const settingsFile = await waitFor(
        async () => {
          const editor = await new EditorView().openEditor("settings.json")
          const textEditor = editor as TextEditor
          const filePath = await textEditor.getFilePath()
          return filePath !== path.join(projectPath, ".vscode", "settings.json") ? textEditor : undefined
        },
        { timeoutMs: 10000, message: "User settings.json did not open" }
      )

      expect(await settingsFile.getTitle()).to.equal("settings.json")
      expect(await settingsFile.getFilePath()).not.to.include(
        path.join(projectPath, ".vscode", "settings.json")
      )
    })
  })

  describe("Connect to mqtt broker", () => {
    this.retries(2)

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
      await waitFor(
        async () => {
          const connectionState = await mqttView.findWebElement(By.className("status"))
          return (await connectionState.getText()) === "ONLINE"
        },
        { timeoutMs: 10000, message: "MQTT broker connection did not reach ONLINE" }
      )
      await mqttView.switchBack()
    })

    it("prompts for password", async function () {
      await createSettingsWithProfile(projectPath, { promptCredentials: true })

      log("Connecting to mqtt broker with prompted credentials")
      await new Workbench().executeCommand("Connect to mqtt broker")
      const input = await InputBox.create()
      await input.selectQuickPick(0)

      log("Waiting for username prompt")
      await waitFor(
        async () => {
          const message = await input.getMessage()
          return message.startsWith("Username")
        },
        { timeoutMs: 10000, message: "Username prompt did not appear" }
      )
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
      await waitFor(
        async () => {
          const connectionState = await mqttView.findWebElement(By.className("status"))
          return (await connectionState.getText()) === "ONLINE"
        },
        { timeoutMs: 10000, message: "WebSocket broker connection did not reach ONLINE" }
      )
      await mqttView.switchBack()
    })
  })
})
