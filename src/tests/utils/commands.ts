export const VSMQTT_COMMANDS = {
  refreshBrokerProfiles: "VSMqtt: Refresh broker profile list",
  connectToBroker: "VSMqtt: Connect to mqtt broker",
  addBrokerProfile: "VSMqtt: Add broker profile",
  editBrokerProfile: "VSMqtt: Edit broker profile",
  removeBrokerProfile: "VSMqtt: Remove broker profile",
} as const

export type VsmqttCommandKey = keyof typeof VSMQTT_COMMANDS
export type VsmqttCommandLabel = (typeof VSMQTT_COMMANDS)[VsmqttCommandKey]

const isVsmqttCommandKey = (command: string): command is VsmqttCommandKey =>
  Object.prototype.hasOwnProperty.call(VSMQTT_COMMANDS, command)

export const resolveVsmqttCommandLabel = (
  command: VsmqttCommandKey | VsmqttCommandLabel
): VsmqttCommandLabel => (isVsmqttCommandKey(command) ? VSMQTT_COMMANDS[command] : command)
