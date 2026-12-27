import { excerptCard, withLastTitle, excerptChoices, excerptHook, hasClearTitle, originalSentences } from "./wikipedia-excerpts";
import { performanceFetch, recordPerformance } from "./performance-diagnostics";
import { ValidationDiagnostics, type ValidationDiagnostic } from "./validation-diagnostics";
import { nextOutputCapacity } from "./output-capacity";
import { articleForTopic, matchingArticle } from "./topic-lookup";
import { relevanceTo } from "./relevance";
import { closestSentence, linkWords } from "./source-spotlight";
import { articleFromSite, originalArticle, otherSites, sourceSite } from "./card-sources";
import { buildPrompt, buildLearningPrompt, buildFactCardPrompt, buildSearchInterpretationPrompt } from "./prompts";
import { validateTopicPlan, type TopicQueryPlan } from "./topic-suggestions";
import type { AnswerPresentation, AnswerStructure, CardGlossaryEntry, Difficulty, FactCard, FeedSettings, GeminiAccessIssue, GeminiModelCheck, GeminiModelOutcome, GeminiStatus, LearningMessage, QuestionInstructionPreference, ResolvedAnswerStructure, SavedCardGlossary, WikipediaSource } from "./types";
import type { LearningProfile } from "./types";
import { DIFFICULTY_LABELS, getTopicLearningProfile, normalizeDifficulty } from "./recommendations";
import { resolveWikipediaArticle, resolveWikipediaSources, wikipediaBusyError, wikipediaEvidenceLink, type ResolvedWikipediaSource } from "./wikipedia";
import { topicPassages, selectEvidence, validateDraft, normalizeSentenceLength, rememberFact, normalizedText, factAvoidKeys, type FactAvoidKey, type FactMemory, type GroundedDraft } from "./fact-quality";
import { FactNoveltyIndex, hashFactKey, PriorFactClaimSelector, type FactNoveltySignature, type NoveltyInput } from "./fact-novelty";
import type { YouTubeSearchCandidate } from "./youtube";
import { canonicalRequestIdentity, reusableStructuredValue, requestCacheKey, SessionCache, type RequestIdentity } from "./session-cache";
import { parseStructuredResponse, stripResponseBom } from "./structured-response";
import { transientRetryDelayMs } from "./retry-timing";
import { ImmutableSchemaCache } from "./immutable-schema-cache";
import { createSavedFollowUpQuestions } from "./card-follow-ups";
import { cardGlossaryFingerprint, normalizeCardGlossary } from "./card-glossary";
import { createSavedCardChronology } from "./card-chronology";
import { createSavedCardLocations } from "./card-locations";
import { factAngleDefinition, normalizeFactAngle, type FactAngle } from "./fact-angle";
import { ANSWER_STRUCTURE_POLICY_VERSION, QUESTION_INSTRUCTION_POLICY_VERSION, isAnswerStructure, isQuestionInstructionPreference, normalizeAnswerResponse, resolveQuestionInstructions } from "./answer-structure";

const GEMINI_API_ROOT = "https://generativelanguage.googleapis.com/v1beta";
const MODEL_CHECK_TIMEOUT_MS = 7_000;
const GENERATION_TIMEOUT_MS = 45_000;
const MODEL_COOLDOWN_MS = 45_000;
export const DEFAULT_CARD_GENERATION_COUNT = 7;
const MAX_CONCURRENT_GEMINI_REQUESTS = 1;
const CARD_SOURCE_TIMEOUT_MS = 12_000;
/** Other websites are a bonus, so a slow one shouldn't hold up the card. */
const OTHER_SITE_TIMEOUT_MS = 5_000;
/** After a timeout, cards start with Wikipedia for a while, so a slow website holds up one card and not every second one. */
const OTHER_SITE_REST_MS = 60_000;
let otherSitesRestUntil = 0;
/** The score an excerpt from another website needs when Wikipedia could provide one instead. About three in four opening cards from Wikipedia reach it. */
const GOOD_EXCERPT_SCORE = 2;
/** How long the feed waits for Gemini before a Wikipedia card takes the turn. */
export const CARD_PATIENCE_MS = 4_000;
// Flash usually needs a few seconds for a card. After this long it has stalled.
const CARD_TIME_LIMIT_MS = 8_500;
// A stalled request may still count toward the free quota, so another model needs a fair chance to finish.
const MIN_ATTEMPT_MS = 3_000;
// After a stall, cards come from Wikipedia. Each further stall doubles the pause.
const CARD_PAUSE_MS = 20_000;
const MAX_BACKOFF_MS = 15 * 60_000;
const DAILY_QUOTA_RETRY_MS = 60 * 60_000;
const GEMINI_RESPONSE_MIN_BYTES = 512 * 1024;
const GEMINI_RESPONSE_FIXED_MARGIN_BYTES = 256 * 1024;
const GEMINI_RESPONSE_BYTES_PER_TOKEN = 64;
const GEMINI_RESPONSE_MAX_BYTES = 8 * 1024 * 1024;
const responseSchemaCache = new ImmutableSchemaCache(16);
export const REQUIRED_WORKING_MODELS = 1;
const GEMINI_CONNECTION_REQUIRED = "Connect Gemini in Settings and verify that at least one model can generate.";

// Stable models with a free tier, in the order they are tried. Each has its own
// free quota, so a limit on one still leaves the others. Flash-Lite allows the most.
export const ALLOWED_GEMINI_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
] as const;

type GroundedFact = { status?: "grounded" | "needs_evidence" | "duplicate" | "angle_unavailable"; title?: string; hook?: string; claim?: string; sentences?: string[]; followUpQuestions?: unknown; chronology?: unknown; locations?: unknown };
type GroundingEvidence = { sourceIndex: number; quote: string; section: string };

type ModelPool = {
  cacheScope: string;
  models: string[];
  checks: Map<string, GeminiModelCheck>;
  cooldowns: Map<string, number>;
  transientFailureCounts: Map<string, number>;
  projectQuotaCooldownUntil: number;
  /** Cards skip Gemini until this time and use Wikipedia excerpts right away. */
  cardsPausedUntil: number;
  cardStalls: number;
  /** The passage Gemini is writing about now. Other cards leave it, and Gemini, alone until it finishes. */
  cardPassage?: string;
  /** Passages that gave no usable card, by angle. Sending one again would waste a request. */
  spentPassages: Set<string>;
  rejected: boolean;
  inFlight: Set<string>;
  inFlightResolved: Set<string>;
  requestQueue: QueuedRequest[];
  queueRunning: boolean;
  queueOrder: number;
  structuredCache: SessionCache<StructuredResult>;
  structuredFlights: Map<string, StructuredFlight>;
  ready: boolean;
};

type QueuedRequest = {
  priority: number;
  queuedAt: number;
  order: number;
  signal?: AbortSignal;
  operation: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  started: boolean;
  onAbort?: () => void;
};

type StructuredResult = { value: unknown; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] };
type StructuredFlight = { controller: AbortController; subscribers: Set<symbol>; promise: Promise<StructuredResult>; settled: boolean };

type GeminiTextResponse = {
  candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
  modelVersion?: string;
};

type CardAssignment = Readonly<{ index: number; path: readonly string[]; target: Difficulty }>;

export type GeminiProgressEvent =
  | { type: "model"; outcome: GeminiModelOutcome }
  | { type: "status"; status: GeminiStatus };

export type GeneratedCard = {
  card: FactCard;
  modelOutcomes: GeminiModelOutcome[];
  validationDiagnostics: ValidationDiagnostic[];
};

class GeminiFailure extends Error {
  validationDiagnostics: ValidationDiagnostic[] = [];
  status?: number;
  retryAfterMs?: number;
  retryable: boolean;
  outcomes: GeminiModelOutcome[];
  quotaScope?: "model" | "project" | "unknown";

  constructor(message: string, status?: number, outcomes: GeminiModelOutcome[] = [], retryAfterMs?: number, retryable = true, quotaScope?: "model" | "project" | "unknown", readonly accessIssue?: GeminiAccessIssue) {
    super(message);
    this.name = "GeminiFailure";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.retryable = retryable;
    this.outcomes = outcomes;
    this.quotaScope = quotaScope;
  }
}

const pools = new Map<string, ModelPool>();
const sessionSecrets = new Map<string, string>();
const activePoolKeys = new Map<string, string>();

function randomSessionSecret() {
  const values = new Uint32Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(values);
  else for (let index = 0; index < values.length; index += 1) values[index] = Math.floor(Math.random() * 0xffffffff);
  return Array.from(values, (value) => value.toString(16).padStart(8, "0")).join("");
}

async function credentialFingerprint(secret: string, apiKey: string) {
  const material = new TextEncoder().encode(secret + ":" + apiKey);
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", material);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  }
  let hash = 2166136261;
  Array.from(material).forEach((value) => { hash = Math.imul(hash ^ value, 16777619); });
  return (hash >>> 0).toString(16);
}

async function poolFor(_apiKey: string, sessionId = "default-session") {
  // Keep the model pool isolated to both this browser session and the current
  // credential without storing the credential or using a collision-prone hash.
  const secret = sessionSecrets.get(sessionId) ?? randomSessionSecret();
  sessionSecrets.set(sessionId, secret);
  const key = sessionId + ":" + await credentialFingerprint(secret, _apiKey);
  const previousKey = activePoolKeys.get(sessionId);
  if (previousKey && previousKey !== key) pools.delete(previousKey);
  activePoolKeys.set(sessionId, key);
  const existing = pools.get(key);
  if (existing) return existing;
  const created: ModelPool = {
    cacheScope: key,
    models: [...ALLOWED_GEMINI_MODELS],
    checks: new Map(ALLOWED_GEMINI_MODELS.map((model) => [model, { model, status: "unchecked" as const }])),
    cooldowns: new Map(),
    transientFailureCounts: new Map(),
    projectQuotaCooldownUntil: 0,
    cardsPausedUntil: 0,
    cardStalls: 0,
    spentPassages: new Set(),
    rejected: false,
    inFlight: new Set(),
    inFlightResolved: new Set(),
    requestQueue: [],
    queueRunning: false,
    queueOrder: 0,
    structuredCache: new SessionCache<StructuredResult>(100, 30 * 60 * 1000),
    structuredFlights: new Map(),
    ready: false
  };
  pools.set(key, created);
  return created;
}

function stripJsonFence(value: string) {
  return stripResponseBom(value).replace(/^\u0060\u0060\u0060json\s*/i, "").replace(/^\u0060\u0060\u0060\s*/i, "").replace(/\s*\u0060\u0060\u0060$/i, "").trim();
}

