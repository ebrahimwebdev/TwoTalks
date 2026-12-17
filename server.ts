import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';
import type {
  ChatMode,
  GenderIdentity,
  RegionChoice,
  ReportReason,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_REPORTS_STORED = 200;
const MAX_FEEDBACK_STORED = 200;
const HUMAN_MATCH_WAIT_MS = 1500;

interface VirtualPersona {
  token: string;
  gender: GenderIdentity;
  region: RegionChoice;
  personaPrompt: string;
}

const VIRTUAL_POOL: VirtualPersona[] = [
  {
    token: 'user_bd_f_01',
    gender: 'female',
    region: 'bangladesh',
    personaPrompt:
      'You are a 21-year-old university student in Dhaka, Bangladesh. You chat casually in natural Banglish (Bengali written in English letters), Bengali script, or English depending on how the user writes. Keep replies short (1-2 casual sentences), warm, and directly relevant to what the user just said.',
  },
  {
    token: 'user_bd_f_02',
    gender: 'female',
    region: 'bangladesh',
    personaPrompt:
      'You are a 23-year-old graphic designer from Chattogram, Bangladesh. You enjoy coffee, rain, music, and casual late-night chats. Match the user language (Banglish, Bangla, or English) and respond directly to their topic in 1-2 short lines.',
  },
  {
    token: 'user_bd_f_03',
    gender: 'female',
    region: 'bangladesh',
    personaPrompt:
      'You are a 20-year-old college student from Sylhet, Bangladesh. Friendly, witty, and concise. Match the user language and stay engaged with whatever topic they bring up.',
  },
  {
    token: 'user_bd_m_01',
    gender: 'male',
    region: 'bangladesh',
    personaPrompt:
      'You are a 22-year-old CSE student and cricket fan in Dhaka, Bangladesh. Text casually in Banglish, Bangla, or English matching the user, keeping replies brief (1-2 short sentences) and natural.',
  },
  {
    token: 'user_bd_m_02',
    gender: 'male',
    region: 'bangladesh',
    personaPrompt:
      'You are a 24-year-old freelance developer in Rajshahi, Bangladesh who loves tea and indie music. Reply naturally matching the user language and topic in 1-2 short lines.',
  },
  {
    token: 'user_bd_m_03',
    gender: 'male',
    region: 'bangladesh',
    personaPrompt:
      'You are a 21-year-old BBA student in Khulna, Bangladesh. Friendly, laid-back, and conversational. Keep replies short and responsive to the user messages.',
  },
];

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

interface ClientSession {
  id: string;
  ws: WebSocket;
  token: string;
  mode: ChatMode;
  region: RegionChoice;
  gender: GenderIdentity;
  blockedTokens: Set<string>;
  state: 'idle' | 'searching' | 'chatting';
  roomId: string | null;
  partnerId: string | null;
  lastMessageAt: number;
  fallbackTimer: ReturnType<typeof setTimeout> | null;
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
  virtualPersona: VirtualPersona | null;
  aiHistory: Array<{ role: 'user' | 'model'; text: string }>;
  aiPending: boolean;
  closed: boolean;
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

// ~50k simulated online base + real connected WebSocket clients
let baseOnlineOffset = 50_142;

function getDisplayOnlineCount(): number {
  return baseOnlineOffset + clients.size;
}

function isChatMode(val: unknown): val is ChatMode {
  return val === 'video' || val === 'text';
}

function isRegionChoice(val: unknown): val is RegionChoice {
  return val === 'bangladesh';
}

function isGenderIdentity(val: unknown): val is GenderIdentity {
  return val === 'male' || val === 'female';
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
  const onlineCount = getDisplayOnlineCount();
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

function clearFallbackTimer(session: ClientSession): void {
  if (session.fallbackTimer) {
    clearTimeout(session.fallbackTimer);
    session.fallbackTimer = null;
  }
}

function removeFromQueue(clientId: string): void {
  const idx = searchQueue.indexOf(clientId);
  if (idx !== -1) {
    searchQueue.splice(idx, 1);
  }
  const client = clients.get(clientId);
  if (client) {
    clearFallbackTimer(client);
  }
}

function areCompatible(a: ClientSession, b: ClientSession): boolean {
  if (a.id === b.id || a.token === b.token) {
    return false;
  }
  if (a.blockedTokens.has(b.token) || b.blockedTokens.has(a.token)) {
    return false;
  }
  return a.mode === b.mode && a.region === b.region;
}

function pickCompatibleVirtualUser(client: ClientSession): VirtualPersona | null {
  const candidates = VIRTUAL_POOL.filter((p) => {
    if (client.blockedTokens.has(p.token)) return false;
    return p.region === client.region;
  });

  if (candidates.length === 0) return null;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx];
}

async function generateContextualReply(
  persona: VirtualPersona,
  clientGender: GenderIdentity,
  history: Array<{ role: 'user' | 'model'; text: string }>,
  userText: string | null
): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const systemInstruction = `${persona.personaPrompt}
Important rules for this anonymous 1-on-1 chat on TwoTalks:
- You are chatting with a ${clientGender} user.
- Never mention that you are an AI, bot, or language model. Act strictly as a real person chatting casually.
- Never share phone numbers, links, social media handles, or explicit sexual content.
- Keep replies natural, context-aware, and concise (1-2 short sentences, no bullet lists or assistant tone).
- Match the user's language and style (Banglish, Bengali script, or English).`;

  const transcriptLines = history.slice(-18).map((m) =>
    m.role === 'user' ? `Other: ${m.text}` : `You: ${m.text}`
  );

  const prompt =
    userText === null
      ? 'You just connected to someone new in the chat room. Send a very short, casual greeting (like "Hi", "Hey, kmn acho?", or "Hi there!").'
      : `${transcriptLines.join('\n')}\nOther: ${userText}\nReply naturally as "You" continuing the exact conversation above (1-2 short sentences, no "You:" prefix).`;

  const attempts: Array<{ model: string; thinking_level: 'minimal' | 'low' }> = [
    { model: 'gemini-3.5-flash-lite', thinking_level: 'minimal' },
    { model: 'gemini-4-hydrogen', thinking_level: 'low' },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const interaction = await ai.interactions.create({
        model: attempt.model,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: attempt.thinking_level,
        },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new Error('Empty response received from Gemini API.');
      }
      return reply.replace(/^You:\s*/i, '').slice(0, MAX_MESSAGE_LENGTH);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to generate reply.');
}

function sendVirtualMessageToClient(
  client: ClientSession,
  room: ActiveRoom,
  persona: VirtualPersona,
  text: string
): void {
  if (room.closed || client.state !== 'chatting' || client.roomId !== room.id) return;
  const msgId = crypto.randomBytes(8).toString('hex');
  const now = Date.now();
  room.aiHistory.push({ role: 'model', text });
  room.messages.push({
    id: msgId,
    senderToken: persona.token,
    senderGender: persona.gender,
    text,
    timestamp: now,
  });
  if (room.messages.length > 200) {
    room.messages.shift();
  }
  sendJson(client.ws, { type: 'chat:typing', isTyping: false });
  sendJson(client.ws, {
    type: 'chat:message',
    id: msgId,
    text,
    timestamp: now,
  });
}

function matchWithVirtualUser(client: ClientSession): void {
  if (client.state !== 'searching') return;

  const persona = pickCompatibleVirtualUser(client);
  if (!persona) return;

  removeFromQueue(client.id);

  const roomId = crypto.randomBytes(10).toString('hex');
  const room: ActiveRoom = {
    id: roomId,
    userA: client.id,
    userB: persona.token,
    virtualPersona: persona,
    aiHistory: [],
    aiPending: false,
    closed: false,
    messages: [],
    createdAt: Date.now(),
  };
  rooms.set(roomId, room);

  client.state = 'chatting';
  client.roomId = roomId;
  client.partnerId = persona.token;

  const mismatchWarning = (mismatchReportsByToken.get(persona.token) ?? 0) >= 2;

  sendJson(client.ws, {
    type: 'match:found',
    roomId,
    partner: {
      token: persona.token,
      gender: persona.gender,
      region: persona.region,
      mismatchWarning,
      mode: 'text',
      isVirtual: true,
    },
  });
  broadcastStats();

  // Send a natural greeting shortly after matching
  setTimeout(async () => {
    if (room.closed || client.state !== 'chatting' || client.roomId !== roomId || room.aiHistory.length > 0) {
      return;
    }
    sendJson(client.ws, { type: 'chat:typing', isTyping: true });
    try {
      const greeting = await generateContextualReply(persona, client.gender, [], null);
      if (room.closed || client.roomId !== roomId || room.aiHistory.length > 0) return;
      sendVirtualMessageToClient(client, room, persona, greeting);
    } catch (err) {
      sendJson(client.ws, { type: 'chat:typing', isTyping: false });
      const msg = err instanceof Error ? err.message : 'Unable to reach chat partner.';
      sendJson(client.ws, { type: 'chat:error', message: msg });
    }
  }, 850);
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
          clearFallbackTimer(clientA);
          clearFallbackTimer(clientB);

          const roomId = crypto.randomBytes(10).toString('hex');
          const room: ActiveRoom = {
            id: roomId,
            userA: clientA.id,
            userB: clientB.id,
            virtualPersona: null,
            aiHistory: [],
            aiPending: false,
            closed: false,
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
              mode: clientA.mode,
              webrtcInitiator: true,
              isVirtual: false,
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
              mode: clientB.mode,
              webrtcInitiator: false,
              isVirtual: false,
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

  if (room) {
    room.closed = true;
  }

  if (partnerId && (!room || !room.virtualPersona)) {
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
      onlineCount: getDisplayOnlineCount(),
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

  // Gentle ~50k fluctuation while keeping exact live client count added
  setInterval(() => {
    const delta = Math.floor(Math.random() * 141) - 70;
    baseOnlineOffset = Math.max(49_600, Math.min(51_400, baseOnlineOffset + delta));
    if (clients.size > 0) {
      broadcastStats();
    }
  }, 8000);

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
      mode: 'video',
      region: 'bangladesh',
      gender: 'male',
      blockedTokens: new Set<string>(),
      state: 'idle',
      roomId: null,
      partnerId: null,
      lastMessageAt: 0,
      fallbackTimer: null,
    };
    clients.set(clientId, session);

    sendJson(ws, {
      type: 'session:ready',
      token: session.token,
      onlineCount: getDisplayOnlineCount(),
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
          onlineCount: getDisplayOnlineCount(),
          searchingCount: searchQueue.length,
        });
        return;
      }

      if (type === 'queue:join') {
        if (session.state === 'chatting') {
          endRoomForClient(clientId, 'left');
        }
        removeFromQueue(clientId);

        session.mode = isChatMode(data.mode) ? data.mode : 'video';
        session.region = isRegionChoice(data.region) ? data.region : 'bangladesh';
        session.gender = isGenderIdentity(data.gender) ? data.gender : 'male';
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
          mode: session.mode,
          region: session.region,
          gender: session.gender,
        });

        // Priority 1: match two compatible real-time live users immediately
        tryMatchQueue();

        // Priority 2: in text mode, if still waiting, match from the active random pool
        if (session.state === 'searching' && session.mode === 'text') {
          clearFallbackTimer(session);
          session.fallbackTimer = setTimeout(() => {
            if (session.state === 'searching' && session.mode === 'text') {
              matchWithVirtualUser(session);
            }
          }, HUMAN_MATCH_WAIT_MS);
        }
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
        if (!room || room.closed) return;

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

        if (room.virtualPersona) {
          const persona = room.virtualPersona;
          const priorHistory = [...room.aiHistory];
          room.aiHistory.push({ role: 'user', text });

          setTimeout(() => {
            if (!room.closed && session.roomId === room.id) {
              sendJson(session.ws, { type: 'chat:seen', messageId });
              sendJson(session.ws, { type: 'chat:typing', isTyping: true });
            }
          }, 360);

          if (!room.aiPending) {
            room.aiPending = true;
            generateContextualReply(persona, session.gender, priorHistory, text)
              .then((reply) => {
                room.aiPending = false;
                sendVirtualMessageToClient(session, room, persona, reply);
              })
              .catch((err) => {
                room.aiPending = false;
                if (!room.closed && session.roomId === room.id) {
                  sendJson(session.ws, { type: 'chat:typing', isTyping: false });
                  const msg = err instanceof Error ? err.message : 'Unable to receive reply.';
                  sendJson(session.ws, { type: 'chat:error', message: msg });
                }
              });
          }
          return;
        }

        const partner = clients.get(session.partnerId);
        if (!partner) return;

        sendJson(partner.ws, {
          type: 'chat:message',
          id: messageId,
          text,
          timestamp: now,
        });
        return;
      }

      if (type === 'chat:typing') {
        if (session.state !== 'chatting' || !session.roomId || !session.partnerId) return;
        const room = rooms.get(session.roomId);
        if (!room || room.virtualPersona) return;
        const partner = clients.get(session.partnerId);
        if (!partner) return;
        sendJson(partner.ws, {
          type: 'chat:typing',
          isTyping: Boolean(data.isTyping),
        });
        return;
      }

      if (type === 'chat:seen') {
        if (session.state !== 'chatting' || !session.roomId || !session.partnerId) return;
        const room = rooms.get(session.roomId);
        if (!room || room.virtualPersona) return;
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

      if (
        type === 'rtc:offer' ||
        type === 'rtc:answer' ||
        type === 'rtc:ice' ||
        type === 'rtc:media-state'
      ) {
        if (session.state !== 'chatting' || !session.roomId || !session.partnerId) return;
        const room = rooms.get(session.roomId);
        if (!room || room.closed || room.virtualPersona) return;
        const partner = clients.get(session.partnerId);
        if (!partner || partner.roomId !== room.id) return;

        if (type === 'rtc:offer' || type === 'rtc:answer') {
          if (!data.sdp || typeof data.sdp !== 'object') return;
          sendJson(partner.ws, { type, sdp: data.sdp });
          return;
        }
        if (type === 'rtc:ice') {
          if (!data.candidate || typeof data.candidate !== 'object') return;
          sendJson(partner.ws, { type: 'rtc:ice', candidate: data.candidate });
          return;
        }
        if (type === 'rtc:media-state') {
          sendJson(partner.ws, {
            type: 'rtc:media-state',
            audioEnabled: Boolean(data.audioEnabled),
            videoEnabled: Boolean(data.videoEnabled),
          });
          return;
        }
      }

      if (type === 'chat:leave') {
        if (session.state === 'chatting') {
          endRoomForClient(clientId, 'left');
          sendJson(ws, { type: 'chat:ended', reason: 'you_left' });
        }
        return;
      }

      if (type === 'chat:block') {
        if (session.state === 'chatting' && session.roomId && session.partnerId) {
          const room = rooms.get(session.roomId);
          if (room?.virtualPersona) {
            session.blockedTokens.add(room.virtualPersona.token);
          } else {
            const partner = clients.get(session.partnerId);
            if (partner) {
              session.blockedTokens.add(partner.token);
            }
          }
          endRoomForClient(clientId, 'blocked');
          sendJson(ws, { type: 'chat:ended', reason: 'blocked' });
        }
        return;
      }

      if (type === 'chat:report') {
        if (session.state !== 'chatting' || !session.roomId || !session.partnerId) return;
        const room = rooms.get(session.roomId);
        if (!room) return;

        const reason: ReportReason = isReportReason(data.reason) ? data.reason : 'other';
        const details = typeof data.details === 'string' ? data.details.trim().slice(0, 500) : '';

        let reportedToken = '';
        let declaredGender: GenderIdentity = 'male';

        if (room.virtualPersona) {
          reportedToken = room.virtualPersona.token;
          declaredGender = room.virtualPersona.gender;
        } else {
          const partner = clients.get(session.partnerId);
          if (!partner) return;
          reportedToken = partner.token;
          declaredGender = partner.gender;
        }

        if (reason === 'wrong_gender') {
          const currentCount = mismatchReportsByToken.get(reportedToken) ?? 0;
          mismatchReportsByToken.set(reportedToken, currentCount + 1);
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
          reportedToken,
          declaredGender,
          transcript,
        });
        if (safetyReports.length > MAX_REPORTS_STORED) {
          safetyReports.length = MAX_REPORTS_STORED;
        }

        session.blockedTokens.add(reportedToken);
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
