import "dotenv/config";
import crypto from "crypto";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  type LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from "@google/genai";
import {
  geminiPcm24kToTwilioMulaw8k,
  twilioMulaw8kToGeminiPcm16k,
} from "./server/twilioAudio.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Shared server-side Gemini clients (never expose GEMINI_API_KEY to client)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const LANGUAGE_LABELS: Record<string, string> = {
  "ta-IN": "Tamil (தமிழ்) — spoken natural colloquial Tamil",
  "ta-en": "Tanglish (natural Tamil mixed with everyday English words)",
  "hi-IN": "Hindi (हिन्दी) — warm conversational Indian Hindi",
  "te-IN": "Telugu (తెలుగు) — natural polite Telugu",
  "kn-IN": "Kannada (ಕನ್ನಡ) — natural polite Kannada",
  "ml-IN": "Malayalam (മലയാളம்) — natural polite Malayalam",
  "en-IN": "Indian English — friendly, natural Indian conversational English",
};

interface AgentPayload {
  id?: string;
  businessName: string;
  industry: string;
  phoneNumber: string;
  primaryLanguage: string;
  voiceName: string;
  greetingText: string;
  instructions: string;
  catalogText: string;
  taskType: string;
}

interface PhoneCallSession {
  sessionId: string;
  direction: "inbound" | "outbound";
  status: "initiating" | "connected" | "ended" | "error";
  callerPhone: string;
  agent: AgentPayload;
  startedAt: number;
  endedAt?: number;
  transcript: Array<{ role: "ai" | "customer"; text: string; timestamp: string }>;
  summary?: string;
  extracted?: {
    customerName: string;
    itemsSummary: string;
    deliveryOrSlot: string;
    estimatedTotal: number;
    notes: string;
    outcome: string;
    hasActionableRequest: boolean;
  } | null;
  error?: string | null;
}

// Default inbound agent if user has not assigned one yet
let activeInboundAgent: AgentPayload = {
  id: "default-supermarket",
  businessName: "Annapoorna Super Market",
  industry: "supermarket",
  phoneNumber: process.env.TWILIO_PHONE_NUMBER || "+91 44 4812 9041",
  primaryLanguage: "ta-IN",
  voiceName: "Kore",
  greetingText:
    "வணக்கம் அண்ணா! அன்னபூர்ணா சூப்பர் மார்க்கெட் பேசுறேன். உங்களுக்கு என்ன வேண்டும்?",
  instructions:
    "Speak in warm, everyday spoken Tamil. When a customer asks for rice or groceries, clarify the variety and quantity, ask if they need anything else, collect their name and delivery address, and read back the complete order with estimated total before confirming.",
  catalogText:
    "Ponni Raw Rice (பொன்னி பச்சரிசி) - ₹68/kg\nPonni Boiled Rice (பொன்னி புழுங்கல் அரிசி) - ₹64/kg\nSona Masoori Rice (சோனா மசூரி) - ₹74/kg\nToor Dal (துவரம் பருப்பு) - ₹168/kg\nCold-Pressed Gingelly Oil (செக்கு நல்லெண்ணெய்) - ₹420/litre",
  taskType: "order",
};

const phoneSessions = new Map<string, PhoneCallSession>();

function pruneOldSessions() {
  if (phoneSessions.size <= 30) return;
  const entries = [...phoneSessions.values()].sort((a, b) => a.startedAt - b.startedAt);
  for (const old of entries.slice(0, phoneSessions.size - 30)) {
    phoneSessions.delete(old.sessionId);
  }
}

function serializeSession(s: PhoneCallSession) {
  const endMs = s.endedAt || Date.now();
  return {
    sessionId: s.sessionId,
    direction: s.direction,
    status: s.status,
    callerPhone: s.callerPhone,
    businessName: s.agent.businessName,
    agentId: s.agent.id || "",
    agentPhoneNumber: s.agent.phoneNumber,
    language: s.agent.primaryLanguage,
    taskType: s.agent.taskType,
    durationSeconds: Math.max(0, Math.round((endMs - s.startedAt) / 1000)),
    transcript: s.transcript,
    summary: s.summary,
    extracted: s.extracted,
    error: s.error,
  };
}