const INVALID_KEY_REASONS = new Set(["API_KEY_INVALID", "API_KEY_EXPIRED", "API_KEY_NOT_FOUND"]);
const RESTRICTED_PROJECT_REASONS = new Set([
  "API_KEY_SERVICE_BLOCKED", "API_KEY_HTTP_REFERRER_BLOCKED", "API_KEY_IP_ADDRESS_BLOCKED",
  "API_KEY_ANDROID_APP_BLOCKED", "API_KEY_IOS_APP_BLOCKED", "API_KEY_UNRESTRICTED",
  "SERVICE_DISABLED", "CONSUMER_INVALID", "BILLING_DISABLED", "FREE_TIER_VERIFICATION_REQUIRED"
]);
const INVALID_KEY_MESSAGES = /\b(?:api key not valid|invalid api key|api key (?:has expired|was reported as leaked|has been revoked))\b/i;
const GEMINI_KEY_REJECTED = "Google rejected this Gemini API key. Check that the key is active in Google AI Studio.";
const GEMINI_PROJECT_RESTRICTED = "Google blocked Gemini API access for this key or project. Check the key’s Generative Language API restrictions and the project’s verification and billing status in Google AI Studio.";
const GEMINI_MODEL_DENIED = "Google denied access to this model.";
const GEMINI_ACCESS_DENIED = "Google denied generation access. Check the key’s API restrictions and the same project’s verification and billing status in Google AI Studio.";

function providerError(status: number, payload: unknown) {
  const error = (payload as { error?: { message?: string; status?: string; details?: Array<{ reason?: string }> } } | null)?.error;
  const reasons = Array.isArray(error?.details) ? error.details.flatMap(detail => typeof detail?.reason === "string" ? [detail.reason] : []) : [];
  const message = typeof error?.message === "string" ? error.message : "";
  let accessIssue: GeminiAccessIssue | undefined;
  if (status === 401 || reasons.some(reason => INVALID_KEY_REASONS.has(reason)) || (status === 400 || status === 403) && INVALID_KEY_MESSAGES.test(message)) accessIssue = "invalid-key";
  else if (reasons.some(reason => RESTRICTED_PROJECT_REASONS.has(reason))) accessIssue = "restricted";
  else if (status === 403) accessIssue = "denied";
  const detail = accessIssue === "invalid-key" ? GEMINI_KEY_REJECTED
    : accessIssue === "restricted" ? GEMINI_PROJECT_RESTRICTED
    : accessIssue === "denied" ? GEMINI_MODEL_DENIED
    : [message, error?.status, reasons.join(", ")].filter(Boolean).join(" · ") || "Gemini returned HTTP " + status + ".";
  return { detail, accessIssue };
}

function retryAfterMs(response: Response, serializedPayload: string) {
  const rawHeader = response.headers.get("retry-after");
  const header = Number(rawHeader);
  if (Number.isFinite(header) && header > 0) return header * 1000;
  if (rawHeader) {
    const date = Date.parse(rawHeader);
    if (Number.isFinite(date) && date > Date.now()) return date - Date.now();
  }
  const match = serializedPayload.match(/retryDelay["']?\s*:\s*["'](\d+(?:\.\d+)?)s/i);
  return match ? Number(match[1]) * 1000 : undefined;
}

/** A used-up daily quota returns at midnight Pacific time. Until then, ask at most once an hour. */
function dailyQuotaRetryMs(serializedPayload: string) {
  if (!/"quotaId"\s*:\s*"[^"]*per[_ -]?day/i.test(serializedPayload)) return undefined;
  const [hour, minute] = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "2-digit", minute: "2-digit" })
    .format(Date.now()).split(":").map(Number);
  return Math.min(DAILY_QUOTA_RETRY_MS, ((24 - hour) * 60 - minute) * 60_000);
}

function quotaScope(status: number, serializedPayload: string): GeminiFailure["quotaScope"] {
  if (status !== 429) return undefined;
  // A Gemini quota ID can contain both PerProject and PerModel. Only
  // switch models when every reported quota violation is model-specific.
  const ids = [...serializedPayload.matchAll(/"quotaId"\s*:\s*"([^"]+)"/gi)].map(match => match[1]);
  if (ids.length) return ids.every(id => /per[_ -]?model/i.test(id)) ? "model" : "project";
  if (/per[_ -]?model/i.test(serializedPayload) && !/project.wide|across all models/i.test(serializedPayload)) return "model";
  if (/per.?day|daily quota|requests? per day|tokens? per day|project.{0,40}quota|quota.{0,40}project/i.test(serializedPayload)) return "project";
  if (/model[_ -]specific|model quota/i.test(serializedPayload)) return "model";
  return "unknown";
}

function isTransient(status?: number, message = "") {
  if (status !== undefined) return status === 408 || status === 409 || status === 429 || status >= 500;
  return /timeout|timed out|network|failed to fetch|malformed|structured|no usable|temporarily|overloaded|wikipedia/i.test(message);
}

function classifyFailure(error: unknown) {
  if (error instanceof GeminiFailure) return error;
  const message = error instanceof Error ? error.message : "Gemini request failed.";
  return new GeminiFailure(message, undefined, [], undefined, isTransient(undefined, message));
}

function terminalAccessStatus(error: GeminiFailure) {
  if (error.accessIssue === "invalid-key" || error.status === 401) return "invalid";
  if (error.accessIssue === "restricted") return "access-denied";
}

function abortError() {
  return new GeminiFailure("Gemini request canceled.", undefined, [], undefined, false);
}

function pumpRequestQueue(pool: ModelPool) {
  if (pool.queueRunning) return;
  pool.queueRunning = true;
  void (async () => {
    while (pool.requestQueue.length) {
      pool.requestQueue.sort((left, right) => left.priority - right.priority || left.order - right.order);
      const task = pool.requestQueue.shift()!;
      task.started = true;
      if (task.onAbort) task.signal?.removeEventListener("abort", task.onAbort);
      if (task.signal?.aborted) {
        task.reject(abortError());
        continue;
      }
      recordPerformance("gemini", "queue_ms", Math.max(0, performance.now() - task.queuedAt));
      try { task.resolve(await task.operation()); }
      catch (error) { task.reject(error); }
    }
    pool.queueRunning = false;
    if (pool.requestQueue.length) pumpRequestQueue(pool);
  })();
}

async function withRequestQueue<T>(pool: ModelPool, signal: AbortSignal | undefined, operation: () => Promise<T>, priority = 0): Promise<T> {
  if (signal?.aborted) throw abortError();
  return new Promise<T>((resolve, reject) => {
    const task: QueuedRequest = {
      priority,
      queuedAt: performance.now(),
      order: pool.queueOrder++,
      signal,
      operation,
      resolve: (value) => resolve(value as T),
      reject,
      started: false
    };
    task.onAbort = () => {
      if (task.started) return;
      const index = pool.requestQueue.indexOf(task);
      if (index >= 0) pool.requestQueue.splice(index, 1);
      reject(abortError());
    };
    signal?.addEventListener("abort", task.onAbort, { once: true });
    pool.requestQueue.push(task);
    pumpRequestQueue(pool);
  });
}

export async function readEventStream(response: Response, onTextChunk?: (text: string) => void, maximumBytes = geminiResponseByteLimit(4096)) {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) {
    try { void response.body?.cancel().catch(() => {}); } catch { /* Response cleanup is best-effort. */ }
    recordPerformance("gemini", "response_bytes_read", 0);
    throw oversizedGeminiResponse(maximumBytes, response.status);
  }
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventData: string[] = [];
  let text = "";
  let resolvedModel: string | undefined;
  let finishReason: string | undefined;
  const flush = () => {
    if (!eventData.length) return;
    const data = eventData.join("\n");
    eventData = [];
    if (!data || data === "[DONE]") return;
    let payload: GeminiTextResponse;
    try { payload = JSON.parse(stripResponseBom(data)) as GeminiTextResponse; }
    catch { throw new GeminiFailure("Gemini returned malformed streamed output.", response.status, [], undefined, true); }
    resolvedModel = payload.modelVersion ?? resolvedModel;
    finishReason = payload.candidates?.[0]?.finishReason ?? finishReason;
    const chunk = payload.candidates?.[0]?.content?.parts?.map(part => part.thought ? "" : part.text ?? "").join("") ?? "";
    if (chunk) {
      text += chunk;
      onTextChunk?.(chunk);
    }
  };
  const consumeLine = (line: string) => {
    const clean = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (!clean) { flush(); return; }
    if (clean.startsWith("data:")) eventData.push(clean.slice(5).replace(/^ /, ""));
  };
  let receivedBytes = 0;
  let reachedEnd = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        reachedEnd = true;
        break;
      }
      if (value.byteLength > maximumBytes - receivedBytes) throw oversizedGeminiResponse(maximumBytes, response.status);
      receivedBytes += value.byteLength;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        consumeLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
    buffer += decoder.decode();
    if (buffer) consumeLine(buffer);
    flush();
    return { text, resolvedModel, finishReason };
  } finally {
    try {
      if (!reachedEnd) {
        // Start cancellation without letting a stalled underlying source pin the reader lock.
        void reader.cancel().catch(() => {});
      }
    } catch {
      // Cleanup is best-effort. Preserve the stream, parsing, or callback error.
    } finally {
      try { reader.releaseLock(); }
      finally { recordPerformance("gemini", "response_bytes_read", receivedBytes); }
    }
  }
}

function geminiResponseByteLimit(maxOutputTokens: number) {
  const tokens = Number.isFinite(maxOutputTokens) ? Math.max(0, Math.floor(maxOutputTokens)) : 4096;
  return Math.min(GEMINI_RESPONSE_MAX_BYTES, Math.max(GEMINI_RESPONSE_MIN_BYTES, GEMINI_RESPONSE_FIXED_MARGIN_BYTES + tokens * GEMINI_RESPONSE_BYTES_PER_TOKEN));
}

function oversizedGeminiResponse(maximumBytes: number, status?: number) {
  return new GeminiFailure(`Gemini response exceeded the ${Math.ceil(maximumBytes / 1024)} KiB safety limit.`, status, [], undefined, true);
}

async function readBoundedResponseText(response: Response, maximumBytes: number) {
  const body = response.body;
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) {
    try { void body?.cancel().catch(() => {}); } catch { /* Response cleanup is best-effort. */ }
    recordPerformance("gemini", "response_bytes_read", 0);
    throw oversizedGeminiResponse(maximumBytes, response.status);
  }
  if (!body) {
    recordPerformance("gemini", "response_bytes_read", 0);
    return "";
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let receivedBytes = 0;
  let reachedEnd = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        reachedEnd = true;
        break;
      }
      if (value.byteLength > maximumBytes - receivedBytes) throw oversizedGeminiResponse(maximumBytes, response.status);
      receivedBytes += value.byteLength;
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    return parts.join("");
  } finally {
    try {
      if (!reachedEnd) void reader.cancel().catch(() => {});
    } catch {
      // Keep the original size, read, or cancellation error.
    } finally {
      try { reader.releaseLock(); }
      finally { recordPerformance("gemini", "response_bytes_read", receivedBytes); }
    }
  }
}

