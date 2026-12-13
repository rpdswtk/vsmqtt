const { spawn } = require("child_process")
const path = require("path")
const fs = require("fs")

const testArgs = process.argv.slice(2)
if (testArgs.length > 0 && (testArgs.length !== 2 || testArgs[0] !== "--grep" || !testArgs[1])) {
  console.error('Usage: npm run test -- [--grep "<test title or regex>"]')
  process.exit(1)
}
const testGrep = testArgs[1]

async function runTests() {
  console.log("Starting Test Runner...")
  const cwd = process.cwd()

  const logsDir = path.join(cwd, "logs")
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir)
  }

  const logFile = path.join(cwd, "logs/test-output.log")
  console.log(`Logging output to: ${logFile}`)

  for (const file of [
    logFile,
    path.join(cwd, "test-resources/test.log"),
    path.join(cwd, "test-resources/chromedriver.log"),
  ]) {
    fs.rmSync(file, { force: true })
  }

  return new Promise((_, __) => {
    const cmd =
      "npx extest setup-and-run out/tests/*.js -m src/tests/.mocharc.js --storage test-resources --extensions_dir out/tests --code_version max --code_settings src/tests/code-settings.json"

    const child = spawn(cmd, {
      shell: true,
      stdio: ["inherit", "pipe", "pipe"],
      env: {
        ...process.env,
        ...(testGrep ? { VSMQTT_TEST_GREP: testGrep } : {}),
      },
    })

    child.stdout.on("data", (data) => {
      const output = data.toString()
      console.log(output)
      fs.appendFileSync(logFile, output)
    })

    child.stderr.on("data", (data) => {
      const output = data.toString()
      console.error(output)
      fs.appendFileSync(logFile, output)
    })

    child.on("close", (code) => {
      if (code === 0) {
        console.log("Runner: Tests passed.")
        process.exit(0)
      } else {
        console.error(`Runner: Tests failed with code ${code}`)
        process.exit(code) // Ensure GitHub Actions sees the failure
      }
    })

    child.on("error", (err) => {
      console.error("Runner: Critical error:", err)
      process.exit(1)
    })
  })
}

runTests()
