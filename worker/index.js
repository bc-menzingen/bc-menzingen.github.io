import { DurableObject } from "cloudflare:workers";
import { advance, hit, moveTo, newMatch } from "../src/game/match.ts";
import { validId, playerName } from "../src/game/rating.ts";
import { Standings } from "./standings.js";
import { ShuttleBoard } from "./shuttles.js";
import { resetShuttles } from "./reset.js";
import { shuttleLimit } from "../src/game/shuttles.ts";
import { gameFeatures } from "../src/game/features.ts";

export default {
  fetch(request, env, ctx) {
    if (request.headers.get("Origin") !== env.SITE_ORIGIN)
      return new Response(null, { status: 403 });
    const features = gameFeatures(env.PUBLIC_GAME_FEATURES);
    const path = new URL(request.url).pathname;
    if (path === "/shuttles/reset" && features.clicks)
      return resetShuttles(request, env, ctx.exports.Shuttles);
    if (request.headers.get("Upgrade") !== "websocket")
      return new Response(null, { status: 426 });
    const service =
      path === "/shuttles" && features.clicks
        ? ctx.exports.Shuttles
        : path === "/" && features.multiplayer
          ? ctx.exports.Court
          : undefined;
    if (!service) return new Response(null, { status: 404 });
    const id = service.idFromName("club");
    return service.get(id, { locationHint: "weur" }).fetch(request);
  },
};

// Site visitors never enter matchmaking through the shared practice layer.
export class Shuttles extends DurableObject {
  board = new ShuttleBoard(
    this.ctx.storage.sql,
    gameFeatures(this.env.PUBLIC_GAME_FEATURES).racket,
  );

  fetch() {
    const [client, socket] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(socket);
    socket.send(JSON.stringify(this.board.snapshot()));
    return new Response(null, { status: 101, webSocket: client });
  }

  reset() {
    this.board.reset();
    const message = JSON.stringify(this.board.snapshot());
    for (const peer of this.ctx.getWebSockets())
      if (peer.readyState === 1) peer.send(message);
  }

  webSocketMessage(socket, data) {
    // Allow a sweep through the entire board, then refill at ten events per second.
    const now = Date.now();
    const next = Math.max(now, socket.deserializeAttachment() ?? now);
    if (next - now > shuttleLimit * 100) return socket.close(1008);
    socket.serializeAttachment(next + 100);
    const result = this.board.apply(data);
    if (!result) return;
    const message = JSON.stringify(result.change);
    for (const peer of this.ctx.getWebSockets()) {
      if (peer.readyState !== 1) continue;
      if (result.oldest) peer.send(JSON.stringify({ remove: result.oldest }));
      if (peer !== socket) peer.send(message);
    }
  }

  webSocketClose(socket) {
    socket.close(1000);
  }
}

// Only active pairs need a timer. A lone socket can hibernate while waiting.
export class Court extends DurableObject {
  pairs = new Map();
  standings = new Standings(this.ctx.storage);

  fetch() {
    const [client, socket] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(socket);
    return new Response(null, { status: 101, webSocket: client });
  }

  join(socket, id) {
    if (typeof id !== "string" || !validId.test(id)) return socket.close(1008);
    const connected = this.ctx
      .getWebSockets()
      .filter((ws) => ws.readyState === 1 && ws.deserializeAttachment());
    if (connected.some((ws) => ws.deserializeAttachment() === id))
      return socket.close(1008);
    socket.serializeAttachment(id);
    this.sendRankings(socket);
    const waiting = connected.find((ws) => !this.pairs.has(ws));
    if (waiting) {
      const pair = {
        sockets: [waiting, socket],
        ready: new Set(),
        match: newMatch(),
        lastSwing: [0, 0],
        timer: setTimeout(() => this.finish(pair), 30000),
      };
      pair.sockets.forEach((ws, side) => {
        this.pairs.set(ws, pair);
        ws.send(
          JSON.stringify({
            opponent: playerName(
              pair.sockets[1 - side].deserializeAttachment(),
            ),
          }),
        );
      });
    }
  }

  sendRankings(ws) {
    const rankings = this.standings.rankings(ws.deserializeAttachment());
    ws.send(JSON.stringify({ rankings }));
  }

  webSocketMessage(ws, data) {
    if (!ws.deserializeAttachment()) return this.join(ws, data);
    const pair = this.pairs.get(ws);
    if (!pair) return;
    if (pair.ready.size < 2) {
      if (data !== "ready") return;
      pair.ready.add(ws);
      if (pair.ready.size === 2) {
        clearTimeout(pair.timer);
        pair.timer = setInterval(() => {
          advance(pair.match);
          advance(pair.match);
          pair.sockets.forEach((peer, side) => {
            if (peer.readyState === 1)
              peer.send(JSON.stringify({ side, match: pair.match }));
          });
          if (pair.match.over) {
            const winner = pair.match.hitter;
            const ids = pair.sockets.map((peer) =>
              peer.deserializeAttachment(),
            );
            try {
              this.standings.record(ids[winner], ids[1 - winner]);
              for (const peer of pair.sockets)
                if (peer.readyState === 1) this.sendRankings(peer);
            } finally {
              this.finish(pair);
            }
          }
        }, 1000 / 30);
      }
      return;
    }
    const side = pair.sockets.indexOf(ws);
    const now = Date.now();
    if (
      typeof data !== "string" ||
      data.length > 180 ||
      now - pair.lastSwing[side] < 45
    )
      return;
    pair.lastSwing[side] = now;
    let swing;
    try {
      swing = JSON.parse(data);
    } catch {
      return;
    }
    if (Number.isFinite(swing?.x)) return moveTo(pair.match, side, swing.x);
    if (
      ![swing?.dx, swing?.dy, swing?.speed].every(Number.isFinite) ||
      (swing.curve !== undefined &&
        (!Number.isFinite(swing.curve) || Math.abs(swing.curve) > 1)) ||
      swing.speed < 0
    )
      return;
    hit(pair.match, side, swing);
  }

  finish(pair) {
    clearTimeout(pair.timer);
    clearInterval(pair.timer);
    for (const ws of pair.sockets) {
      this.pairs.delete(ws);
      if (ws.readyState === 1) ws.close(1000);
    }
  }

  webSocketClose(ws) {
    const pair = this.pairs.get(ws);
    if (pair) this.finish(pair);
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }
}
