import { By, WebView } from "vscode-extension-tester"

export const getSubscribeTopicInput = (mqttView: WebView) =>
  mqttView.findWebElement(By.id("subscribe-topic-input"))

export const getPublishTopicInput = (mqttView: WebView) =>
  mqttView.findWebElement(By.id("publish-topic-input"))

export const getPublishPayloadInput = (mqttView: WebView) => mqttView.findWebElement(By.id("payload-input"))

export const getPublishButton = (mqttView: WebView) => mqttView.findWebElement(By.id("publish-button"))
