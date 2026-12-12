import { By, WebView, WebElement } from "vscode-extension-tester"

export const findSubscribeTopicInput = (view: WebView): Promise<WebElement> =>
  view.findWebElement(By.id("subscribe-topic-input"))

export const findPublishTopicInput = (view: WebView): Promise<WebElement> =>
  view.findWebElement(By.id("publish-topic-input"))

export const findPayloadInput = (view: WebView): Promise<WebElement> =>
  view.findWebElement(By.id("payload-input"))

export const findPublishButton = (view: WebView): Promise<WebElement> =>
  view.findWebElement(By.id("publish-button"))