async function fetchResponseText(input: RequestInfo | URL, init: RequestInit, timeoutMs: number, externalSignal?: AbortSignal, onTextChunk?: (text: string) => void, maximumBytes = geminiResponseByteLimit(4096)) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const abortFromCaller = () => controller.abort();
  externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
  try {
    if (externalSignal?.aborted) throw abortError();
    const response = await performanceFetch("gemini", input, { ...init, signal: controller.signal });
    if (onTextChunk && response.ok && response.body) {
      const streamed = await readEventStream(response, onTextChunk, maximumBytes);
      return { response, raw: streamed.text, resolvedModel: streamed.resolvedModel, finishReason: streamed.finishReason, streamed: true };
    }
    const raw = await readBoundedResponseText(response, maximumBytes);
    return { response, raw, resolvedModel: undefined, finishReason: undefined, streamed: false };
  } catch (error) {
    if (externalSignal?.aborted) throw abortError();
    if (timedOut) throw new GeminiFailure("Gemini request timed out after " + Math.round(timeoutMs / 1000) + " seconds.", undefined, [], undefined, true);
    throw classifyFailure(error);
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", abortFromCaller);
  }
}

function serializeModelRequestBody(model: string, prompt: string, responseSchema: Record<string, unknown>, maxOutputTokens: number) {
  // 3.8 Flash does not accept MINIMAL.
  const thinkingConfig = { thinkingLevel: model === "gemini-3.8-flash" ? "LOW" : "MINIMAL" };
  return JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens, thinkingConfig, responseMimeType: "application/json", responseSchema }
  });
}

async function requestModelText(apiKey: string, model: string, prompt: string, responseSchema: Record<string, unknown>, timeoutMs: number, maxOutputTokens: number, signal?: AbortSignal, onTextChunk?: (text: string) => void) {
  const endpoint = GEMINI_API_ROOT + "/models/" + encodeURIComponent(model) + (onTextChunk ? ":streamGenerateContent?alt=sse" : ":generateContent");
  const { response, raw, resolvedModel: streamedModel, finishReason: streamedFinishReason, streamed } = await fetchResponseText(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", accept: onTextChunk ? "text/event-stream" : "application/json", "x-goog-api-key": apiKey },
    body: serializeModelRequestBody(model, prompt, responseSchema, maxOutputTokens)
  }, timeoutMs, signal, onTextChunk, geminiResponseByteLimit(maxOutputTokens));
  if (!response.ok) {
    let payload: unknown = {};
    try { payload = JSON.parse(stripResponseBom(raw)); } catch { /* Keep the HTTP status as the primary signal. */ }
    const { detail, accessIssue } = providerError(response.status, payload);
    const serializedPayload = JSON.stringify(payload);
    const retryAfter = response.status === 429 ? dailyQuotaRetryMs(serializedPayload) : undefined;
    throw new GeminiFailure(detail, response.status, [], retryAfter ?? retryAfterMs(response, serializedPayload), !accessIssue && isTransient(response.status, detail), quotaScope(response.status, serializedPayload), accessIssue);
  }
  if (streamed) {
    return { text: stripJsonFence(raw), resolvedModel: streamedModel, finishReason: streamedFinishReason };
  }
  let payload: unknown = {};
  try {
    payload = JSON.parse(stripResponseBom(raw));
  } catch {
    throw new GeminiFailure("Gemini returned malformed JSON.", response.status, [], undefined, true);
  }
  const typed = payload as GeminiTextResponse;
  const text = typed.candidates?.[0]?.content?.parts?.map(part => part.thought ? "" : part.text ?? "").join("") ?? "";
  return { text: stripJsonFence(text), resolvedModel: typed.modelVersion, finishReason: typed.candidates?.[0]?.finishReason };
}

function availableModels(pool: ModelPool, allowedModels?: readonly string[]) {
  const now = Date.now();
  if (pool.projectQuotaCooldownUntil > now) return [];
  const resolved = new Set<string>();
  return pool.models.filter((model) => {
    if (allowedModels && !allowedModels.includes(model)) return false;
    const status = pool.checks.get(model)?.status;
    if (status === "failed" || status === "checking" || (pool.cooldowns.get(model) ?? 0) > now) return false;
    const version = pool.checks.get(model)?.resolvedModel;
    if (version && resolved.has(version)) return false;
    if (version) resolved.add(version);
    return true;
  });
}

function nextRetryAt(pool: ModelPool, allowedModels?: readonly string[]) {
  const retryTimes = Array.from(pool.cooldowns, ([model, time]) => ({ model, time }))
    .filter(({ model, time }) => time > Date.now() && (!allowedModels || allowedModels.includes(model)))
    .map(({ time }) => time);
  if (pool.projectQuotaCooldownUntil > Date.now()) retryTimes.push(pool.projectQuotaCooldownUntil);
  return retryTimes.length ? Math.min(...retryTimes) : undefined;
}

function retryCandidateModels(pool: ModelPool, allowedModels?: readonly string[]) {
  const resolved = new Set<string>();
  return pool.models.filter(model => {
    if (allowedModels && !allowedModels.includes(model)) return false;
    if (pool.checks.get(model)?.status === "failed") return false;
    const version = pool.checks.get(model)?.resolvedModel;
    if (version && resolved.has(version)) return false;
    if (version) resolved.add(version);
    return true;
  });
}

function reserveModel(pool: ModelPool, model: string) {
  if (pool.inFlight.size >= MAX_CONCURRENT_GEMINI_REQUESTS) return undefined;
  if (pool.inFlight.has(model) || !availableModels(pool, [model]).includes(model)) return undefined;
  const resolvedModel = pool.checks.get(model)?.resolvedModel;
  if (resolvedModel && pool.inFlightResolved.has(resolvedModel)) return undefined;
  pool.inFlight.add(model);
  if (resolvedModel) pool.inFlightResolved.add(resolvedModel);
  return model;
}

function markModelSuccess(pool: ModelPool, model: string, latencyMs: number, resolvedModel?: string) {
  pool.ready = true;
  pool.cooldowns.delete(model);
  pool.transientFailureCounts.delete(model);
  pool.checks.set(model, { model, status: "working", latencyMs, checkedAt: new Date().toISOString(), ...(resolvedModel ? { resolvedModel } : {}) });
}

function releaseModel(pool: ModelPool, model: string) {
  pool.inFlight.delete(model);
  const resolvedModel = pool.checks.get(model)?.resolvedModel;
  if (resolvedModel) pool.inFlightResolved.delete(resolvedModel);
}

function markModelFailure(pool: ModelPool, model: string, error: GeminiFailure) {
  const failureCount = (pool.transientFailureCounts.get(model) ?? 0) + 1;
  if (error.retryable && error.status !== 429) pool.transientFailureCounts.set(model, failureCount);
  const slow = error.status === 503 || /timed out/i.test(error.message);
  const delay = error.status === 429
    ? Math.max(MODEL_COOLDOWN_MS, error.retryAfterMs ?? 0)
    : Math.max(slow ? Math.min(MODEL_COOLDOWN_MS * 2 ** (failureCount - 1), MAX_BACKOFF_MS) : 0,
      transientRetryDelayMs(failureCount, error.retryAfterMs ?? 0));
  const retryAt = error.retryable ? Date.now() + delay : undefined;
  if (retryAt) pool.cooldowns.set(model, retryAt);
  const resolvedModel = pool.checks.get(model)?.resolvedModel;
  pool.checks.set(model, { model, status: error.retryable ? "cooldown" : "failed", checkedAt: new Date().toISOString(), error: error.message, ...(resolvedModel ? { resolvedModel } : {}), ...(retryAt ? { retryAt: new Date(retryAt).toISOString() } : {}) });
  return retryAt;
}

type StructuredRequestOptions = { allowSavedKey?: boolean; /** When the caller stops waiting. No model starts too late to finish. */ deadline?: number; priority?: "interactive" | "background"; models?: readonly string[]; maxOutputTokens?: number; cacheContext?: string; identity?: RequestIdentity; streaming?: boolean; onStreamAttemptStart?: () => void; onStreamText?: (text: string) => void };

async function requestStructured<T>(apiKey: string, sessionId: string, prompt: string, responseSchema: Record<string, unknown>, stage: GeminiModelOutcome["stage"], timeoutMs = GENERATION_TIMEOUT_MS, signal?: AbortSignal, onProgress?: (event: GeminiProgressEvent) => void, options: StructuredRequestOptions = {}): Promise<{ value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] }> {
  const pool = await poolFor(apiKey, sessionId);
  // A user-initiated request can validate a saved key while doing useful work.
  // Limits and outages are temporary. Only a rejected key needs to be connected again.
  const savedKey = (stage === "learning" || options.allowSavedKey) && options.priority !== "background" && !pool.rejected;
  if (!pool.ready && !savedKey) throw new GeminiFailure(GEMINI_CONNECTION_REQUIRED, undefined, [], undefined, false);
  if (signal?.aborted) throw abortError();
  const priority = options.priority === "background" ? 1 : 0;
  if (stage !== "learning") {
    return withRequestQueue(pool, signal, () => runStructuredRequest(pool, apiKey, prompt, responseSchema, stage, timeoutMs, signal ?? new AbortController().signal, onProgress, options), priority) as Promise<{ value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] }>;
  }
  const cacheKey = requestCacheKey(pool.cacheScope, stage, options.models ?? "all", options.maxOutputTokens ?? "default", options.cacheContext ?? "", options.identity ? canonicalRequestIdentity(options.identity) : prompt, responseSchema);
  const cached = pool.structuredCache.get(cacheKey);
  if (cached) return cached as { value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] };
  let flight = pool.structuredFlights.get(cacheKey);
  if (flight?.controller.signal.aborted) { pool.structuredFlights.delete(cacheKey); flight = undefined; }
  if (flight) recordPerformance("gemini", "coalesced");
  if (!flight) {
    const controller = new AbortController();
    const created: StructuredFlight = {
      controller,
      subscribers: new Set(),
      settled: false,
      promise: Promise.resolve({ value: {}, model: "", outcomes: [] })
    };
    created.promise = withRequestQueue(pool, controller.signal, () => runStructuredRequest(pool, apiKey, prompt, responseSchema, stage, timeoutMs, controller.signal, onProgress, options), priority).then((result) => {
      if (controller.signal.aborted) throw abortError();
      if (reusableStructuredValue(result.value, responseSchema)) pool.structuredCache.set(cacheKey, result);
      return result;
    }).finally(() => {
      created.settled = true;
      if (pool.structuredFlights.get(cacheKey) === created) pool.structuredFlights.delete(cacheKey);
    });
    flight = created;
    pool.structuredFlights.set(cacheKey, flight);
  }
  return subscribeToFlight<T>(flight, signal);
}

function subscribeToFlight<T>(flight: StructuredFlight, signal?: AbortSignal): Promise<{ value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] }> {
  const subscriber = Symbol("gemini-request");
  flight.subscribers.add(subscriber);
  return new Promise((resolve, reject) => {
    let finished = false;
    const release = () => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", onAbort);
      flight.subscribers.delete(subscriber);
      if (!flight.settled && flight.subscribers.size === 0) flight.controller.abort();
    };
    const onAbort = () => { release(); reject(abortError()); };
    if (signal?.aborted) { onAbort(); return; }
    signal?.addEventListener("abort", onAbort, { once: true });
    flight.promise.then((result) => {
      if (finished) return;
      release();
      resolve(result as { value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] });
    }, (error) => {
      if (finished) return;
      release();
      reject(error);
    });
  });
}

