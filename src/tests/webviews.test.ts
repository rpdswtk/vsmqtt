import { expect } from "chai"
import { randomBytes } from "node:crypto"
import { By, EditorView, InputBox, Key, WebView, Workbench } from "vscode-extension-tester"
import { STATUS_PORT } from "./utils/constants.js"
import { log } from "./utils/logging.js"
import {
  findPayloadInput,
  findPublishButton,
  findPublishTopicInput,
  findSubscribeTopicInput,
} from "./utils/page.js"
import { waitFor } from "./utils/waitFor.js"
import {
  applyRetries,
  closeWorkSpace,
  createSettingsWithProfile,
  initWorkspace,
} from "./utils/workspace.js"

describe("Webviews", function () {
  applyRetries(this, 2)
  let projectPath: string
  const createTestTopic = (): string => `testTopic_${randomBytes(4).toString("hex")}`

  const openview = async (propertyOverrides = {}) => {
    const profile = await createSettingsWithProfile(projectPath, propertyOverrides)

    log("Connecting to mqtt broker")
    await new Workbench().executeCommand("Connect to mqtt broker")
    const input = await InputBox.create()

    log("Selecting broker profile")
    await input.selectQuickPick(0)

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        log(`Opening mqtt webview (attempt ${attempt + 1})`)
        const webview = await new EditorView().openEditor("VSMQTT")
        await webview.wait(15000)
        const mqttView = new WebView()
        await mqttView.switchToFrame()
        await waitFor(async () => {
          const status = await mqttView.findWebElement(By.className("status"))
          return (await status.getText()) === "ONLINE" ? mqttView : undefined
        }, 10000)
        return { mqttView, profile }
      } catch (error) {
        log(`Webview open attempt ${attempt + 1} failed: ${String(error)}`)
        try {
          await new WebView().switchBack()
        } catch {
          // ignore
        }
      }
    }

    throw new Error("Could not open the MQTT webview")
  }

  this.beforeEach(async function () {
    log(`Starting test setup for: ${this.currentTest?.title || "unknown"}`)
    projectPath = await initWorkspace(__dirname)
  })

  this.afterEach(async function () {
    const retryInfo = this.currentTest as (Mocha.Test & { currentRetry(): number }) | undefined
    if (retryInfo && retryInfo.currentRetry() > 0) {
      log(`Passed on retry ${retryInfo.currentRetry()}: ${retryInfo.title}`)
    }
    try {
      await new WebView().switchBack()
    } catch {
      // The test may already have switched back or the workbench may be reloading.
    }
    await closeWorkSpace(this.currentTest)
    log(`Finished test cleanup for: ${this.currentTest?.title || "unknown"}`)
  })

  it("Renders each section", async function () {
    const { mqttView } = await openview()

    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    expect(await mqttView.findWebElement(By.className("status"))).to.exist
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    expect(await mqttView.findWebElement(By.className("publish-options"))).to.exist
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    expect(await mqttView.findWebElement(By.className("subscription-options"))).to.exist
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    expect(await mqttView.findWebElement(By.id("message-section"))).to.exist
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    expect(await mqttView.findWebElement(By.id("message-overview-section"))).to.exist

    await mqttView.switchBack()
  })

  describe("Publish and Subscribe", function () {
    it("Subscribes to topic", async function () {
      const TOPIC = createTestTopic()
      const { mqttView } = await openview()
      const subscribeTopicInput = await findSubscribeTopicInput(mqttView)

      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      const subscriptionElementTopic = await mqttView.findWebElement(By.css(".topic-label"))

      const topic = await subscriptionElementTopic.getAttribute("innerText")

      expect(topic).to.contain(TOPIC)

      await mqttView.switchBack()
    })

    it("Sends and receives message", async function () {
      const TOPIC = createTestTopic()
      const { mqttView } = await openview()

      const subscribeTopicInput = await findSubscribeTopicInput(mqttView)
      const topicInput = await findPublishTopicInput(mqttView)
      const payloadInput = await findPayloadInput(mqttView)
      const publishButton = await findPublishButton(mqttView)

      log("Subscribing to topic")
      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      log("Publishing message")
      await topicInput.sendKeys(TOPIC)
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      log("Verifying received message")
      await waitFor(async () => {
        const element = await mqttView.findWebElement(By.css(".list-item .msg-cnt"))
        return (await element.getAttribute("innerText")) === "1" ? element : undefined
      })
      const subscriptionElementMessageCount = await mqttView.findWebElement(By.css(".list-item .msg-cnt"))
      const subscriptionElementTopic = await mqttView.findWebElement(By.css(".list-item .topic"))
      const messageListItem = await mqttView.findWebElement(By.css(".message-list .list-item"))

      expect(await subscriptionElementMessageCount.getAttribute("innerText")).to.equal("1")
      expect(await subscriptionElementTopic.getAttribute("innerText")).to.equal(TOPIC)

      const topic = await messageListItem.findElement(By.className("topic")).getAttribute("innerText")
      expect(topic).to.equal(TOPIC)

      const payload = await messageListItem.findElement(By.className("payload")).getAttribute("innerText")
      expect(payload).to.equal("hello")

      const qos = await messageListItem.findElement(By.className("qos")).getAttribute("innerText")
      expect(qos).to.equal("QoS 0")

      await mqttView.switchBack()
    })

    it("Displays message details", async function () {
      const TOPIC = createTestTopic()
      const { mqttView } = await openview()

      const subscribeTopicInput = await findSubscribeTopicInput(mqttView)
      const topicInput = await findPublishTopicInput(mqttView)
      const payloadInput = await findPayloadInput(mqttView)
      const publishButton = await findPublishButton(mqttView)

      log("Subscribing to topic")
      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      log("Publishing message")
      await topicInput.sendKeys(TOPIC)
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      log("Opening message details")
      const listItem = await waitFor(async () => mqttView.findWebElement(By.css(".message-list .list-item")))

      await listItem.click()

      log("Verifying message details")
      const messageOverview = await waitFor(async () =>
        mqttView.findWebElement(By.className("message-details"))
      )

      const topic = await messageOverview.findElement(By.className("topic")).getAttribute("innerText")
      expect(topic).to.equal(TOPIC)

      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      expect(await messageOverview.findElement(By.className("timestamp"))).to.exist

      const qos = await messageOverview.findElement(By.className("qos")).getAttribute("innerText")
      expect(qos).to.equal("QoS 0")

      const payload = await messageOverview.findElement(By.className("payload")).getAttribute("value")
      expect(payload).to.equal("hello")

      await mqttView.switchBack()
    })

    it("Unsubscribe works", async function () {
      const TOPIC = createTestTopic()
      const { mqttView, profile } = await openview()
      const clientId = profile.clientId

      const subscribeTopicInput = await findSubscribeTopicInput(mqttView)
      const topicInput = await findPublishTopicInput(mqttView)
      const payloadInput = await findPayloadInput(mqttView)
      const publishButton = await findPublishButton(mqttView)

      log("Subscribing to topic")
      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      await waitFor(async () => {
        const response = await fetch(`http://localhost:${STATUS_PORT}/subscriptions?clientId=${clientId}`)
        const status = (await response.json()) as { topics: string[] }
        return status.topics.includes(TOPIC) ? true : undefined
      })

      log("Positive control: publishing while subscribed")
      await topicInput.sendKeys(TOPIC)
      await payloadInput.sendKeys("subscribed")
      await publishButton.click()
      const subscribedMessageCount = await waitFor(async () => {
        const items = await mqttView.findWebElements(By.css(".message-list .list-item"))
        return items.length > 0 ? items.length : undefined
      })
      expect(subscribedMessageCount).to.equal(1)

      log("Unsubscribing from topic")
      const unsubscribeButton = await mqttView.findWebElement(
        By.css("#subscription-list-section .list-item .unsub")
      )

      await unsubscribeButton.click()

      await waitFor(async () => {
        const subscriptions = await mqttView.findWebElements(By.css("#subscription-list-section .list-item"))
        return subscriptions.length === 0 ? true : undefined
      })

      log("Verifying broker unsubscribe")
      await waitFor(async () => {
        const response = await fetch(`http://localhost:${STATUS_PORT}/subscriptions?clientId=${clientId}`)
        const status = (await response.json()) as { topics: string[] }
        return !status.topics.includes(TOPIC) ? true : undefined
      })

      log("Publishing message")
      await payloadInput.sendKeys(Key.chord(Key.CONTROL, "a"))
      await payloadInput.sendKeys(Key.BACK_SPACE)
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      log("Verifying no additional messages received")
      const publishTime = Date.now()
      let messageCountAfterUnsubscribe = 0
      await waitFor(
        async () => {
          const messageListItems = await mqttView.findWebElements(By.css(".message-list .list-item"))
          messageCountAfterUnsubscribe = messageListItems.length
          return Date.now() - publishTime >= 1500 ? true : undefined
        },
        3000,
        100
      )
      const subscriptionElements = await mqttView.findWebElements(
        By.css("#subscription-list-section .list-item")
      )

      expect(subscriptionElements).to.length(0)
      expect(messageCountAfterUnsubscribe).to.equal(subscribedMessageCount)

      await mqttView.switchBack()
    })
  })
})
