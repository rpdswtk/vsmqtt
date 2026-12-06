import { expect } from "chai"
import { By, EditorView, InputBox, Key, WebView, Workbench } from "vscode-extension-tester"
import { log, logRetryPass } from "./utils/logging.js"
import { closeWorkSpace, createSettingsWithProfile, initWorkspace } from "./utils/workspace.js"
import { waitFor } from "./utils/waitFor.js"
import {
  getPublishButton,
  getPublishPayloadInput,
  getPublishTopicInput,
  getSubscribeTopicInput,
} from "./utils/webview.js"

describe("Webviews", function () {
  this.retries(2)
  let projectPath: string

  const openview = async () => {
    await createSettingsWithProfile(projectPath)

    log("Connecting to mqtt broker")
    await new Workbench().executeCommand("Connect to mqtt broker")
    const input = await InputBox.create()

    log("Selecting broker profile")
    await input.selectQuickPick(0)

    log("Opening mqtt webview")
    const webview = await new EditorView().openEditor("VSMQTT")
    await webview.wait(10000)
    const mqttView = new WebView()
    await mqttView.switchToFrame()

    return mqttView
  }

  this.beforeEach(async function () {
    log(`Starting test setup for: ${this.currentTest?.title || "unknown"}`)
    projectPath = await initWorkspace(__dirname)
  })

  this.afterEach(async function () {
    logRetryPass(this.currentTest)
    await closeWorkSpace(this.currentTest)
    log(`Finished test cleanup for: ${this.currentTest?.title || "unknown"}`)
  })

  it("Renders each section", async function () {
    const mqttView = await openview()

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
    const TOPIC = "testTopic"

    it("Subscribes to topic", async function () {
      const mqttView = await openview()
      const subscribeTopicInput = await getSubscribeTopicInput(mqttView)

      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      const subscriptionElementTopic = await mqttView.findWebElement(By.css(".topic-label"))

      const topic = await subscriptionElementTopic.getAttribute("innerText")

      expect(topic).to.contain(TOPIC)

      await mqttView.switchBack()
    })

    it("Sends and receives message", async function () {
      const mqttView = await openview()

      const subscribeTopicInput = await getSubscribeTopicInput(mqttView)
      const topicInput = await getPublishTopicInput(mqttView)
      const payloadInput = await getPublishPayloadInput(mqttView)
      const publishButton = await getPublishButton(mqttView)

      log("Subscribing to topic")
      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      log("Publishing message")
      await topicInput.sendKeys(TOPIC)
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      log("Verifying received message")
      await waitFor(
        async () => {
          const items = await mqttView.findWebElements(By.css(".message-list .list-item"))
          return items.length === 1
        },
        { timeoutMs: 10000, message: "Received message did not appear" }
      )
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
      const mqttView = await openview()

      const subscribeTopicInput = await getSubscribeTopicInput(mqttView)
      const topicInput = await getPublishTopicInput(mqttView)
      const payloadInput = await getPublishPayloadInput(mqttView)
      const publishButton = await getPublishButton(mqttView)

      log("Subscribing to topic")
      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      log("Publishing message")
      await topicInput.sendKeys(TOPIC)
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      log("Opening message details")
      const listItem = await waitFor(
        async () => {
          const items = await mqttView.findWebElements(By.css(".message-list .list-item"))
          return items[0]
        },
        { timeoutMs: 10000, message: "Message list item did not appear" }
      )

      await listItem.click()

      log("Verifying message details")
      const messageOverview = await waitFor(
        async () => {
          const details = await mqttView.findWebElements(By.className("message-details"))
          return details[0]
        },
        { timeoutMs: 10000, message: "Message details did not open" }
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
      const mqttView = await openview()

      const subscribeTopicInput = await getSubscribeTopicInput(mqttView)
      const topicInput = await getPublishTopicInput(mqttView)
      const payloadInput = await getPublishPayloadInput(mqttView)
      const publishButton = await getPublishButton(mqttView)

      log("Subscribing to topic")
      await subscribeTopicInput.sendKeys(TOPIC)
      await subscribeTopicInput.sendKeys(Key.ENTER)

      await waitFor(
        async () => {
          const subscriptions = await mqttView.findWebElements(
            By.css("#subscription-list-section .list-item")
          )
          return subscriptions.length === 1
        },
        { timeoutMs: 10000, message: "Subscription did not appear" }
      )

      log("Publishing positive-control message")
      await topicInput.sendKeys(TOPIC)
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      await waitFor(
        async () => {
          const messages = await mqttView.findWebElements(By.css(".message-list .list-item"))
          return messages.length === 1
        },
        { timeoutMs: 10000, message: "Positive-control message did not arrive" }
      )

      log("Unsubscribing from topic")
      const unsubscribeButton = await mqttView.findWebElement(
        By.css("#subscription-list-section .list-item .unsub")
      )

      await unsubscribeButton.click()
      await waitFor(
        async () => {
          const subscriptions = await mqttView.findWebElements(
            By.css("#subscription-list-section .list-item")
          )
          return subscriptions.length === 0
        },
        { timeoutMs: 10000, message: "Subscription did not disappear in the webview" }
      )

      await waitFor(
        async () => {
          const response = await fetch("http://localhost:1884/subscriptions?clientId=vsmqtt_e2e_test")
          if (!response.ok) {
            return false
          }
          const state = (await response.json()) as { topics: string[] }
          return !state.topics.includes(TOPIC)
        },
        { timeoutMs: 10000, message: "Broker still reports testTopic as subscribed" }
      )

      log("Publishing message")
      await topicInput.clear()
      await topicInput.sendKeys(TOPIC)
      await payloadInput.clear()
      await payloadInput.sendKeys("hello")
      await publishButton.click()

      log("Verifying no messages received")
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const messageListItems = await mqttView.findWebElements(By.css(".message-list .list-item"))
      expect(messageListItems).to.length(1)

      await mqttView.switchBack()
    })
  })
})