async function runStructuredRequest<T>(pool: ModelPool, apiKey: string, prompt: string, responseSchema: Record<string, unknown>, stage: GeminiModelOutcome["stage"], timeoutMs: number, signal: AbortSignal, onProgress: ((event: GeminiProgressEvent) => void) | undefined, options: StructuredRequestOptions): Promise<{ value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] }> {
  const outcomes: GeminiModelOutcome[] = [];
  let lastError: GeminiFailure | undefined;
  let deniedError: GeminiFailure | undefined;
  const modelsAtStart = availableModels(pool, options.models);
  const retryAt = nextRetryAt(pool, options.models);
  const candidates = retryCandidateModels(pool, options.models);
  if (!candidates.length) {
    onProgress?.({ type: "status", status: "unavailable" });
    throw new GeminiFailure("No available Gemini models remain. Reconnect in Settings to check model availability again.", undefined, outcomes, undefined, false);
  }
  if (!modelsAtStart.length) {
    const error = new GeminiFailure("All available Gemini models are cooling down. Retry after the displayed retry time.", undefined, outcomes, retryAt ? Math.max(0, retryAt - Date.now()) : undefined, true);
    onProgress?.({ type: "status", status: retryAt ? "rate-limited" : "unavailable" });
    throw error;
  }
  let outputCapacity = nextOutputCapacity(options.maxOutputTokens ?? (stage === "candidate" ? 4096 : stage === "grounding" ? 16_384 : 2048));
  // Never sleep or cycle through the same models. An unavailable or rate-limited
  // model answers at once, so move on. Spend at most one fallback on slow failures.
  let transientFailures = 0;
  for (const target of modelsAtStart) {
    if (signal.aborted) throw abortError();
    const timeLeft = options.deadline ? options.deadline - Date.now() : timeoutMs;
    if (outcomes.length && timeLeft < Math.min(MIN_ATTEMPT_MS, timeoutMs)) break;
    if (transientFailures >= 2 || options.priority === "background" && outcomes.length >= 2) break;
    const model = reserveModel(pool, target);
    if (!model) continue;
    if (outcomes.length) recordPerformance("gemini", "retries");
    const started = Date.now();
    const maxOutputTokens = outputCapacity;
    let finishReason: string | undefined;
    try {
      if (options.streaming) options.onStreamAttemptStart?.();
      const result = await requestModelText(apiKey, model, prompt, responseSchema, Math.min(timeoutMs, Math.max(1, timeLeft)), maxOutputTokens, signal, options.streaming ? options.onStreamText : undefined);
      finishReason = result.finishReason ?? "UNKNOWN";
      outputCapacity = nextOutputCapacity(maxOutputTokens, finishReason);
      let value: T;
      try { value = parseStructuredResponse(result.text, responseSchema) as T; }
      catch { throw new GeminiFailure(finishReason === "MAX_TOKENS" ? "Gemini reached its output limit before a complete item arrived." : "Gemini returned malformed structured output.", undefined, [], undefined, true); }
      if (!value || typeof value !== "object") throw new GeminiFailure("Gemini returned malformed structured output.", undefined, [], undefined, true);
      const outcome: GeminiModelOutcome = { model, resolvedModel: result.resolvedModel, finishReason, outputLimitReached: finishReason === "MAX_TOKENS", maxOutputTokens, stage, status: "success", latencyMs: Date.now() - started };
      markModelSuccess(pool, model, outcome.latencyMs ?? 0, result.resolvedModel);
      outcomes.push(outcome);
      onProgress?.({ type: "model", outcome });
      onProgress?.({ type: "status", status: "connected" });
      releaseModel(pool, model);
      return { value, model, resolvedModel: result.resolvedModel, outcomes };
    } catch (rawError) {
      releaseModel(pool, model);
      if (signal.aborted) throw abortError();
      const error = classifyFailure(rawError);
      if (error.retryable && !(error.status === 429 && error.quotaScope === "model")) transientFailures++;
      const modelRetryAt = markModelFailure(pool, model, error);
      const outcome: GeminiModelOutcome = { model, ...(finishReason ? { finishReason, outputLimitReached: finishReason === "MAX_TOKENS", maxOutputTokens } : {}), stage, status: error.retryable ? "cooldown" : "failed", latencyMs: Date.now() - started, error: error.message, ...(modelRetryAt ? { retryAt: new Date(modelRetryAt).toISOString() } : {}) };
      outcomes.push(outcome);
      onProgress?.({ type: "model", outcome });
      const accessStatus = terminalAccessStatus(error);
      if (accessStatus) {
        pool.ready = false;
        pool.rejected = true;
        onProgress?.({ type: "status", status: accessStatus });
        throw new GeminiFailure(error.message, error.status, outcomes, undefined, false, undefined, error.accessIssue);
      }
      if (error.status === 429 && error.quotaScope !== "model") {
        pool.projectQuotaCooldownUntil = Date.now() + Math.max(MODEL_COOLDOWN_MS, error.retryAfterMs ?? 0);
        onProgress?.({ type: "status", status: "rate-limited" });
        throw new GeminiFailure(error.quotaScope === "project" ? "Gemini reports a project-wide quota limit. Retry after the displayed cooldown." : error.message, error.status, outcomes, error.retryAfterMs, true, error.quotaScope);
      }
      if (!error.retryable && error.status !== 404 && error.status !== 403) {
        onProgress?.({ type: "status", status: "unavailable" });
        throw new GeminiFailure(error.message, error.status, outcomes, error.retryAfterMs, false);
      }
      lastError = new GeminiFailure(error.message, error.status, outcomes, error.retryAfterMs, error.retryable, error.quotaScope);
      if (error.status === 403) deniedError = error;
    }
  }
  if (signal.aborted) throw abortError();
  if (deniedError && outcomes.every(outcome => outcome.status === "failed")) {
    if (!options.models) {
      pool.ready = false;
      pool.rejected = true;
      onProgress?.({ type: "status", status: "access-denied" });
    }
    throw new GeminiFailure(GEMINI_ACCESS_DENIED, 403, outcomes, undefined, false, undefined, "denied");
  }
  const allOutcomesCooldown = outcomes.length > 0 && outcomes.every((outcome) => outcome.status === "cooldown");
  const finalStatus: GeminiStatus = lastError?.status === 429 ? "rate-limited" : "unavailable";
  onProgress?.({ type: "status", status: finalStatus });
  if (!outcomes.length && retryAt) throw new GeminiFailure("All available Gemini models are cooling down. Retry after the displayed retry time.", undefined, outcomes, Math.max(0, retryAt - Date.now()), true);
  throw new GeminiFailure("Gemini could not finish this request. " + (lastError?.message ?? "Retry after checking the model status in Settings."), lastError?.status, outcomes, lastError?.retryAfterMs, allOutcomesCooldown, lastError?.quotaScope);
}

export function describeGeminiError(error: unknown) {
  const failure = classifyFailure(error);
  const accessStatus = terminalAccessStatus(failure);
  if (accessStatus === "invalid") return GEMINI_KEY_REJECTED;
  if (accessStatus === "access-denied") return GEMINI_PROJECT_RESTRICTED;
  if (failure.status === 403) return GEMINI_ACCESS_DENIED;
  if (failure.status === 429 || /quota|rate.?limit|resource exhausted/i.test(failure.message)) return "Gemini is rate-limited or out of quota. Retry after the cooldown.";
  if (failure.status === 404 || /not found|unsupported model/i.test(failure.message)) return "This requested Gemini model is unavailable for the key. It was skipped without using an unrequested model.";
  if (/no eligible|connect gemini in settings/i.test(failure.message)) return GEMINI_CONNECTION_REQUIRED;
  if (/timed out|timeout/i.test(failure.message)) return "Gemini timed out. Retry to continue from this card.";
  if (/Wikipedia/i.test(failure.message)) return failure.message;
  if (/malformed|structured/i.test(failure.message)) return "Gemini returned incomplete data. Retry to continue from this card.";
  return "Gemini could not complete this request. Check the key in Settings and retry.";
}

export function geminiFailureDetails(error: unknown): { status?: GeminiStatus; outcomes: GeminiModelOutcome[] } {
  if (!(error instanceof GeminiFailure)) return { outcomes: [] };
  if (error.outcomes.some((outcome) => outcome.status === "success")) return { status: "connected", outcomes: error.outcomes };
  if (!error.outcomes.length && error.status !== 401 && error.status !== 403 && error.status !== 429 && !error.retryAfterMs) return { outcomes: [] };
  const status: GeminiStatus = terminalAccessStatus(error) ?? (error.status === 403
    ? "access-denied"
    : error.status === 429 || error.outcomes.length > 0 && error.outcomes.every((outcome) => outcome.status === "cooldown")
      ? "rate-limited"
      : "unavailable");
  return { status, outcomes: error.outcomes };
}

function normalizeAvoidMemory(avoid: Array<FactMemory | FactAvoidKey | FactNoveltySignature | string>) {
  return avoid.map((item, index) => typeof item === "string"
    ? { id: `legacy-memory-${index}`, title: item, hook: "", body: "", topicPath: [], claim: item, fingerprint: normalizedText(item), claimFingerprint: normalizedText(item), sourceUrls: [], evidence: [], evidenceKeys: [], evidenceSections: [] }
    : "body" in item && typeof item.id === "string" && typeof item.title === "string" ? item : null).filter(Boolean) as FactMemory[];
}

function normalizeAvoidKeys(avoid: Array<FactMemory | FactAvoidKey | FactNoveltySignature | string>) {
  const keys = new Set<string>();
  for (const item of avoid) {
    if (typeof item === "string") keys.add(`f:${item}`);
    else if ("body" in item) factAvoidKeys([item]).forEach(key => {
      keys.add(`f:${key.fingerprint}`);
      if (key.claimFingerprint) keys.add(`c:${key.claimFingerprint}`);
      key.evidenceKeys?.forEach(value => keys.add(`e:${value}`));
    });
    else {
      keys.add(`f:${item.fingerprint}`);
      if (item.claimFingerprint) keys.add(`c:${item.claimFingerprint}`);
      item.evidenceKeys?.forEach(value => keys.add(`e:${value}`));
    }
  }
  return keys;
}

function isFactNoveltySignature(value: FactMemory | FactAvoidKey | FactNoveltySignature | string): value is FactNoveltySignature {
  return typeof value === "object" && value !== null && "kind" in value && value.kind === "fact-novelty";
}

function factAvoidKeySet(fact: FactMemory) {
  const keys = factAvoidKeys([fact])[0];
  return new Set([
    `f:${keys.fingerprint}`,
    ...(keys.claimFingerprint ? [`c:${keys.claimFingerprint}`] : []),
    ...(keys.evidenceKeys ?? []).map(value => `e:${value}`)
  ]);
}

