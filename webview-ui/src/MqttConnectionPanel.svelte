<script lang="ts">
  import ExtensionMessages from "@common/constants/ExtensionMessages"
  import type { ColorThemeKind } from "@common/interfaces/ThemeInformation"
  import match from "mqtt-match"
  import { onMount } from "svelte"
  import { writable } from "svelte/store"
  import MessageList from "./MessageList.svelte"
  import MessageOverview from "./MessageOverview.svelte"
  import PublishSection from "./PublishSection.svelte"
  import StatusIndicator from "./StatusIndicator.svelte"
  import SubscribeSection from "./SubscribeSection.svelte"
  import SubscriptionList from "./SubscriptionList.svelte"
  import type { SubscriptionItem } from "./types"
  import { ColorManager } from "./utilities/ColorManager"
  import {
    brokerConfig,
    isConnected,
    messages,
    savedSubscriptions,
    selectedMessage,
    subscriptions,
  } from "./utilities/stores"

  let themeColorKind = writable<ColorThemeKind | undefined>()

  const getSubscriptionOrNull = (topic: string): SubscriptionItem | undefined => {
    let subscription = $subscriptions.get(topic)
    if (!subscription) {
      let matchedTopic = Array.from($subscriptions.keys()).find((usedTopic) => match(usedTopic, topic))
      if (matchedTopic) {
        subscription = $subscriptions.get(matchedTopic)
      }
    }

    return subscription
  }

  onMount(() => {
    // disable right click
    document.addEventListener("contextmenu", (event) => {
      event.preventDefault()
    })

    window.addEventListener("message", async (event) => {
      const message = event.data
      switch (message.type) {
        case ExtensionMessages.onMqttConnectionChange:
          $isConnected = message.value.connected
          break
        case ExtensionMessages.onMqttMessage: {
          let subscription = getSubscriptionOrNull(message.value.topic)

          if (subscription && !subscription.muted) {
            message.value.color = ColorManager.getColor(subscription.topic)
            $messages = [...$messages, message.value]
            $subscriptions.set(subscription.topic, {
              ...subscription,
              messageCount: subscription.messageCount + 1,
            })
            $subscriptions = $subscriptions
          }
          break
        }
        case ExtensionMessages.onMqttMessageBatch: {
          const accepted: typeof $messages = []
          for (const raw of message.value as (typeof $messages)[number][]) {
            const subscription = getSubscriptionOrNull(raw.topic)
            if (subscription && !subscription.muted) {
              raw.color = ColorManager.getColor(subscription.topic)
              accepted.push(raw)
              $subscriptions.set(subscription.topic, {
                ...subscription,
                messageCount: subscription.messageCount + 1,
              })
            }
          }
          if (accepted.length > 0) {
            $messages = [...$messages, ...accepted]
          }
          $subscriptions = $subscriptions
          break
        }
        case ExtensionMessages.themeInformationChange: {
          ColorManager.clearColors()
          themeColorKind.set(message.value.themeKind)
          break
        }
        case ExtensionMessages.brokerConfigChanged: {
          brokerConfig.set(message.value.brokerConfig)
          $brokerConfig?.savedSubscriptions?.forEach((subscription) =>
            $savedSubscriptions.set(subscription.topic, subscription)
          )
          break
        }
      }
    })
  })

  messages.subscribe((m) => {
    if (m.length === 0) {
      $selectedMessage = undefined
    }
  })
</script>

{#if $themeColorKind && $brokerConfig}
  {#key $themeColorKind}
    <div id="content">
      <div id="header" class="user-select-none">
        <h2 class="profile-name">Profile: {$brokerConfig.name}</h2>
        <div class="status"><StatusIndicator /></div>
      </div>

      <div id="publish-section" class="container">
        <PublishSection />
      </div>

      <div id="subscribe-section" class="container">
        <SubscribeSection />
      </div>

      {#if $brokerConfig}
        <div id="subscription-list-section" class="container">
          <SubscriptionList profileName={$brokerConfig.name} />
        </div>
      {/if}

      <div id="message-section" class="container">
        <MessageList />
      </div>

      <div id="message-overview-section" class="container">
        <MessageOverview />
      </div>
    </div>{/key}
{/if}

<style>
  #content {
    height: 100%;
    display: grid;
    grid-template-columns: 1fr 2fr;
    grid-template-rows: min-content min-content min-content 2fr 1fr;
  }

  #header {
    grid-area: 1 / 1 / 2 / 3;
    margin-left: 5px;
    margin-right: 5px;
  }

  .profile-name {
    float: left;
    font-weight: 500;
    text-transform: uppercase;
    margin-left: 2px;
  }

  .status {
    float: right;
  }

  #publish-section {
    grid-area: 2 / 1 / 3 / 3;
  }

  #subscribe-section {
    grid-area: 3 / 1 / 4 / 3;
  }

  #subscription-list-section {
    grid-area: 4 / 1 / 6 / 2;
    overflow: hidden;
  }

  #message-section {
    grid-area: 4 / 2 / 5 / 3;
    height: 100%;
    overflow: hidden;
  }

  #message-overview-section {
    grid-area: 5 / 2 / 6 / 3;
    border-top: None;
    overflow: hidden;
  }

  .container {
    padding: 5px;
    border: 1px solid var(--vscode-settings-dropdownBorder);
    margin: 3px;
  }
</style>
