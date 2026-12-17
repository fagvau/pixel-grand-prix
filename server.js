const http = require("http"), fs = require("fs"), { WebSocketServer } = require("ws");

// Added to the page so the game's room codes use this server
function client() {
  window.claude = { use: async () => ({ join: name => new Promise((ok, fail) => {
    const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/?room=" + name);
    let id, list = [];
    const api = {
      peers: () => list.map(p => ({ ...p, isMe: p.peer === id, sameTab: p.peer === id, kind: "viewer" })),
      presence: async d => { if (ws.readyState === 1) ws.send(JSON.stringify(d)); },
      leave: async () => ws.close()
    };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { id = m.id; ok(api); } else list = m.peers; };
    ws.onclose = () => { list = []; fail(new Error("closed")); };
  }) }) };
}
const page = fs.readFileSync(__dirname + "/index.html", "utf8")
  .replace("<head>", () => "<head><script>(" + client + ")()</script>");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(page);
});

const rooms = new Map();
let count = 0;
new WebSocketServer({ server, maxPayload: 4096 }).on("connection", (ws, req) => {
  ws.on("error", () => {});
  const name = (new URL(req.url, "http://x").searchParams.get("room") || "lobby").slice(0, 20);
  const room = rooms.get(name) || new Map();
  if (room.size >= 8) return ws.close();
  rooms.set(name, room);
  const me = { peer: String(++count).padStart(9, "0"), presence: {} }; // first to join is host
  room.set(ws, me);
  ws.send(JSON.stringify({ id: me.peer }));
  ws.on("message", data => {
    try { const p = JSON.parse(data); if (p && typeof p === "object") me.presence = p; } catch {}
  });
  ws.on("close", () => { room.delete(ws); if (!room.size) rooms.delete(name); });
});

// Send everyone's car positions 10 times a second
setInterval(() => {
  for (const room of rooms.values()) {
    const msg = JSON.stringify({ peers: [...room.values()] });
    for (const ws of room.keys()) if (ws.readyState === 1) ws.send(msg);
  }
}, 100);

server.listen(process.env.PORT || 3000, () => console.log("Game running on port " + (process.env.PORT || 3000)));
