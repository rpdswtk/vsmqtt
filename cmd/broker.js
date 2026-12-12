import { Aedes } from "aedes"
import { createServer as createHttpServer } from "node:http"
import { createServer } from "node:net"
import { WebSocketServer, createWebSocketStream } from "ws"
const PORT = 1883
const WEBSOCKET_PORT = 8083
const STATUS_PORT = 1884

const subscriptionsByClient = new Map()
const connectedClientIds = new Set()

const trackSubscriptions = (aedes) => {
  aedes.on("clientReady", (client) => {
    if (client) connectedClientIds.add(client.id)
  })

  aedes.on("clientDisconnect", (client) => {
    if (!client) return
    connectedClientIds.delete(client.id)
    subscriptionsByClient.delete(client.id)
  })

  aedes.on("subscribe", (subscriptions, client) => {
    if (!client) return
    const topics = subscriptionsByClient.get(client.id) || new Set()
    subscriptions.forEach((subscription) => topics.add(subscription.topic))
    subscriptionsByClient.set(client.id, topics)
  })

  aedes.on("unsubscribe", (subscriptions, client) => {
    if (!client) return
    const topics = subscriptionsByClient.get(client.id) || new Set()
    subscriptions.forEach((topic) => topics.delete(topic))
    subscriptionsByClient.set(client.id, topics)
  })
}

const startStatusServer = () => {
  createHttpServer((request, response) => {
    const url = new URL(request.url || "/", `http://localhost:${STATUS_PORT}`)
    if (url.pathname !== "/subscriptions") {
      response.statusCode = 404
      response.end()
      return
    }

    const clientId = url.searchParams.get("clientId")
    const topics = clientId ? Array.from(subscriptionsByClient.get(clientId) || []) : []
    response.setHeader("content-type", "application/json")
    response.end(JSON.stringify({ clientId, topics, connectedClientIds: Array.from(connectedClientIds) }))
  }).listen(STATUS_PORT)
}

const startBroker = async () => {
  const aedes = await Aedes.createBroker()
  trackSubscriptions(aedes)
  const server = createServer(aedes.handle)

  server.listen(PORT, function () {
    console.log("server started and listening on port ", PORT)
  })

  server.on("connection", function (stream) {
    const client = stream.client
    console.log("client connected", client ? client.id : "unknown")
  })
}

const startWebsocketBroker = async () => {
  const aedes = await Aedes.createBroker()
  const httpServer = createHttpServer()
  const wss = new WebSocketServer({
    server: httpServer,
  })

  wss.on("connection", (websocket, req) => {
    console.log("websocket client connected")
    const stream = createWebSocketStream(websocket)
    aedes.handle(stream, req)
  })

  httpServer.listen(WEBSOCKET_PORT, function () {
    console.log("websocket server listening on port ", WEBSOCKET_PORT)
  })
}

startBroker()
startWebsocketBroker()
startStatusServer()
