import ExtensionMessages from "@common/constants/ExtensionMessages"
import type MQTTMessage from "@common/interfaces/MqttMessage"
import type MqttSubscription from "@common/interfaces/MqttSubscription"
import { vscode } from "./vscode"

export default class ExtensionHostBridge {
  public static openMessage(message: MQTTMessage): void {
    vscode.postMessage({
      type: ExtensionMessages.openMessage,
      value: message,
    })
  }

  public static clearRetainedTopic(topic: string): void {
    vscode.postMessage({
      type: ExtensionMessages.clearRetainedTopic,
      value: { topic },
    })
  }

  public static publishMessage(topic: string, payload: string, qos: number, retain: boolean): void {
    vscode.postMessage({
      type: ExtensionMessages.publish,
      value: {
        topic,
        payload,
        qos,
        retain,
      },
    })
  }

  public static subscribeToTopic(topic: string, qos: number, ignoreRetained = false): void {
    vscode.postMessage({
      type: ExtensionMessages.subscribe,
      value: {
        topic,
        qos,
        ignoreRetained,
      },
    })
  }

  public static unsubscribeFromTopic(topic: string): void {
    vscode.postMessage({
      type: ExtensionMessages.unsubscribe,
      value: { topic },
    })
  }

  public static saveSubscription(profileName: string, subscription: MqttSubscription): void {
    vscode.postMessage({
      type: ExtensionMessages.saveSubscription,
      value: {
        profileName,
        subscription,
      },
    })
  }

  public static removeSavedSubscription(profileName: string, subscription: MqttSubscription): void {
    vscode.postMessage({
      type: ExtensionMessages.removeSavedSubscription,
      value: {
        profileName,
        subscription,
      },
    })
  }

  public static exportMessages(topic: string, messages: MQTTMessage[]): void {
    vscode.postMessage({
      type: ExtensionMessages.exportMessages,
      value: {
        messages,
        topic,
      },
    })
  }

  public static saveDefaultPublishValues(topic: string, payload: string, qos: number, retain: boolean): void {
    vscode.postMessage({
      type: ExtensionMessages.saveDefaultPublishValues,
      value: {
        topic,
        payload,
        qos,
        retain,
      },
    })
  }

  public static reloadBrokerConfig(): void {
    vscode.postMessage({
      type: ExtensionMessages.reloadBrokerConfig,
    })
  }

  public static webviewReady(): void {
    vscode.postMessage({
      type: ExtensionMessages.webviewReady,
    })
  }
}