function getPublicBaseUrl(req: express.Request): string {
  const envUrl = (process.env.APP_URL || "").trim();
  if (envUrl && envUrl !== "MY_APP_URL" && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, "");
  }
  const forwardedProto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim();
  const proto = forwardedProto || req.protocol || "https";
  const host = (req.headers["x-forwarded-host"] as string)?.split(",")[0]?.trim() || req.headers.host;
  return `${proto}://${host}`;
}

function buildVoiceAgentSystemPrompt(agent: AgentPayload): string {
  const langLabel = LANGUAGE_LABELS[agent.primaryLanguage] || "Tamil (தமிழ்)";
  return [
    `You are the live AI telephone voice assistant answering incoming phone calls for "${agent.businessName}" (Industry: ${agent.industry}, Dedicated Line: ${agent.phoneNumber}).`,
    `Primary Language: ${langLabel}.`,
    `Opening Greeting: "${agent.greetingText}".`,
    `Core Task: ${agent.taskType.replace("_", " ")}.`,
    `Business Instructions & Policies:\n${agent.instructions}`,
    agent.catalogText
      ? `Products / Services / Catalog & Pricing:\n${agent.catalogText}`
      : "",
    `Telephone Conversation Rules:`,
    `1. Speak naturally like a warm, helpful local shopkeeper or front-desk receptionist on a normal phone call—NEVER sound like a button-press IVR menu ("Press 1 for...").`,
    `2. Always respond in the customer's language (defaulting to ${langLabel}). If the customer speaks Tamil, answer in natural spoken Tamil (using respectful terms like "அண்ணா" or "அக்கா" / "சார்" / "மேடம்" naturally where appropriate). If they switch to English, Hindi, Telugu, Kannada, or Malayalam, adapt seamlessly.`,
    `3. Keep each spoken turn concise (1–3 short sentences) just like a real phone call. Ask one clarifying question at a time (e.g., if they ask for 10 kg rice, ask which variety like Ponni or Sona Masoori).`,
    `4. Collect all needed details naturally before confirming: specific items/services & quantities, customer name, delivery address or appointment slot/time, and read back the order/booking clearly for confirmation.`,
    `5. Use only catalog prices when estimating totals; if an item price is not listed, acknowledge it politely without making up wild numbers.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function sanitizeVoiceName(voiceName?: string): string {
  const allowed = ["Kore", "Zephyr", "Puck", "Charon", "Fenrir"];
  return voiceName && allowed.includes(voiceName) ? voiceName : "Kore";
}

async function synthesizeSpeechWav(
  text: string,
  voiceName: string,
  languageCode: string
): Promise<string | null> {
  if (!text.trim()) return null;
  const langLabel = LANGUAGE_LABELS[languageCode] || "Tamil";
  const response = await ttsAi.models.generateContent({
    model: "gemini-3.8-flash-lite-tts",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: text.trim(),
            speechMetadata: {
              style: `Warm, polite, natural Indian telephone assistant speaking fluently in ${langLabel}. Conversational pacing, clear pronunciation.`,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: sanitizeVoiceName(voiceName),
          },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  return base64Audio || null;
}

async function extractStructuredCallData(agent: AgentPayload, transcriptText: string) {
  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: `Business: ${agent.businessName} (${agent.industry}, task: ${agent.taskType})\nCatalog:\n${agent.catalogText}\n\nPhone Call Transcript:\n${transcriptText}\n\nExtract the structured customer order/booking/enquiry details cleanly in JSON.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          customerName: { type: Type.STRING },
          itemsSummary: { type: Type.STRING },
          deliveryOrSlot: { type: Type.STRING },
          estimatedTotal: { type: Type.NUMBER },
          notes: { type: Type.STRING },
          outcome: {
            type: Type.STRING,
            description:
              "One of: order_placed, appointment_booked, enquiry_answered, incomplete",
          },
          hasActionableRequest: { type: Type.BOOLEAN },
        },
        required: [
          "summary",
          "customerName",
          "itemsSummary",
          "deliveryOrSlot",
          "estimatedTotal",
          "notes",
          "outcome",
          "hasActionableRequest",
        ],
      },
    },
  });
  return JSON.parse((response.text ?? "{}").trim());
}

