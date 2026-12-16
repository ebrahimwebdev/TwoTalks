import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  GenderIdentity,
  GenderPreference,
  RegionChoice,
  ReportReason,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_REPORTS_STORED = 200;
const MAX_FEEDBACK_STORED = 200;

interface ClientSession {
  id: string;
  ws: WebSocket;
  token: string;
  region: RegionChoice;
  gender: GenderIdentity;
  preference: GenderPreference;
  blockedTokens: Set<string>;
  state: 'idle' | 'searching' | 'chatting';
  roomId: string | null;
  partnerId: string | null;
  lastMessageAt: number;
}

interface RoomMessage {
  id: string;
  senderToken: string;
  senderGender: GenderIdentity;
  text: string;
  timestamp: number;
}

interface ActiveRoom {
  id: string;
  userA: string;
  userB: string;
  messages: RoomMessage[];
  createdAt: number;
}

interface SafetyReport {
  id: string;
  createdAt: number;
  reason: ReportReason;
  details: string;
  reportedToken: string;
  declaredGender: GenderIdentity;
  transcript: Array<{
    sender: 'reporter' | 'reported';
    text: string;
    timestamp: number;
  }>;
}

interface FeedbackEntry {
  id: string;
  createdAt: number;
  message: string;
  category: string;
}

const clients = new Map<string, ClientSession>();
const searchQueue: string[] = [];
const rooms = new Map<string, ActiveRoom>();
const mismatchReportsByToken = new Map<string, number>();
const safetyReports: SafetyReport[] = [];
const feedbackLog: FeedbackEntry[] = [];

function isRegionChoice(val: unknown): val is RegionChoice {
  return val === 'worldwide' || val === 'bangladesh';
}

function isGenderIdentity(val: unknown): val is GenderIdentity {
  return val === 'male' || val === 'female';
}

function isGenderPreference(val: unknown): val is GenderPreference {
  return val === 'any' || val === 'male' || val === 'female';
}

function isReportReason(val: unknown): val is ReportReason {
  return (
    val === 'wrong_gender' ||
    val === 'harassment' ||
    val === 'sexual_content' ||
    val === 'spam_scam' ||
    val === 'underage' ||
    val === 'other'
  );
}

