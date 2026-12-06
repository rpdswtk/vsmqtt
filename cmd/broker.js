import { Aedes } from "aedes"
import { createServer as createHttpServer } from "node:http"
import { createServer } from "node:net"
import { WebSocketServer, createWebSocketStream } from "ws"
const PORT = 1883
const WEBSOCKET_PORT = 8083
const HTTP_PORT = 1884

const startBroker = async () => {
  const aedes = await Aedes.createBroker()
  const server = createServer(aedes.handle)

  const httpServer = createHttpServer((request, response) => {
    const url = new URL(request.url, `http://localhost:${HTTP_PORT}`)
    if (request.method !== "GET" || url.pathname !== "/subscriptions") {
      response.writeHead(404)
      response.end()
      return
    }

    const clientId = url.searchParams.get("clientId")
    const client = clientId ? aedes.clients[clientId] : undefined
    const topics = client ? Object.keys(client.subscriptions ?? {}) : []
    response.writeHead(200, { "content-type": "application/json" })
    response.end(JSON.stringify({ clientId, topics }))
  })

  httpServer.listen(HTTP_PORT, function () {
    console.log("subscription status server listening on port ", HTTP_PORT)
  })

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