function cardSchema(sentenceCount: number) {
  return responseSchemaCache.get(`card:${sentenceCount}`, () => {
    const text = { type: "STRING" };
    const anchor = { type: "OBJECT", properties: {
      field: { type: "STRING", enum: ["title", "hook", "body"] }, sentenceIndex: { type: "INTEGER" }
    }, required: ["field"] };
    return { type: "OBJECT", properties: {
      status: { type: "STRING", enum: ["grounded", "needs_evidence", "duplicate", "angle_unavailable"] },
      title: text, hook: text, claim: text,
      sentences: { type: "ARRAY", items: text, minItems: sentenceCount, maxItems: sentenceCount },
      followUpQuestions: { type: "ARRAY", items: text },
      chronology: { type: "OBJECT", properties: { events: { type: "ARRAY", items: {
        type: "OBJECT", properties: { dateText: text, eventText: text, anchor }, required: ["dateText", "eventText", "anchor"]
      } } }, required: ["events"] },
      locations: { type: "ARRAY", items: { type: "OBJECT", properties: {
        name: text, articleTitle: text, anchor
      }, required: ["name", "articleTitle", "anchor"] } }
    }, required: ["status"] };
  });
}

type CardPassage = GroundingEvidence & { source: WikipediaSource; /** The share of its sentences that earlier cards used. */ reused: number; /** The whole article, to find words that only this passage has. */ article: string };

async function findCardPassages(slot: CardAssignment, count: number, used: ReadonlySet<string>, signal: AbortSignal, spent?: (quote: string) => boolean) {
  const title = articleForTopic(slot.path);
  const leaf = slot.path.at(-1)!.trim();
  const passages: CardPassage[] = [];
  function collect(source: WikipediaSource) {
    if (!source.extract || /may (?:also )?refer to:/i.test(source.extract.slice(0, 250))) return;
    const seen = (section: string, text: string) => used.has("e:" + hashFactKey([source.canonicalUrl ?? source.url, normalizedText(section), normalizedText(text)].join("|")));
    const choices = topicPassages(source.extract, leaf, slot.target, count);
    const taken = choices.filter(item => seen(item.section, item.quote)).map(item => item.quote);
    // Neighboring passages overlap, so prefer text that no card has used yet.
    const ranked = choices.filter(item => !spent?.(item.quote)).map(item => {
      const sentences = [...originalSentences(item.quote)];
      const old = sentences.filter(text => seen(item.section, text) || taken.some(quote => quote.includes(text)));
      return { ...item, reused: taken.includes(item.quote) ? 1 : old.length / Math.max(1, sentences.length) };
    }).sort((left, right) => left.reused - right.reused);
    for (const {section, quote, reused} of ranked) {
      if (passages.some(item => item.quote === quote)) continue;
      passages.push({source: {...source, extract: `[Section: ${section}]\n${quote}`}, section, quote, reused, article: source.extract, sourceIndex: 0});
      if (passages.length >= 3) break;
    }
  }
  // An exact title or its first search match is usually enough. Avoid an
  // additional page lookup for a fabricated "title + category" article.
  const sources = await resolveWikipediaSources([title], 1, signal, { includeImages: false, feed: true });
  const match = sources[0] && matchingArticle(sources[0], slot.path);
  if (match) {
    const article = await resolveWikipediaArticle(match, signal, undefined, true);
    if (article) sources[0] = article;
  }
  if (spent) for (const source of sources) collect(source);
  return { sources, passages };
}

/** Fix headings here. Asking Gemini again would cost another request. */
function cardHeadings(fact: GroundedFact, passage: CardPassage) {
  const words = (text?: string) => typeof text === "string" ? text.trim().split(/\s+/).filter(Boolean) : [];
  const title = words(fact.title).join(" ") || passage.source.title;
  const hook = words(fact.hook).join(" ");
  if (words(hook).length >= 4 && words(hook).length <= 12 && normalizedText(hook) !== normalizedText(title)) return { title, hook };
  const simple = excerptHook(passage.section, fact.sentences?.[0] ?? "", passage.source.title);
  return { title, hook: simple };
}

function publishableCard(fact: GroundedFact, slot: CardAssignment, passage: CardPassage, sentenceCount: number, model: string): FactCard {
  if (fact.status === "angle_unavailable") throw new Error("The passage cannot support this fact angle.");
  if (fact.status === "duplicate") throw new Error("This fact repeats another fact.");
  if (fact.status !== "grounded") throw new Error("More evidence is needed.");
  // There is only one passage, so it supports every sentence.
  const sentences = Array.isArray(fact.sentences) ? fact.sentences : [];
  const draft: GroundedDraft = {
    ...cardHeadings(fact, passage), claim: fact.claim ?? "", claimEvidence: [passage.quote], sentences,
    // Each sentence links to the part of the passage it comes from.
    evidence: sentences.map((text, sentence) => ({ sentence, quote: passage.quote, section: passage.section, sourceIndex: 0, link: linkWords(closestSentence(passage.quote, text)?.quote ?? passage.quote, passage.article) }))
  };
  validateDraft(draft, [passage.source], sentenceCount, slot.target);
  const generatedAt = new Date().toISOString();
  const card: FactCard = {
    id: "gemini-" + Date.now() + "-" + slot.index + "-" + Math.random().toString(36).slice(2, 8),
    hook: draft.hook.replace(/[.]+$/, ""), title: draft.title, body: draft.sentences.join(" "),
    sentences: draft.sentences, sentenceCount: normalizeSentenceLength(sentenceCount), claim: draft.claim,
    evidence: draft.evidence, topicPath: [...slot.path],
    sources: [{ ...passage.source, canonicalUrl: passage.source.canonicalUrl ?? passage.source.url,
      url: wikipediaEvidenceLink(passage.source.url, passage.quote, passage.section, draft.evidence[0]?.link),
      relevance: relevanceTo(slot.path, passage.source)(passage.section, [...originalSentences(passage.quote)]) }],
    difficulty: slot.target, obscurity: slot.target,
    accent: ["blue", "lilac", "mint", "sand", "coral"][slot.index % 5] as FactCard["accent"],
    createdAt: generatedAt, provenance: { provider: "gemini", model, generatedAt }
  };
  card.followUpQuestions = createSavedFollowUpQuestions(fact.followUpQuestions, card);
  card.chronology = createSavedCardChronology(fact.chronology, card);
  card.locations = createSavedCardLocations(fact.locations, card);
  return card;
}

type FactRequest = {
  apiKey: string;
  allowSavedKey?: boolean;
  sessionId?: string;
  topic: { path: string[]; difficulty?: Difficulty };
  settings: FeedSettings;
  learningProfile: LearningProfile;
  avoid: Array<FactMemory | FactAvoidKey | FactNoveltySignature | string>;
  rabbitHole?: string | null;
  factAngle?: FactAngle;
  /** Position in the feed. It only rotates the accent color. */
  index?: number;
  /** Use an edited excerpt right away, without asking Gemini. */
  quick?: boolean;
  signal?: AbortSignal;
  onProgress?: (event: GeminiProgressEvent) => void;
};

/** Provider-only entry point for model diagnostics and prompt evaluation. */
export function generateGeminiFact(request: FactRequest) {
  return generateFact(request, false);
}

/** Write one card with Gemini, or from a Wikipedia article or another free website when Gemini can’t. */
export function generateFeedFact(request: FactRequest) {
  return generateFact(request, true);
}

/** A signal that also stops after a time limit. */
function timeLimited(limitMs: number, signal?: AbortSignal) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, limitMs);
  return { signal: controller.signal, done() { clearTimeout(timer); signal?.removeEventListener("abort", stop); } };
}