function sanitizeToken(val: unknown): string {
  if (typeof val === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(val)) {
    return val;
  }
  return crypto.randomBytes(12).toString('hex');
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastStats(): void {
  const onlineCount = clients.size;
  const searchingCount = searchQueue.length;
  const payload = {
    type: 'stats:update',
    onlineCount,
    searchingCount,
  };
  for (const client of clients.values()) {
    sendJson(client.ws, payload);
  }
}

function removeFromQueue(clientId: string): void {
  const idx = searchQueue.indexOf(clientId);
  if (idx !== -1) {
    searchQueue.splice(idx, 1);
  }
}

function areCompatible(a: ClientSession, b: ClientSession): boolean {
  if (a.id === b.id || a.token === b.token) {
    return false;
  }
  if (a.blockedTokens.has(b.token) || b.blockedTokens.has(a.token)) {
    return false;
  }
  if (a.region !== b.region) {
    return false;
  }
  const aLikesB = a.preference === 'any' || a.preference === b.gender;
  const bLikesA = b.preference === 'any' || b.preference === a.gender;
  return aLikesB && bLikesA;
}

function tryMatchQueue(): void {
  let matched = true;
  while (matched) {
    matched = false;
    for (let i = 0; i < searchQueue.length; i++) {
      const idA = searchQueue[i];
      const clientA = clients.get(idA);
      if (!clientA || clientA.state !== 'searching') {
        searchQueue.splice(i, 1);
        matched = true;
        break;
      }

      for (let j = i + 1; j < searchQueue.length; j++) {
        const idB = searchQueue[j];
        const clientB = clients.get(idB);
        if (!clientB || clientB.state !== 'searching') {
          searchQueue.splice(j, 1);
          matched = true;
          break;
        }

        if (areCompatible(clientA, clientB)) {
          searchQueue.splice(j, 1);
          searchQueue.splice(i, 1);

          const roomId = crypto.randomBytes(10).toString('hex');
          const room: ActiveRoom = {
            id: roomId,
            userA: clientA.id,
            userB: clientB.id,
            messages: [],
            createdAt: Date.now(),
          };
          rooms.set(roomId, room);

          clientA.state = 'chatting';
          clientA.roomId = roomId;
          clientA.partnerId = clientB.id;

          clientB.state = 'chatting';
          clientB.roomId = roomId;
          clientB.partnerId = clientA.id;

          const bMismatch = (mismatchReportsByToken.get(clientB.token) ?? 0) >= 2;
          const aMismatch = (mismatchReportsByToken.get(clientA.token) ?? 0) >= 2;

          sendJson(clientA.ws, {
            type: 'match:found',
            roomId,
            partner: {
              token: clientB.token,
              gender: clientB.gender,
              region: clientB.region,
              mismatchWarning: bMismatch,
            },
          });

          sendJson(clientB.ws, {
            type: 'match:found',
            roomId,
            partner: {
              token: clientA.token,
              gender: clientA.gender,
              region: clientA.region,
              mismatchWarning: aMismatch,
            },
          });

          matched = true;
          break;
        }
      }
      if (matched) break;
    }
  }
  broadcastStats();
}

function endRoomForClient(clientId: string, reason: 'left' | 'disconnected' | 'reported' | 'blocked'): void {
  const client = clients.get(clientId);
  if (!client || !client.roomId) return;

  const room = rooms.get(client.roomId);
  const partnerId = client.partnerId;

  client.state = 'idle';
  client.roomId = null;
  client.partnerId = null;

  if (partnerId) {
    const partner = clients.get(partnerId);
    if (partner && partner.roomId === room?.id) {
      partner.state = 'idle';
      partner.roomId = null;
      partner.partnerId = null;
      sendJson(partner.ws, {
        type: 'chat:ended',
        reason: reason === 'disconnected' ? 'partner_disconnected' : 'partner_left',
      });
    }
  }

  // Zero history: destroy ephemeral room transcript immediately once chat ends
  if (room) {
    rooms.delete(room.id);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      onlineCount: clients.size,
      searchingCount: searchQueue.length,
    });
  });

  app.post('/api/feedback', (req, res) => {
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim() : 'general';
    if (!rawMessage || rawMessage.length > 1000) {
      res.status(400).json({ error: 'Please enter feedback between 1 and 1000 characters.' });
      return;
    }
    feedbackLog.unshift({
      id: crypto.randomBytes(8).toString('hex'),
      createdAt: Date.now(),
      message: rawMessage,
      category: rawCategory.slice(0, 40),
    });
    if (feedbackLog.length > MAX_FEEDBACK_STORED) {
      feedbackLog.length = MAX_FEEDBACK_STORED;
    }
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomBytes(10).toString('hex');
    const session: ClientSession = {
      id: clientId,
      ws,
      token: crypto.randomBytes(12).toString('hex'),
      region: 'worldwide',
      gender: 'male',
      preference: 'any',
      blockedTokens: new Set<string>(),
      state: 'idle',
      roomId: null,
      partnerId: null,
      lastMessageAt: 0,
    };
    clients.set(clientId, session);

    sendJson(ws, {
      type: 'session:ready',
      token: session.token,
      onlineCount: clients.size,
      searchingCount: searchQueue.length,
    });
    broadcastStats();

    ws.on('message', (raw) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = data.type;
      if (typeof type !== 'string') return;

      if (type === 'session:identify') {
        session.token = sanitizeToken(data.token);
        if (Array.isArray(data.blockedTokens)) {
          session.blockedTokens = new Set(
            data.blockedTokens
              .filter((t): t is string => typeof t === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(t))
              .slice(0, 50)
          );
        }
        sendJson(ws, {
          type: 'session:ready',
          token: session.token,
          onlineCount: clients.size,
          searchingCount: searchQueue.length,
        });
        return;
      }

      if (type === 'queue:join') {
        if (session.state === 'chatting') {
          endRoomForClient(clientId, 'left');
        }
        removeFromQueue(clientId);

        session.region = isRegionChoice(data.region) ? data.region : 'worldwide';
        session.gender = isGenderIdentity(data.gender) ? data.gender : 'male';
        session.preference = isGenderPreference(data.preference) ? data.preference : 'any';
        if (Array.isArray(data.blockedTokens)) {
          session.blockedTokens = new Set(
            data.blockedTokens
              .filter((t): t is string => typeof t === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(t))
              .slice(0, 50)
          );
        }

        session.state = 'searching';
        searchQueue.push(clientId);
        sendJson(ws, {
          type: 'queue:searching',
          region: session.region,
          gender: session.gender,
          preference: session.preference,
        });
        tryMatchQueue();
        return;
      }

      if (type === 'queue:cancel') {
        removeFromQueue(clientId);
        session.state = 'idle';
        sendJson(ws, { type: 'queue:cancelled' });
        broadcastStats();
        return;
      }

      if (type === 'chat:message') {
        if (session.state !== 'chatting' || !session.roomId || !session.partnerId) return;
        const now = Date.now();
        if (now - session.lastMessageAt < 120) return;
        session.lastMessageAt = now;

        const text = typeof data.text === 'string' ? data.text.trim() : '';
        if (!text || text.length > MAX_MESSAGE_LENGTH) return;

        const room = rooms.get(session.roomId);
        const partner = clients.get(session.partnerId);
        if (!room || !partner) return;

        const messageId =
          typeof data.id === 'string' && data.id.length <= 64
            ? data.id
            : crypto.randomBytes(8).toString('hex');

        const roomMessage: RoomMessage = {
          id: messageId,
          senderToken: session.token,
          senderGender: session.gender,
          text,
          timestamp: now,
        };
        room.messages.push(roomMessage);
        if (room.messages.length > 200) {
          room.messages.shift();
        }

        sendJson(partner.ws, {
          type: 'chat:message',
          id: messageId,
          text,
          timestamp: now,
        });
        return;
      }

      if (type === 'chat:typing') {
        if (session.state !== 'chatting' || !session.partnerId) return;
        const partner = clients.get(session.partnerId);
        if (!partner) return;
        sendJson(partner.ws, {
          type: 'chat:typing',
          isTyping: Boolean(data.isTyping),
        });
        return;
      }

      if (type === 'chat:seen') {
        if (session.state !== 'chatting' || !session.partnerId) return;
        const partner = clients.get(session.partnerId);
        if (!partner) return;
        const messageId = typeof data.messageId === 'string' ? data.messageId : '';
        if (!messageId) return;
        sendJson(partner.ws, {
          type: 'chat:seen',
          messageId,
        });
        return;
      }

      if (type === 'chat:leave') {
        if (session.state === 'chatting') {
          endRoomForClient(clientId, 'left');
          sendJson(ws, { type: 'chat:ended', reason: 'you_left' });
        }
        return;
      }

      if (type === 'chat:block') {
        if (session.state === 'chatting' && session.partnerId) {
          const partner = clients.get(session.partnerId);
          if (partner) {
            session.blockedTokens.add(partner.token);
          }
          endRoomForClient(clientId, 'blocked');
          sendJson(ws, { type: 'chat:ended', reason: 'blocked' });
        }
        return;
      }

      if (type === 'chat:report') {
        if (session.state !== 'chatting' || !session.roomId || !session.partnerId) return;
        const room = rooms.get(session.roomId);
        const partner = clients.get(session.partnerId);
        if (!room || !partner) return;

        const reason: ReportReason = isReportReason(data.reason) ? data.reason : 'other';
        const details = typeof data.details === 'string' ? data.details.trim().slice(0, 500) : '';

        if (reason === 'wrong_gender') {
          const currentCount = mismatchReportsByToken.get(partner.token) ?? 0;
          mismatchReportsByToken.set(partner.token, currentCount + 1);
        }

        const transcript = room.messages.map((m) => ({
          sender: m.senderToken === session.token ? ('reporter' as const) : ('reported' as const),
          text: m.text,
          timestamp: m.timestamp,
        }));

        safetyReports.unshift({
          id: crypto.randomBytes(8).toString('hex'),
          createdAt: Date.now(),
          reason,
          details,
          reportedToken: partner.token,
          declaredGender: partner.gender,
          transcript,
        });
        if (safetyReports.length > MAX_REPORTS_STORED) {
          safetyReports.length = MAX_REPORTS_STORED;
        }

        session.blockedTokens.add(partner.token);
        endRoomForClient(clientId, 'reported');
        sendJson(ws, { type: 'chat:reported', reason });
        return;
      }
    });

    ws.on('close', () => {
      removeFromQueue(clientId);
      if (session.state === 'chatting') {
        endRoomForClient(clientId, 'disconnected');
      }
      clients.delete(clientId);
      broadcastStats();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TwoTalks server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