function appendSessionTranscript(
  session: PhoneCallSession,
  role: "ai" | "customer",
  text: string
) {
  const clean = text.trim();
  if (!clean) return;
  const nowTime = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const last = session.transcript[session.transcript.length - 1];
  if (last && last.role === role) {
    last.text = last.text.endsWith(clean)
      ? last.text
      : `${last.text} ${clean}`.replace(/\s+/g, " ").trim();
  } else {
    session.transcript.push({ role, text: clean, timestamp: nowTime });
  }
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "12mb" }));
  app.use(express.urlencoded({ extended: false }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Telephony readiness status
  app.get("/api/telephony/status", (req, res) => {
    const hasAccountSid = Boolean(process.env.TWILIO_ACCOUNT_SID?.trim());
    const hasAuthToken = Boolean(process.env.TWILIO_AUTH_TOKEN?.trim());
    const hasPhoneNumber = Boolean(process.env.TWILIO_PHONE_NUMBER?.trim());
    const baseUrl = getPublicBaseUrl(req);
    res.json({
      twilioConfigured: hasAccountSid && hasAuthToken && hasPhoneNumber,
      hasAccountSid,
      hasAuthToken,
      hasPhoneNumber,
      twilioPhoneNumber: hasPhoneNumber ? process.env.TWILIO_PHONE_NUMBER!.trim() : null,
      webhookUrl: `${baseUrl}/api/twilio/incoming`,
      activeInboundBusiness: activeInboundAgent.businessName,
      activeInboundLanguage: activeInboundAgent.primaryLanguage,
    });
  });

  // Update which VoiceAgent answers incoming calls on the Twilio number
  app.post("/api/telephony/active-agent", (req, res) => {
    const { agent } = req.body as { agent?: AgentPayload };
    if (!agent || !agent.businessName) {
      res.status(400).json({ error: "Valid voice agent payload is required." });
      return;
    }
    activeInboundAgent = agent;
    res.json({
      ok: true,
      activeInboundBusiness: activeInboundAgent.businessName,
    });
  });

  // Twilio Inbound Voice Webhook (paste this URL in Twilio Console -> A call comes in -> Webhook HTTP POST)
  app.post("/api/twilio/incoming", (req, res) => {
    const callerPhone = String(req.body?.From || "Unknown Caller");
    const sessionId = crypto.randomBytes(10).toString("hex");
    const session: PhoneCallSession = {
      sessionId,
      direction: "inbound",
      status: "initiating",
      callerPhone,
      agent: { ...activeInboundAgent },
      startedAt: Date.now(),
      transcript: [],
      extracted: undefined,
    };
    phoneSessions.set(sessionId, session);
    pruneOldSessions();

    const baseUrl = getPublicBaseUrl(req);
    const wsUrl = baseUrl.replace(/^http/i, "ws") + "/ws/twilio-stream";

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${wsUrl}">
      <Parameter name="sessionId" value="${sessionId}" />
    </Stream>
  </Connect>
</Response>`;

    res.type("text/xml").send(twiml);
  });

  // TwiML endpoint for outbound "Call My Phone" test calls
  app.post("/api/twilio/twiml/:sessionId", (req, res) => {
    const sessionId = String(req.params.sessionId || "").replace(/[^a-zA-Z0-9]/g, "");
    const baseUrl = getPublicBaseUrl(req);
    const wsUrl = baseUrl.replace(/^http/i, "ws") + "/ws/twilio-stream";

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${wsUrl}">
      <Parameter name="sessionId" value="${sessionId}" />
    </Stream>
  </Connect>
</Response>`;

    res.type("text/xml").send(twiml);
  });

  // Outbound "Call My Real Mobile Phone" via Twilio REST API
  app.post("/api/twilio/call-me", async (req, res) => {
    try {
      const accountSid = (process.env.TWILIO_ACCOUNT_SID || "").trim();
      const authToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
      const fromNumber = (process.env.TWILIO_PHONE_NUMBER || "").trim();

      if (!accountSid || !authToken || !fromNumber) {
        res.status(400).json({
          error:
            "Missing Twilio secrets. Please set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in AI Studio Settings > Secrets.",
        });
        return;
      }

      const { toPhone, agent } = req.body as {
        toPhone?: string;
        agent?: AgentPayload;
      };

      const cleanedTo = (toPhone || "").replace(/\s+/g, "").trim();
      if (!/^\+[0-9]{10,15}$/.test(cleanedTo)) {
        res.status(400).json({
          error: "Enter a valid phone number in E.164 format (e.g. +919840012345).",
        });
        return;
      }

      const selectedAgent = agent?.businessName ? agent : activeInboundAgent;
      const sessionId = crypto.randomBytes(10).toString("hex");
      const session: PhoneCallSession = {
        sessionId,
        direction: "outbound",
        status: "initiating",
        callerPhone: cleanedTo,
        agent: { ...selectedAgent },
        startedAt: Date.now(),
        transcript: [],
        extracted: undefined,
      };
      phoneSessions.set(sessionId, session);
      pruneOldSessions();

      const baseUrl = getPublicBaseUrl(req);
      const twimlUrl = `${baseUrl}/api/twilio/twiml/${sessionId}`;

      const form = new URLSearchParams();
      form.set("To", cleanedTo);
      form.set("From", fromNumber);
      form.set("Url", twimlUrl);

      const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
      const twilioRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Calls.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${authHeader}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );

      const twilioJson = (await twilioRes.json()) as {
        sid?: string;
        message?: string;
        code?: number;
      };

      if (!twilioRes.ok) {
        session.status = "error";
        session.error = twilioJson.message || "Twilio rejected the outbound call.";
        res.status(twilioRes.status).json({
          error: twilioJson.message || "Twilio could not place the call.",
          code: twilioJson.code,
        });
        return;
      }

      res.json({
        sessionId,
        callSid: twilioJson.sid,
        status: "initiating",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to place Twilio call.";
      console.error("Twilio outbound call error:", err);
      res.status(500).json({ error: msg });
    }
  });

  // Poll recent & single Twilio call sessions
  app.get("/api/twilio/sessions", (_req, res) => {
    const sessions = [...phoneSessions.values()]
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 15)
      .map(serializeSession);
    res.json({ sessions });
  });

  app.get("/api/twilio/sessions/:sessionId", (req, res) => {
    const sess = phoneSessions.get(req.params.sessionId);
    if (!sess) {
      res.status(404).json({ error: "Call session not found." });
      return;
    }
    res.json(serializeSession(sess));
  });

  // Generate opening greeting audio for interactive simulator call
  app.post("/api/voice/greeting", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "Gemini API key is not configured on the server." });
        return;
      }
      const { text, voiceName, language } = req.body as {
        text?: string;
        voiceName?: string;
        language?: string;
      };
      if (!text || typeof text !== "string") {
        res.status(400).json({ error: "Greeting text is required." });
        return;
      }

      const audioBase64 = await synthesizeSpeechWav(
        text.slice(0, 400),
        sanitizeVoiceName(voiceName),
        language || "ta-IN"
      );

      res.json({ audioBase64, mimeType: "audio/wav" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to synthesize greeting audio.";
      console.error("Greeting TTS error:", err);
      res.status(500).json({ error: msg });
    }
  });

  // Interactive Voice Call Turn: Gemini 4 Hydrogen dialogue + live structured extraction + Gemini 3.8 TTS WAV
  app.post("/api/voice/turn", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "Gemini API key is not configured on the server." });
        return;
      }
      const { agent, history, userMessage, speakAudio = true } = req.body as {
        agent: AgentPayload;
        history: Array<{ role: "ai" | "customer"; text: string }>;
        userMessage: string;
        speakAudio?: boolean;
      };

      if (!agent || !userMessage?.trim()) {
        res.status(400).json({ error: "Agent configuration and customer message are required." });
        return;
      }

      const transcriptContext = (history || [])
        .map((m) => `${m.role === "ai" ? "AI Agent" : "Customer"}: ${m.text}`)
        .join("\n");

      const prompt = [
        "Here is the phone conversation so far:",
        transcriptContext || "(Call just started)",
        `Customer just said: "${userMessage.trim()}"`,
        "Respond naturally as the AI telephone agent in the customer's regional language, and simultaneously update the structured business capture object with every detail gathered so far.",
      ].join("\n\n");

      const dialogueResponse = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: buildVoiceAgentSystemPrompt(agent),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              replyText: {
                type: Type.STRING,
                description:
                  "The exact short, natural spoken response in the customer's regional language (e.g., Tamil script for Tamil calls). 1-3 sentences max.",
              },
              englishTranslation: {
                type: Type.STRING,
                description:
                  "Clear English translation of replyText so business staff can monitor the call.",
              },
              detectedLanguage: {
                type: Type.STRING,
                description:
                  "One of: ta-IN, ta-en, hi-IN, te-IN, kn-IN, ml-IN, en-IN",
              },
              summary: {
                type: Type.STRING,
                description: "One-line English summary of the entire call so far.",
              },
              extracted: {
                type: Type.OBJECT,
                properties: {
                  customerName: {
                    type: Type.STRING,
                    description: "Customer name if mentioned, else empty string.",
                  },
                  itemsSummary: {
                    type: Type.STRING,
                    description:
                      "Concise comma-separated summary of items/quantities/services requested so far (e.g. '10 kg Ponni Rice (₹680)'). Empty if none yet.",
                  },
                  deliveryOrSlot: {
                    type: Type.STRING,
                    description:
                      "Delivery address, pickup note, or appointment date/time slot if mentioned, else empty string.",
                  },
                  estimatedTotal: {
                    type: Type.NUMBER,
                    description:
                      "Estimated total price in INR calculated from the catalog, or 0 if not applicable/unknown.",
                  },
                  notes: {
                    type: Type.STRING,
                    description: "Special preferences or extra customer notes.",
                  },
                  isConfirmed: {
                    type: Type.BOOLEAN,
                    description:
                      "True once the customer has confirmed the final order, booking, or appointment.",
                  },
                  outcome: {
                    type: Type.STRING,
                    description:
                      "One of: order_placed, appointment_booked, enquiry_answered, incomplete",
                  },
                },
                required: [
                  "customerName",
                  "itemsSummary",
                  "deliveryOrSlot",
                  "estimatedTotal",
                  "notes",
                  "isConfirmed",
                  "outcome",
                ],
              },
            },
            required: [
              "replyText",
              "englishTranslation",
              "detectedLanguage",
              "summary",
              "extracted",
            ],
          },
        },
      });

      const rawJson = (dialogueResponse.text ?? "{}").trim();
      const parsed = JSON.parse(rawJson);

      let audioBase64: string | null = null;
      let ttsWarning: string | null = null;

      if (speakAudio && parsed.replyText) {
        try {
          audioBase64 = await synthesizeSpeechWav(
            parsed.replyText,
            sanitizeVoiceName(agent.voiceName),
            parsed.detectedLanguage || agent.primaryLanguage
          );
        } catch (ttsErr) {
          console.error("Turn TTS fallback warning:", ttsErr);
          ttsWarning = "Voice audio could not be generated for this turn.";
        }
      }

      res.json({
        ...parsed,
        audioBase64,
        mimeType: audioBase64 ? "audio/wav" : null,
        ttsWarning,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to process voice turn.";
      console.error("Voice turn error:", err);
      res.status(500).json({ error: msg });
    }
  });

  // Push-to-talk audio transcription using Gemini 3.5 Transcribe
  app.post("/api/voice/transcribe", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "Gemini API key is not configured on the server." });
        return;
      }
      const { audioBase64, mimeType, language } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        language?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: "Audio payload is required." });
        return;
      }
      const langLabel = LANGUAGE_LABELS[language || "ta-IN"] || "Tamil";
      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/webm",
                data: audioBase64,
              },
            },
            {
              text: `Transcribe this customer phone call utterance accurately in its spoken language (likely ${langLabel}). Return only the clean spoken transcript text without timestamps or speaker labels.`,
            },
          ],
        },
      });

      res.json({ transcript: (response.text || "").trim() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to transcribe audio.";
      console.error("Transcribe error:", err);
      res.status(500).json({ error: msg });
    }
  });

  // Extract structured order/booking summary from a Live Voice Call transcript
  app.post("/api/voice/extract", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "Gemini API key is not configured on the server." });
        return;
      }
      const { agent, transcriptText } = req.body as {
        agent: AgentPayload;
        transcriptText: string;
      };
      if (!agent || !transcriptText?.trim()) {
        res.status(400).json({ error: "Agent and transcript text are required." });
        return;
      }

      const data = await extractStructuredCallData(agent, transcriptText);
      res.json(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to extract call summary.";
      console.error("Extract error:", err);
      res.status(500).json({ error: msg });
    }
  });

  const server = http.createServer(app);

  // Two WebSocket servers with noServer: true so upgrades route cleanly by path
  const liveWss = new WebSocketServer({ noServer: true });
  const twilioWss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const pathname = new URL(request.url || "/", "http://localhost").pathname;
    if (pathname === "/ws/live-call") {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit("connection", ws, request);
      });
    } else if (pathname === "/ws/twilio-stream") {
      twilioWss.handleUpgrade(request, socket, head, (ws) => {
        twilioWss.emit("connection", ws, request);
      });
    }
  });

  // 1) Browser Live Mic Voice Call WebSocket Bridge (Gemini 4 Live)
  liveWss.on("connection", (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString());

        if (msg.type === "start") {
          if (!process.env.GEMINI_API_KEY) {
            safeSend({ type: "error", message: "Gemini API key is not configured on the server." });
            return;
          }
          const agent = msg.agent as AgentPayload;
          if (!agent) {
            safeSend({ type: "error", message: "Missing voice agent configuration." });
            return;
          }

          const systemInstruction = buildVoiceAgentSystemPrompt(agent);
          liveSession = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: sanitizeVoiceName(agent.voiceName),
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                safeSend({ type: "ready" });
              },
              onmessage: (liveMsg: LiveServerMessage) => {
                const content = liveMsg.serverContent;
                if (!content) return;

                if (content.interrupted) {
                  safeSend({ type: "interrupted" });
                }
                if (content.inputTranscription?.text) {
                  safeSend({
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }
                if (content.outputTranscription?.text) {
                  safeSend({
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }
                if (content.turnComplete) {
                  safeSend({ type: "turnComplete" });
                }
              },
              onerror: (e: unknown) => {
                const message =
                  e instanceof Error ? e.message : "Live voice connection encountered an error.";
                safeSend({ type: "error", message });
              },
              onclose: () => {
                if (!isClosing) {
                  safeSend({ type: "closed" });
                }
              },
            },
          });

          liveSession.sendClientContent({
            turns: [
              {
                role: "user",
                parts: [
                  {
                    text: `An incoming phone call just connected. Answer immediately with your warm greeting: "${agent.greetingText}"`,
                  },
                ],
              },
            ],
            turnComplete: true,
          });
        } else if (msg.type === "audio" && liveSession && typeof msg.data === "string") {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "text" && liveSession && typeof msg.text === "string") {
          liveSession.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        } else if (msg.type === "stop") {
          isClosing = true;
          liveSession?.close();
          liveSession = null;
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Live voice call error.";
        console.error("Live WS error:", err);
        safeSend({ type: "error", message });
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
      liveSession = null;
    });
  });

  // 2) Real Telephone Twilio Media Streams <-> Gemini 4 Live Audio Bridge
  twilioWss.on("connection", (twilioWs: WebSocket) => {
    let streamSid: string | null = null;
    let session: PhoneCallSession | null = null;
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let finalized = false;

    const finalizePhoneSession = async () => {
      if (finalized) return;
      finalized = true;
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
      liveSession = null;

      if (!session) return;
      session.status = "ended";
      session.endedAt = Date.now();

      if (session.transcript.length > 0 && process.env.GEMINI_API_KEY) {
        try {
          const transcriptText = session.transcript
            .map((t) => `${t.role === "ai" ? "AI" : "Customer"}: ${t.text}`)
            .join("\n");
          const extracted = await extractStructuredCallData(session.agent, transcriptText);
          session.summary = extracted.summary || `Phone call with ${session.agent.businessName}`;
          session.extracted = extracted;
        } catch (err) {
          console.error("Post-call Twilio extraction failed:", err);
          session.extracted = null;
        }
      } else {
        session.extracted = null;
      }
    };

    twilioWs.on("message", async (raw) => {
      try {
        const event = JSON.parse(raw.toString());

        if (event.event === "start") {
          streamSid = event.start?.streamSid || null;
          const sidParam = event.start?.customParameters?.sessionId;
          const currentSession: PhoneCallSession =
            (sidParam && phoneSessions.get(sidParam)) || {
              sessionId: crypto.randomBytes(10).toString("hex"),
              direction: "inbound",
              status: "connected",
              callerPhone: "Phone Caller",
              agent: { ...activeInboundAgent },
              startedAt: Date.now(),
              transcript: [],
              extracted: undefined,
            };
          session = currentSession;
          phoneSessions.set(currentSession.sessionId, currentSession);
          currentSession.status = "connected";
          currentSession.startedAt = Date.now();

          if (!process.env.GEMINI_API_KEY) {
            currentSession.status = "error";
            currentSession.error = "GEMINI_API_KEY is missing on server.";
            twilioWs.close();
            return;
          }

          const agent = currentSession.agent;
          liveSession = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: sanitizeVoiceName(agent.voiceName),
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: buildVoiceAgentSystemPrompt(agent),
            },
            callbacks: {
              onmessage: (liveMsg: LiveServerMessage) => {
                const content = liveMsg.serverContent;
                if (!content) return;

                if (content.interrupted && streamSid && twilioWs.readyState === WebSocket.OPEN) {
                  twilioWs.send(JSON.stringify({ event: "clear", streamSid }));
                }

                if (content.inputTranscription?.text && session) {
                  appendSessionTranscript(session, "customer", content.inputTranscription.text);
                }

                if (content.outputTranscription?.text && session) {
                  appendSessionTranscript(session, "ai", content.outputTranscription.text);
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (
                    part.inlineData?.data &&
                    streamSid &&
                    twilioWs.readyState === WebSocket.OPEN
                  ) {
                    const mulawBase64 = geminiPcm24kToTwilioMulaw8k(part.inlineData.data);
                    if (mulawBase64) {
                      twilioWs.send(
                        JSON.stringify({
                          event: "media",
                          streamSid,
                          media: { payload: mulawBase64 },
                        })
                      );
                    }
                  }
                }
              },
              onerror: (e: unknown) => {
                if (session) {
                  session.error =
                    e instanceof Error ? e.message : "Gemini Live phone stream error.";
                }
              },
            },
          });

          // Speak opening business greeting immediately when call connects
          liveSession.sendClientContent({
            turns: [
              {
                role: "user",
                parts: [
                  {
                    text: `The telephone call just connected. Greet the caller warmly right now using your greeting: "${agent.greetingText}"`,
                  },
                ],
              },
            ],
            turnComplete: true,
          });
        } else if (event.event === "media" && liveSession && event.media?.payload) {
          const pcm16kBase64 = twilioMulaw8kToGeminiPcm16k(event.media.payload);
          if (pcm16kBase64) {
            liveSession.sendRealtimeInput({
              audio: { data: pcm16kBase64, mimeType: "audio/pcm;rate=16000" },
            });
          }
        } else if (event.event === "stop") {
          await finalizePhoneSession();
        }
      } catch (err) {
        console.error("Twilio Media Stream error:", err);
      }
    });

    twilioWs.on("close", () => {
      void finalizePhoneSession();
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`KuralLine server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start KuralLine server:", err);
  process.exit(1);
});