async function generateFact({ apiKey, allowSavedKey = false, sessionId = "default-session", topic, settings, learningProfile, avoid, rabbitHole, factAngle: requestedFactAngle, index = 0, quick = false, signal, onProgress }: FactRequest, allowExcerpts: boolean): Promise<GeneratedCard> {
  if (!allowExcerpts && !apiKey.trim()) throw new GeminiFailure("Paste your Gemini API key in Settings to generate a fresh card.", undefined, [], undefined, false);
  if (!topic?.path?.length) throw new GeminiFailure("Choose at least one topic before generating a card.", undefined, [], undefined, false);
  const factAngle = normalizeFactAngle(requestedFactAngle);
  const angle = factAngleDefinition(factAngle);
  const sentenceCount = normalizeSentenceLength(settings.sentenceLength);
  const target = topic.difficulty ?? getTopicLearningProfile(learningProfile, topic.path, normalizeDifficulty(settings.obscurity)).targetDifficulty;
  if (!Number.isInteger(target) || target < 1 || target > 10) throw new RangeError("Choose a difficulty from 1 to 10.");
  const slot: CardAssignment = { index, path: [...topic.path], target };
  const label = slot.path.at(-1)!;
  const history: NoveltyInput[] = [...normalizeAvoidMemory(avoid), ...avoid.filter(isFactNoveltySignature)];
  const novelty = new FactNoveltyIndex(history);
  const used = normalizeAvoidKeys(avoid);
  const outcomes: GeminiModelOutcome[] = [];
  const diagnostics = new ValidationDiagnostics();
  const emit = (event: GeminiProgressEvent) => {
    if (event.type === "model") outcomes.push(event.outcome);
    onProgress?.(event);
  };
  const isNew = (draft: FactCard) => {
    const memory = rememberFact(draft);
    return !novelty.findDuplicate(memory)
      && ![...factAvoidKeySet(memory)].some(key => used.has(key) && (draft.provenance?.provider === "wikipedia" || !key.startsWith("e:")));
  };
  if (signal?.aborted) throw abortError();
  const pool = apiKey.trim() ? await poolFor(apiKey, sessionId) : undefined;
  const useModel = Boolean(pool && !quick && (pool.ready || allowSavedKey && !pool.rejected) && !(allowExcerpts && (pool.cardPassage || pool.cardsPausedUntil > Date.now())));
  if (!useModel && !allowExcerpts) throw new GeminiFailure(GEMINI_CONNECTION_REQUIRED, undefined, [], undefined, false);

  type Found = { card: FactCard; clear: boolean };
  const deliver = ({ card }: Found) => ({ card, modelOutcomes: outcomes, validationDiagnostics: diagnostics.snapshot() });
  const newExcerpt = (sources: readonly WikipediaSource[], minimumScore = -Infinity): Found | undefined => {
    // Leave the passage Gemini is working on to Gemini, so the two cards differ.
    const exclude = pool?.cardPassage ? [pool.cardPassage] : [];
    let last: Found | undefined;
    for (const source of sources) {
      // A passage that gives a clear title goes ahead of a slightly better one that doesn't.
      const spares: FactCard[] = [];
      let looked = 0, best = 0;
      for (const choice of excerptChoices(source, label, sentenceCount, slot.target, factAngle, exclude, slot.path)) {
        if (choice.score < minimumScore || spares.length && (looked >= 50 || best - choice.score > 14)) break;
        const card = excerptCard(source, choice, slot);
        if (spares.length) looked++;
        if (!isNew(card)) continue;
        if (hasClearTitle(card.hook, source.title, choice.section)) return { card, clear: true };
        if (!spares.length) best = choice.score;
        if (spares.length < 5) spares.push(card);
      }
      // None of them has a title that says something, so make one from the opening of a sentence.
      if (spares.length) last ??= { card: spares.map(card => withLastTitle(card, source)).find((card, at) => card.hook !== spares[at].hook) ?? spares[0], clear: false };
    }
    return last;
  };
  const excerptFromOtherSites = async (onlyGood: boolean): Promise<Found | undefined> => {
    const { signal: siteSignal, done } = timeLimited(OTHER_SITE_TIMEOUT_MS, signal);
    let last: Found | undefined;
    try {
      for (const site of otherSites(slot.path, index, settings.sources)) {
        const source = await articleFromSite(site, slot.path, siteSignal, index).catch(() => undefined);
        if (signal?.aborted) throw abortError();
        if (siteSignal.aborted) {
          otherSitesRestUntil = Date.now() + OTHER_SITE_REST_MS;
          break;
        }
        const excerpt = source && newExcerpt([source], onlyGood ? GOOD_EXCERPT_SCORE : undefined);
        if (excerpt?.clear) return excerpt;
        last ??= excerpt;
      }
    } finally { done(); }
    return last;
  };
  // Every second card starts with another website, so a feed doesn't lean on one source.
  const startElsewhere = allowExcerpts && !useModel && index % 2 === 1 && Date.now() >= otherSitesRestUntil;
  const elsewhere = startElsewhere ? await excerptFromOtherSites(true) : undefined;
  if (elsewhere?.clear) return deliver(elsewhere);

  // Bound the entire lookup, including any redirects and search fallback.
  const lookup = timeLimited(CARD_SOURCE_TIMEOUT_MS, signal);
  let passages: CardPassage[] = [];
  let sources: WikipediaSource[] = [];
  let lookupError: unknown;
  try {
    ({ passages, sources } = await findCardPassages(slot, sentenceCount, used, lookup.signal,
      useModel ? quote => allowExcerpts && pool!.spentPassages.has(factAngle + quote) : undefined));
  } catch (error) {
    if (signal?.aborted) throw abortError();
    lookupError = lookup.signal.aborted ? new GeminiFailure("Wikipedia took too long to load " + label + ". Check your connection and try again.") : error;
    if (!allowExcerpts) throw lookupError;
  } finally { lookup.done(); }
  if (signal?.aborted) throw abortError();
  let lastError = "Wikipedia had no suitable passage for " + label + ".";

  // Gemini would mostly repeat an earlier card here, so ask it only when no excerpt is left.
  const unused = allowExcerpts && passages[0]?.reused === 1 ? newExcerpt(sources) : undefined;
  if (unused) return deliver(unused);

  if (useModel && passages.length) {
    // One shared deadline includes queue time, model fallback and any correction.
    // A user cancellation must never be converted into an excerpt.
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal?.addEventListener("abort", stop, { once: true });
    const timeLimit = CARD_TIME_LIMIT_MS + Math.max(0, sentenceCount - 3) * 500;
    const startedAt = Date.now();
    // The request itself times out first, which also marks its model as slow.
    const deadline = allowExcerpts ? setTimeout(stop, timeLimit + 250) : undefined;
    if (pool && allowExcerpts) pool.cardPassage = passages[0].quote;
    try {
      const priorClaims = new PriorFactClaimSelector(history).select([slot.path], 4, 600);
      // The feed already has the original text. Only provider diagnostics need a correction pass.
      const limit = allowExcerpts ? 1 : 2;
      for (let attempt = 0; attempt < limit; attempt++) {
        // A model fallback already used the second request.
        if (attempt && outcomes.length >= limit) break;
        const passage = passages[attempt] ?? passages[0];
        const prompt = buildFactCardPrompt({ single: true, sentenceCount, difficulties: [slot.target], rules: [angle.instruction], fields: [
          { label: "Fact angle", value: angle.label },
          { label: "Topic path", value: slot.path, reference: true },
          { label: "Optional thread context", value: rabbitHole, reference: true },
          { label: "Surprise mode", value: settings.surpriseMe ? "Choose a surprising example within the selected fact angle and assigned topic." : undefined },
          { label: "Avoid repeating", value: priorClaims, reference: true },
          { label: "Correction", value: attempt ? lastError : undefined },
          { label: "Wikipedia evidence", value: [{id: "p1", title: passage.source.title, section: passage.section, text: passage.quote}], reference: true }
        ] });
        const result = await requestStructured<GroundedFact>(apiKey, sessionId, prompt, cardSchema(sentenceCount), "grounding", timeLimit,
          controller.signal, emit, {maxOutputTokens: 2048 + sentenceCount * 256, allowSavedKey, ...(allowExcerpts ? { deadline: startedAt + timeLimit } : {})});
        if (controller.signal.aborted) throw abortError();
        if (pool) pool.cardStalls = 0;
        try {
          const card = publishableCard(result.value, slot, passage, sentenceCount, result.resolvedModel ?? result.model);
          if (!isNew(card)) throw new Error("This fact has already been shown.");
          return { card, modelOutcomes: outcomes, validationDiagnostics: diagnostics.snapshot() };
        } catch (error) {
          lastError = diagnostics.record("grounding", slot.index, classifyFailure(error).message);
          pool?.spentPassages.add(factAngle + passage.quote);
          // A second identical passage cannot fix insufficient evidence.
          if (result.value.status !== "grounded" && passages.length === 1) break;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw abortError();
      if (!allowExcerpts || (!controller.signal.aborted && !(error instanceof GeminiFailure))) throw error;
      const stalled = controller.signal.aborted || outcomes.some(outcome => /timed out/i.test(outcome.error ?? ""));
      if (pool && stalled) pool.cardsPausedUntil = Date.now() + Math.min(CARD_PAUSE_MS * 2 ** pool.cardStalls++, MAX_BACKOFF_MS);
    } finally {
      clearTimeout(deadline);
      if (pool && allowExcerpts) pool.cardPassage = undefined;
      signal?.removeEventListener("abort", stop);
    }
  }
  if (signal?.aborted) throw abortError();
  if (allowExcerpts) {
    const busy = sources.length ? undefined : wikipediaBusyError();
    const nearby = newExcerpt(sources);
    if (nearby?.clear) return deliver(nearby);
    // Waiting for Wikipedia beats a weak card. Without an article there, any readable passage will do.
    // A title that is only a phrase is worth one look at the other sites.
    const tried = startElsewhere && (busy || nearby || elsewhere) || nearby && Date.now() < otherSitesRestUntil;
    const other = tried ? elsewhere : await excerptFromOtherSites(Boolean(busy || nearby));
    const excerpt = other?.clear ? other : nearby ?? other;
    if (excerpt) return deliver(excerpt);
    if (busy) throw busy;
    if (lookupError) throw lookupError;
    lastError = sources.length ? "No new readable passage for " + label + ". Try another topic."
      : "Wikipedia didn’t return an article for " + label + ". Check your connection or try another topic.";
  }
  const failure = new GeminiFailure(lastError, undefined, outcomes);
  failure.validationDiagnostics = diagnostics.snapshot();
  throw failure;
}

type GlossaryLearningResponse = { glossary: SavedCardGlossary; modelOutcomes: GeminiModelOutcome[] };
type AnswerLearningResponse = { answer: string; citations: WikipediaSource[]; modelOutcomes: GeminiModelOutcome[]; presentation?: AnswerPresentation; structure?: ResolvedAnswerStructure };
type GlossaryLearningRequest = { apiKey: string; sessionId?: string; action: "glossary"; card: FactCard; signal?: AbortSignal };
type AnswerLearningRequest = { apiKey: string; sessionId?: string; action: "learn" | "adapt" | "question"; card: FactCard; question?: string; detailed?: boolean; structure?: AnswerStructure; instructionPreference?: QuestionInstructionPreference; history?: LearningMessage[]; mode?: "simpler" | "deeper"; signal?: AbortSignal };

async function generateCardGlossary({ apiKey, sessionId = "default-session", card, signal }: GlossaryLearningRequest): Promise<GlossaryLearningResponse> {
  if (!apiKey.trim()) throw new GeminiFailure("Add your Gemini API key in Settings before explaining terms.", undefined, [], undefined, false);
  const resolved = await Promise.all(card.sources.slice(0, 3).map(async (source, sourceIndex) => {
    let extract = source.extract?.trim() ?? "";
    if (!extract) {
      extract = (card.evidence ?? []).filter(item => item.sourceIndex === sourceIndex)
        .map(item => `${item.section ? `[Section: ${item.section}]\n` : ""}${item.quote}`).join("\n\n");
    }
    if (!extract) {
      const article = await originalArticle(source, signal);
      extract = article?.extract?.trim() ?? "";
    }
    return extract ? { source: { title: source.title, url: source.canonicalUrl ?? source.url, canonicalUrl: source.canonicalUrl ?? source.url }, originalIndex: sourceIndex, extract } : undefined;
  }));
  const available = resolved.filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!available.length) throw new GeminiFailure("The cited passages could not be loaded to explain these terms.", undefined, [], undefined, true);
  const evidence = available.map((item, index) => ({ index, title: item.source.title, extract: item.extract.slice(0, 12_000) }));
  const prompt = buildLearningPrompt({ action: "glossary", card: { topicPath: card.topicPath, hook: card.hook, title: card.title, body: card.body, claim: card.claim }, evidence });
  const result = await requestStructured<{ entries?: Array<{ term?: unknown; definition?: unknown; citationIndexes?: unknown }> }>(apiKey, sessionId, prompt, {
    type: "OBJECT",
    properties: { entries: { type: "ARRAY", maxItems: 3, items: { type: "OBJECT", properties: { term: { type: "STRING" }, definition: { type: "STRING" }, citationIndexes: { type: "ARRAY", items: { type: "INTEGER" } } }, required: ["term", "definition", "citationIndexes"] } } },
    required: ["entries"]
  }, "learning", GENERATION_TIMEOUT_MS, signal, undefined, {
    maxOutputTokens: 1024,
    identity: { task: "glossary", topics: card.topicPath, filters: {}, context: { card: { hook: card.hook, title: card.title, body: card.body, claim: card.claim }, evidence, sourceUrls: available.map(item => item.source.canonicalUrl) } }
  });
  const sources = available.map(item => item.source);
  const entries: CardGlossaryEntry[] = (result.value.entries ?? []).slice(0, 12).flatMap(raw => {
    const term = typeof raw?.term === "string" ? raw.term.trim() : "";
    const definition = typeof raw?.definition === "string" ? raw.definition.trim() : "";
    const sourceIndexes = Array.isArray(raw?.citationIndexes) ? Array.from(new Set(raw.citationIndexes.filter((index): index is number => Number.isInteger(index) && Number(index) >= 0 && Number(index) < sources.length))).slice(0, 3) : [];
    return term && definition && sourceIndexes.length ? [{ term, definition, sourceIndexes }] : [];
  });
  const fingerprint = cardGlossaryFingerprint(card);
  const glossary = normalizeCardGlossary({ ...card, glossary: { entries, sources, fingerprint } });
  if (!glossary) throw new GeminiFailure("Gemini returned glossary terms that could not be checked against the card and its sources.", undefined, result.outcomes, undefined, true);
  return { glossary, modelOutcomes: result.outcomes };
}

export function generateLearningResponse(request: GlossaryLearningRequest): Promise<GlossaryLearningResponse>;
export function generateLearningResponse(request: AnswerLearningRequest): Promise<AnswerLearningResponse>;
export async function generateLearningResponse(request: GlossaryLearningRequest | AnswerLearningRequest): Promise<GlossaryLearningResponse | AnswerLearningResponse> {
  if (request.action === "glossary") return generateCardGlossary({ ...request, sessionId: request.sessionId ?? "default-session" });
  if (request.action === "question" && request.structure !== undefined && !isAnswerStructure(request.structure)) {
    throw new GeminiFailure("Choose a supported answer structure.", undefined, [], undefined, false);
  }
  if (request.action === "question" && request.instructionPreference !== undefined && !isQuestionInstructionPreference(request.instructionPreference)) {
    throw new GeminiFailure("Choose a supported instruction priority.", undefined, [], undefined, false);
  }
  const { apiKey, sessionId = "default-session", action, card, question, detailed, history, mode, signal } = request;
  const structure = request.action === "question" ? request.structure ?? "automatic" : "automatic";
  const instructionPreference = request.action === "question" ? request.instructionPreference ?? "written" : "written";
  const instructionResolution = request.action === "question"
    ? resolveQuestionInstructions(question ?? "", Boolean(detailed), structure, instructionPreference)
    : undefined;
  const effectiveQuestion = instructionResolution?.questionForPrompt ?? question;
  const effectiveStructure = instructionResolution?.effectiveStructure ?? structure;
  const effectiveDetailed = instructionResolution?.effectiveDetailed ?? Boolean(detailed);
  if (!apiKey.trim()) throw new GeminiFailure("Add your Gemini API key in Settings before asking for more detail.", undefined, [], undefined, false);
  const cachedOriginals = card.sources.filter(source => source.extract?.trim());
  const cachedTitles = new Set(cachedOriginals.map(source => source.title.toLocaleLowerCase()));
  const missingOriginals = card.sources.filter(source => !cachedTitles.has(source.title.toLocaleLowerCase()));
  const missingOriginalTitles = missingOriginals.filter(source => sourceSite(source).id === "wikipedia").map(source => source.title);
  const [otherOriginals, fetchedOriginals, questionSources] = await Promise.all([
    Promise.all(missingOriginals.filter(source => sourceSite(source).id !== "wikipedia").slice(0, 3).map(source => originalArticle(source, signal))),
    missingOriginalTitles.length ? resolveWikipediaSources(missingOriginalTitles, 3, signal, { includeImages: false }) : Promise.resolve([]),
    action === "question" && effectiveQuestion ? resolveWikipediaSources([effectiveQuestion], 2, signal, { includeImages: false }) : Promise.resolve([])
  ]);
  const originalSources = [
    ...cachedOriginals,
    ...[...fetchedOriginals, ...otherOriginals.filter(source => source !== undefined)].map(source => ({ ...source, extract: selectEvidence(source.extract ?? "", card.title + " " + card.body, 5) }))
  ];
  const originalUrls = new Set(originalSources.map((source) => source.canonicalUrl ?? source.url));
  const sources = Array.from(new Map([...originalSources, ...questionSources].map((source) => [source.canonicalUrl ?? source.url, source])).values()).slice(0, 5);
  if (!sources.length) throw new GeminiFailure("The cited pages for this fact could not be loaded.", undefined, [], undefined, true);
  sources.forEach(source => {
    if (!originalUrls.has(source.canonicalUrl ?? source.url)) source.extract = selectEvidence(source.extract ?? "", effectiveQuestion?.trim() ? effectiveQuestion : card.title, 5);
  });
  const context = sources.map((source, index) => ({ index, kind: originalUrls.has(source.canonicalUrl ?? source.url) ? "original" : "supplemental", title: source.title, extract: source.extract ?? "No extract returned" }));
  const prompt = buildLearningPrompt({ action, mode, question, detailed, structure, instructionPreference, history,
    card: { topicPath: card.topicPath, hook: card.hook, title: card.title, body: card.body, claim: card.claim }, evidence: context
  });
  const questionSchema = { type: "OBJECT", properties: {
    directAnswer: { type: "STRING" },
    // Legacy answer is an optional salvage field; presentation metadata must
    // never make an otherwise readable answer fail structured decoding.
    answer: { type: "STRING" },
    resolvedStructure: { type: "STRING" },
    paragraphs: { type: "ARRAY", items: { type: "STRING" } },
    steps: { type: "ARRAY", items: { type: "STRING" } },
    comparisonSubjects: { type: "ARRAY", items: { type: "STRING" } },
    comparisonRows: { type: "ARRAY", items: { type: "OBJECT", properties: { property: { type: "STRING" }, values: { type: "ARRAY", items: { type: "STRING" } } } } },
    fallbackReason: { type: "STRING" },
    citationIndexes: { type: "ARRAY", items: { type: "INTEGER" } }
  }, required: ["citationIndexes"] };
  const ordinarySchema = { type: "OBJECT", properties: { answer: { type: "STRING" }, citationIndexes: { type: "ARRAY", items: { type: "INTEGER" } } }, required: ["answer", "citationIndexes"] };
  const result = await requestStructured<Record<string, unknown>>(apiKey, sessionId, prompt, action === "question" ? questionSchema : ordinarySchema, "learning", GENERATION_TIMEOUT_MS, signal, undefined, {
    maxOutputTokens: action === "question" ? effectiveStructure === "short-explanation" ? 2048 : effectiveDetailed ? 8192 : 4096 : action === "adapt" && mode === "simpler" ? 2048 : action === "adapt" ? 4096 : undefined,
    identity: {task: action === "question" ? "question" : action === "adapt" ? "adapt" : "learn", query: action === "question" ? question : undefined, topics: card.topicPath, filters: action === "question" ? {detailed: effectiveDetailed, structure: effectiveStructure, structurePolicy: ANSWER_STRUCTURE_POLICY_VERSION, instructionPolicy: QUESTION_INSTRUCTION_POLICY_VERSION, instructionPreference, directive: instructionResolution?.directive} : action === "adapt" ? {mode} : {}, context: {card: {hook: card.hook, title: card.title, body: card.body, claim: card.claim}, history: action === "question" ? history?.slice(-6) ?? [] : [], evidence: context, sourceUrls: sources.map(source => source.canonicalUrl ?? source.url)}}
  });
  const normalizedAnswer = action === "question" ? normalizeAnswerResponse(result.value, effectiveStructure) : undefined;
  const answer = normalizedAnswer?.answer ?? (typeof result.value.answer === "string" ? result.value.answer.trim() : "");
  if (!answer) throw new GeminiFailure("Gemini returned an empty explanation.", undefined, result.outcomes, undefined, true);
  const citationIndexes = Array.isArray(result.value.citationIndexes) ? result.value.citationIndexes : [];
  const indexes = Array.from(new Set(citationIndexes.filter((index): index is number => typeof index === "number" && Number.isInteger(index) && index >= 0 && index < sources.length))).slice(0, 3);
  if (action === "adapt" && indexes.length === 0) throw new GeminiFailure("Gemini could not support this alternate explanation with the card’s sources.", undefined, result.outcomes, undefined, true);
  if (action === "question" && !normalizedAnswer) throw new GeminiFailure("Gemini returned an answer that could not be safely presented.", undefined, result.outcomes, undefined, true);
  return { answer, citations: (indexes.length ? indexes : [0]).map((index) => sources[index]).filter(Boolean), modelOutcomes: result.outcomes, presentation: normalizedAnswer?.presentation, structure: normalizedAnswer?.structure };
}

export type { VideoSearchPlan } from "./video-semantic";
import { videoSearchReason, type VideoSearchPlan } from "./video-semantic";

export async function interpretVideoSearch({ apiKey, sessionId = "default-session", query, catalogVersion = "current", signal }: { apiKey: string; sessionId?: string; query: string; catalogVersion?: string | number; signal?: AbortSignal }): Promise<{ plan: VideoSearchPlan; modelOutcomes: GeminiModelOutcome[] }> {
  if (!apiKey.trim()) throw new GeminiFailure("Add your Gemini API key in Settings before using smart video search.", undefined, [], undefined, false);
  const prompt = buildSearchInterpretationPrompt("videoInterpret", query);
  const result = await requestStructured<Pick<VideoSearchPlan, "terms" | "include" | "alternatives" | "topics" | "conceptGroups">>(apiKey, sessionId, prompt, {
    type: "OBJECT",
    properties: {
      terms: { type: "ARRAY", items: { type: "STRING" } }, include: { type: "ARRAY", items: { type: "STRING" } }, alternatives: { type: "ARRAY", items: { type: "STRING" } }, topics: { type: "ARRAY", items: { type: "STRING" } }, conceptGroups: { type: "ARRAY", maxItems: 8, items: { type: "OBJECT", properties: { label: { type: "STRING" }, terms: { type: "ARRAY", minItems: 1, maxItems: 12, items: { type: "STRING" } }, related: { type: "ARRAY", maxItems: 12, items: { type: "STRING" } }, required: { type: "BOOLEAN" } }, required: ["label", "terms", "related", "required"] } }
    },
    required: ["conceptGroups", "topics"]
  }, "learning", GENERATION_TIMEOUT_MS, signal, undefined, { priority: "background", maxOutputTokens: 2048, cacheContext: "youtube-catalog:" + catalogVersion, identity: {task: "videoInterpret", query} });
  const plan: VideoSearchPlan = {
    terms: (result.value.terms ?? []).filter((term): term is string => typeof term === "string").map((term) => term.trim()).filter(Boolean).slice(0, 24),
    include: (result.value.include ?? []).filter((term): term is string => typeof term === "string").map((term) => term.trim()).filter(Boolean).slice(0, 24),
    alternatives: (result.value.alternatives ?? []).filter((term): term is string => typeof term === "string").map((term) => term.trim()).filter(Boolean).slice(0, 32),
    topics: (result.value.topics ?? []).filter((term): term is string => typeof term === "string").map((term) => term.trim()).filter(Boolean).slice(0, 12),
    conceptGroups: (result.value.conceptGroups ?? []).filter((group) => group && Array.isArray(group.terms)).slice(0, 8).map((group) => ({ ...group, label: typeof group.label === "string" ? group.label.trim().slice(0,100) : undefined, required: true, related: (Array.isArray(group.related) ? group.related : []).filter((term): term is string => typeof term === "string").map(term => term.trim().slice(0,100)).filter(Boolean).slice(0,12), terms: group.terms.filter((term): term is string => typeof term === "string").map((term) => term.trim().slice(0,100)).filter(Boolean).slice(0, 12) })).filter((group) => group.terms.length > 0)
  };
  return { plan, modelOutcomes: result.outcomes };
}

export async function interpretNaturalSearch({ apiKey, sessionId = "default-session", query, catalogVersion = "current", signal }: { apiKey: string; sessionId?: string; query: string; catalogVersion?: string | number; signal?: AbortSignal }): Promise<{ terms: string[]; plan: TopicQueryPlan; modelOutcomes: GeminiModelOutcome[] }> {
  if (!apiKey.trim()) throw new GeminiFailure("Add your Gemini API key in Settings before using natural-language search.", undefined, [], undefined, false);
  const prompt = buildSearchInterpretationPrompt("topicInterpret", query);
  const result = await requestStructured<TopicQueryPlan>(apiKey, sessionId, prompt, {
    type: "OBJECT", properties: { groups: { type: "ARRAY", maxItems: 8, items: { type: "OBJECT", properties: { label: { type: "STRING" }, equivalents: { type: "ARRAY", minItems: 1, maxItems: 12, items: { type: "STRING" } }, related: { type: "ARRAY", maxItems: 12, items: { type: "STRING" } } }, required: ["label", "equivalents", "related"] } }, alternatives: { type: "BOOLEAN" } }, required: ["groups", "alternatives"]
  }, "learning", GENERATION_TIMEOUT_MS, signal, undefined, { priority: "background", maxOutputTokens: 1024, cacheContext: "topic-catalog:" + catalogVersion, identity: {task: "topicInterpret", query} });
  const plan = validateTopicPlan(result.value);
  return { plan, terms: plan.groups.flatMap(group => group.equivalents).slice(0,12), modelOutcomes: result.outcomes };
}

export type RankedVideoSearchResult = {
  videoId: string;
  relevance: "direct" | "strong" | "broader";
  support: string[];
  explanation: string;
  localScore: number;
};

export async function rankVideoSearchCandidates({ apiKey, sessionId = "default-session", query, plan, candidates, catalogVersion = "current", signal }: { apiKey: string; sessionId?: string; query: string; plan: VideoSearchPlan; candidates: YouTubeSearchCandidate[]; catalogVersion?: string | number; signal?: AbortSignal }): Promise<{ results: RankedVideoSearchResult[]; modelOutcomes: GeminiModelOutcome[] }> {
  if (!apiKey.trim()) throw new GeminiFailure("Add your Gemini API key in Settings before using smart video search.", undefined, [], undefined, false);
  const boundedCandidates = candidates.slice(0, 40);
  if (!boundedCandidates.length) return { results: [], modelOutcomes: [] };
  const candidatePayload = boundedCandidates.map(({ video, supportingText, matchedFields }) => ({
    videoId: video.id,
    title: video.title,
    creator: video.channelName,
    publishedAt: video.publishedAt,
    durationSeconds: video.durationSeconds,
    topics: video.topics,
    tags: video.tags.slice(0, 8),
    descriptionExcerpt: searchableVideoDescription(video.description).slice(0, 520),
    locallyMatchedFields: matchedFields,
    localSupportingText: supportingText
  }));
  const prompt = buildPrompt("videoVerify", [], [{ label: "Query", value: query }, { label: "Plan", value: plan, reference: true }, { label: "Candidates", value: candidatePayload, reference: true }]);
  const result = await requestStructured<{ matches?: Array<{ videoId?: string; relevance?: string; support?: string[]; explanation?: string }> }>(apiKey, sessionId, prompt, {
    type: "OBJECT",
    properties: { matches: { type: "ARRAY", items: { type: "OBJECT", properties: { videoId: { type: "STRING" }, relevance: { type: "STRING", enum: ["direct", "strong"] }, support: { type: "ARRAY", items: { type: "STRING" } }, explanation: { type: "STRING" } }, required: ["videoId", "relevance", "support", "explanation"] } } },
    required: ["matches"]
  }, "learning", GENERATION_TIMEOUT_MS, signal, undefined, { priority: "background", maxOutputTokens: 4096, cacheContext: "youtube-catalog:" + catalogVersion, identity: {task: "videoVerify", query, topics: plan.topics, filters: plan, context: candidatePayload} });
  const allowed = new Set(boundedCandidates.map(({ video }) => video.id));
  const candidateById = new Map(boundedCandidates.map((candidate) => [candidate.video.id, candidate]));
  const seen = new Set<string>();
  const results = (result.value.matches ?? []).flatMap((match) => {
    const videoId = match.videoId?.trim() ?? "";
    const relevance = match.relevance === "direct" || match.relevance === "strong" ? match.relevance : undefined;
    const candidate = candidateById.get(videoId);
    if (!allowed.has(videoId) || seen.has(videoId) || !candidate || !relevance) return [];
    const reason = videoSearchReason(candidate.video, plan, candidate.score, match.support ?? []);
    if (!reason.support.length) return [];
    seen.add(videoId);
    return [reason];
  });
  return { results, modelOutcomes: result.outcomes };
}

function searchableVideoDescription(value: string) {
  return value.replace(/(?:subscribe|like and subscribe|follow us|social media|patreon|sponsor(?:ed)? by|use code|affiliate|merch(?:andise)?|join the discord|business inquiries|check out my|support the channel)[^.!?]*(?:[.!?]|$)/gi, " ").replace(/https?:\/\/\S+/gi, " ").replace(/\s+/g, " ").trim().slice(0, 2400);
}

async function checkOneModel(apiKey: string, model: string, signal?: AbortSignal): Promise<GeminiModelCheck> {
  const started = Date.now();
  try {
    const result = await requestModelText(apiKey, model, buildPrompt("connection"), { type: "OBJECT", properties: { ok: { type: "BOOLEAN" } }, required: ["ok"] }, MODEL_CHECK_TIMEOUT_MS, 512, signal);
    const parsed = JSON.parse(result.text) as { ok?: boolean };
    if (parsed.ok !== true) throw new GeminiFailure("The model returned invalid structured test output.", undefined, [], undefined, true);
    return { model, status: "working", latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), ...(result.resolvedModel ? { resolvedModel: result.resolvedModel } : {}) };
  } catch (rawError) {
    if (signal?.aborted) throw abortError();
    const error = classifyFailure(rawError);
    const retryAt = error.retryable ? new Date(Date.now() + Math.max(MODEL_COOLDOWN_MS, error.retryAfterMs ?? 0)).toISOString() : undefined;
    return { model, status: error.retryable ? "cooldown" : "failed", statusCode: error.status, accessIssue: error.accessIssue, quotaScope: error.quotaScope, latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), error: error.message, ...(retryAt ? { retryAt } : {}) };
  }
}

