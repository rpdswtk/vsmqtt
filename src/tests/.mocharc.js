const testGrep = process.env.VSMQTT_TEST_GREP

module.exports = {
  timeout: 100000,
  ...(testGrep ? { grep: testGrep } : {}),
}