export async function testGeminiKey(apiKey: string, signal?: AbortSignal, sessionId = "default-session", onCheck?: (check: GeminiModelCheck, readyCount: number) => void) {
  if (!apiKey.trim()) return { ok: false as const, status: "not-configured" as const, message: "Paste your Gemini API key first.", models: ALLOWED_GEMINI_MODELS.map((model) => ({ model, status: "unchecked" as const })), eligibleModelCount: ALLOWED_GEMINI_MODELS.length, requiredWorkingModels: REQUIRED_WORKING_MODELS };
  const pool = await poolFor(apiKey, sessionId);
  return withRequestQueue(pool, signal, async () => {
    if (pool.projectQuotaCooldownUntil > Date.now()) {
      const models = ALLOWED_GEMINI_MODELS.map((model) => pool.checks.get(model) ?? { model, status: "unchecked" as const });
      return { ok: false as const, status: "rate-limited" as const, message: "Gemini is rate-limited. Retry after the displayed time.", models, eligibleModelCount: ALLOWED_GEMINI_MODELS.length, requiredWorkingModels: REQUIRED_WORKING_MODELS };
    }
    pool.projectQuotaCooldownUntil = 0;
    pool.cardsPausedUntil = 0;
    pool.cardStalls = 0;
    pool.rejected = false;
    pool.models = [...ALLOWED_GEMINI_MODELS];
    pool.checks.clear();
    pool.cooldowns.clear();
    pool.transientFailureCounts.clear();
    pool.inFlight.clear();
    pool.inFlightResolved.clear();
    pool.ready = false;
    const checks: GeminiModelCheck[] = ALLOWED_GEMINI_MODELS.map((model) => ({ model, status: "unchecked" }));
    checks.forEach((check) => pool.checks.set(check.model, check));
    let readyCount = 0;
    let transientFailures = 0;
    let terminalCheck: GeminiModelCheck | undefined;
    for (const [index, model] of ALLOWED_GEMINI_MODELS.entries()) {
      if (signal?.aborted) throw abortError();
      if (readyCount >= REQUIRED_WORKING_MODELS || transientFailures >= 2) break;
      const check = await checkOneModel(apiKey, model, signal);
      checks[index] = check;
      pool.checks.set(check.model, check);
      if (check.status === "cooldown" && check.retryAt) pool.cooldowns.set(check.model, Date.parse(check.retryAt));
      if (check.statusCode === 429 && check.quotaScope !== "model") pool.projectQuotaCooldownUntil = Date.now() + Math.max(MODEL_COOLDOWN_MS, check.retryAt ? Date.parse(check.retryAt) - Date.now() : 0);
      readyCount = new Set(checks.filter((item) => item.status === "working").map((item) => item.resolvedModel ?? item.model)).size;
      onCheck?.(check, readyCount);
      if (check.accessIssue === "invalid-key" || check.accessIssue === "restricted" || check.statusCode === 429 && check.quotaScope !== "model") {
        terminalCheck = check;
        break;
      }
      if (check.status === "cooldown") transientFailures++;
      if (check.status === "failed" && check.statusCode !== 403 && check.statusCode !== 404) break;
    }
    if (signal?.aborted) throw abortError();
    const status: GeminiStatus = terminalCheck?.accessIssue === "invalid-key" ? "invalid"
      : terminalCheck?.accessIssue === "restricted" ? "access-denied"
      : terminalCheck?.statusCode === 429 ? "rate-limited"
      : readyCount >= REQUIRED_WORKING_MODELS ? "connected"
      : checks.some(check => check.status === "cooldown") ? "rate-limited"
      : checks.some(check => check.statusCode === 403) ? "access-denied" : "unavailable";
    const message = status === "connected" ? "Gemini connected. One model is ready for generation."
      : status === "invalid" ? GEMINI_KEY_REJECTED
      : status === "access-denied" ? terminalCheck?.error ?? GEMINI_ACCESS_DENIED
      : status === "rate-limited" ? "Gemini is temporarily limited. Retry after the displayed time."
      : "None of the checked models could generate. Review the model status and check the connection again.";
    pool.ready = status === "connected";
    return { ok: pool.ready, status, message, models: checks, eligibleModelCount: ALLOWED_GEMINI_MODELS.length, requiredWorkingModels: REQUIRED_WORKING_MODELS };
  });
}
