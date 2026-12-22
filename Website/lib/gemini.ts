import { CARD_MODEL_TIMEOUT_MS, excerptCard, excerptChoices } from "./wikipedia-excerpts";
import { performanceFetch, recordPerformance } from "./performance-diagnostics";
import { ValidationDiagnostics, type ValidationDiagnostic } from "./validation-diagnostics";
import { nextOutputCapacity } from "./output-capacity";
import { mappedTopicArticle, placeArticle, subtopicSubject } from "./topic-articles";
import { buildPrompt, buildLearningPrompt, buildFactCardPrompt, buildSearchInterpretationPrompt } from "./prompts";
import { validateTopicPlan, type TopicQueryPlan } from "./topic-suggestions";
import type { AnswerPresentation, AnswerStructure, CardGlossaryEntry, Difficulty, FactCard, FeedSettings, GeminiAccessIssue, GeminiModelCheck, GeminiModelOutcome, GeminiStatus, LearningMessage, QuestionInstructionPreference, ResolvedAnswerStructure, SavedCardGlossary, WikipediaSource } from "./types";
import type { LearningProfile } from "./types";
import { DIFFICULTY_LABELS, getTopicLearningProfile, normalizeDifficulty } from "./recommendations";
import { resolveWikipediaArticle, resolveWikipediaSources, wikipediaBusyMessage, wikipediaEvidenceLink, type ResolvedWikipediaSource } from "./wikipedia";
import { hashFactKey, restoreEvidenceReferences, topicPassages, selectEvidence, validateDraft, normalizeSentenceLength, rememberFact, normalizedText, factAvoidKeys, type FactAvoidKey, type FactMemory, type GroundedDraft } from "./fact-quality";
import { FactNoveltyIndex, preparePriorFactTopicQuery, PriorFactClaimSelector, type FactNoveltySignature, type NoveltyInput, type PriorFactTopicQuery } from "./fact-novelty";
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
import { validStableBatchAssignments } from "./batch-replay";

const GEMINI_API_ROOT = "https://generativelanguage.googleapis.com/v1beta";
const MODEL_CHECK_TIMEOUT_MS = 7_000;
const GENERATION_TIMEOUT_MS = 45_000;
const MODEL_COOLDOWN_MS = 45_000;
const MAX_FACTS_PER_BATCH = 10;
export const DEFAULT_CARD_GENERATION_COUNT = 7;
const MAX_CONCURRENT_GEMINI_REQUESTS = 1;
const CARD_SOURCE_TIMEOUT_MS = 6_000;
const GEMINI_RESPONSE_MIN_BYTES = 512 * 1024;
const GEMINI_RESPONSE_FIXED_MARGIN_BYTES = 256 * 1024;
const GEMINI_RESPONSE_BYTES_PER_TOKEN = 64;
const GEMINI_RESPONSE_MAX_BYTES = 8 * 1024 * 1024;
const responseSchemaCache = new ImmutableSchemaCache(16);
export const REQUIRED_WORKING_MODELS = 1;
const GEMINI_CONNECTION_REQUIRED = "Connect Gemini in Settings and verify that at least one model can generate.";

export const ALLOWED_GEMINI_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite"
] as const;

type GroundedFact = { status?: "grounded" | "needs_evidence" | "duplicate" | "angle_unavailable"; claimEvidenceIds?: string[]; title?: string; hook?: string; claim?: string; sentences?: string[]; evidence?: Array<{ sentence: number; evidenceIds?: string[] }>; followUpQuestions?: unknown; chronology?: unknown; locations?: unknown };
type GroundingEvidence = { sourceIndex: number; quote: string; section: string };

type ModelPool = {
  cacheScope: string;
  models: string[];
  checks: Map<string, GeminiModelCheck>;
  cooldowns: Map<string, number>;
  transientFailureCounts: Map<string, number>;
  projectQuotaCooldownUntil: number;
  pauseFactsUntil: number;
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

type GenerationAssignment = Readonly<{
  index: number;
  slotId?: string;
  weight: number;
  path: readonly string[];
  target: Difficulty;
  priorClaimTopic: PriorFactTopicQuery;
}>;

type GenerationOperationContext = Readonly<{
  targetCount: number;
  sentenceCount: number;
  assignments: readonly GenerationAssignment[];
  selectedTopicPaths: readonly (readonly string[])[];
  settings: Readonly<FeedSettings>;
  rabbitHole: string | null | undefined;
  factAngle: FactAngle;
  angle: Readonly<ReturnType<typeof factAngleDefinition>>;
  priorMemory: readonly FactMemory[];
  compactNoveltySignatures: readonly FactNoveltySignature[];
  noveltyHistory: readonly NoveltyInput[];
  priorAvoidKeys: readonly string[];
}>;

export type GeminiProgressEvent =
  | { type: "model"; outcome: GeminiModelOutcome }
  | { type: "status"; status: GeminiStatus }
  | { type: "slot-start"; slot: number; requested: number }
  | { type: "card"; slot: number; slotId?: string; card: FactCard }
  | { type: "slot-error"; slot: number; error: string }
  | { type: "cooldown"; until: string };

export type GeminiGenerationResult = {
  cards: FactCard[];
  slotMappings: Array<{ slotId: string; cardId: string }>;
  modelOutcomes: GeminiModelOutcome[];
  requestedCount: number;
  completedCount: number;
  partial: boolean;
  failedJobs: number;
  retryable: boolean;
  retryGuidance?: string;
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
    pauseFactsUntil: 0,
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
  // Gemini 2.5 uses a token budget. 3.8 Flash does not accept MINIMAL.
  const thinkingConfig = model.startsWith("gemini-2.5-") ? { thinkingBudget: 0 }
    : { thinkingLevel: model === "gemini-3.8-flash" ? "LOW" : "MINIMAL" };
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
    throw new GeminiFailure(detail, response.status, [], retryAfterMs(response, serializedPayload), !accessIssue && isTransient(response.status, detail), quotaScope(response.status, serializedPayload), accessIssue);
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
  const delay = error.status === 429
    ? Math.max(MODEL_COOLDOWN_MS, error.retryAfterMs ?? 0)
    : Math.max(error.status === 503 || /timed out/i.test(error.message) ? MODEL_COOLDOWN_MS : 0,
      transientRetryDelayMs(failureCount, error.retryAfterMs ?? 0));
  const retryAt = error.retryable ? Date.now() + delay : undefined;
  if (retryAt) pool.cooldowns.set(model, retryAt);
  const resolvedModel = pool.checks.get(model)?.resolvedModel;
  pool.checks.set(model, { model, status: error.retryable ? "cooldown" : "failed", checkedAt: new Date().toISOString(), error: error.message, ...(resolvedModel ? { resolvedModel } : {}), ...(retryAt ? { retryAt: new Date(retryAt).toISOString() } : {}) });
  return retryAt;
}

type StructuredRequestOptions = { allowSavedKey?: boolean; maxAttempts?: number; priority?: "interactive" | "background"; models?: readonly string[]; maxOutputTokens?: number; cacheContext?: string; identity?: RequestIdentity; streaming?: boolean; onStreamAttemptStart?: () => void; onStreamText?: (text: string) => void };

async function requestStructured<T>(apiKey: string, sessionId: string, prompt: string, responseSchema: Record<string, unknown>, stage: GeminiModelOutcome["stage"], timeoutMs = GENERATION_TIMEOUT_MS, signal?: AbortSignal, onProgress?: (event: GeminiProgressEvent) => void, options: StructuredRequestOptions = {}): Promise<{ value: T; model: string; resolvedModel?: string; outcomes: GeminiModelOutcome[] }> {
  const pool = await poolFor(apiKey, sessionId);
  // A user-initiated request can validate a saved key while doing useful work.
  const firstUse = (stage === "learning" || options.allowSavedKey) && options.priority !== "background"
    && [...pool.checks.values()].every(check => check.status === "unchecked");
  if (!pool.ready && !firstUse) throw new GeminiFailure(GEMINI_CONNECTION_REQUIRED, undefined, [], undefined, false);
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
  // Never sleep or cycle through the same models. Skip unavailable endpoints,
  // but spend at most one fallback on transient failures for this request.
  let transientFailures = 0;
  for (const target of modelsAtStart) {
    if (signal.aborted) throw abortError();
    if (transientFailures >= 2 || outcomes.length >= (options.maxAttempts ?? (options.priority === "background" ? 2 : Infinity))) break;
    const model = reserveModel(pool, target);
    if (!model) continue;
    if (outcomes.length) recordPerformance("gemini", "retries");
    const started = Date.now();
    const maxOutputTokens = outputCapacity;
    let finishReason: string | undefined;
    try {
      if (options.streaming) options.onStreamAttemptStart?.();
      const result = await requestModelText(apiKey, model, prompt, responseSchema, timeoutMs, maxOutputTokens, signal, options.streaming ? options.onStreamText : undefined);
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
      if (error.retryable) transientFailures++;
      const modelRetryAt = markModelFailure(pool, model, error);
      const outcome: GeminiModelOutcome = { model, ...(finishReason ? { finishReason, outputLimitReached: finishReason === "MAX_TOKENS", maxOutputTokens } : {}), stage, status: error.retryable ? "cooldown" : "failed", latencyMs: Date.now() - started, error: error.message, ...(modelRetryAt ? { retryAt: new Date(modelRetryAt).toISOString() } : {}) };
      outcomes.push(outcome);
      onProgress?.({ type: "model", outcome });
      const accessStatus = terminalAccessStatus(error);
      if (accessStatus) {
        pool.ready = false;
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

function snapshotNoveltySignature(value: FactNoveltySignature): FactNoveltySignature {
  return Object.freeze({
    ...value,
    detailMarkers: Object.freeze([...value.detailMarkers]),
    topicPath: Object.freeze([...value.topicPath]),
    evidenceKeys: Object.freeze([...value.evidenceKeys])
  }) as unknown as FactNoveltySignature;
}

function snapshotFactMemory(value: FactMemory): FactMemory {
  return Object.freeze({
    ...value,
    topicPath: Object.freeze([...value.topicPath]),
    sourceUrls: Object.freeze([...value.sourceUrls]),
    ...(value.evidence ? { evidence: Object.freeze([...value.evidence]) } : {}),
    ...(value.evidenceKeys ? { evidenceKeys: Object.freeze([...value.evidenceKeys]) } : {}),
    ...(value.evidenceSections ? { evidenceSections: Object.freeze([...value.evidenceSections]) } : {})
  }) as unknown as FactMemory;
}

function createGenerationOperationContext(input: {
  topicPaths: Array<{ path: string[]; weight: number; difficulty?: Difficulty; slotId?: string }>;
  targetCount: number;
  sentenceCount: number;
  settings: FeedSettings;
  learningProfile: LearningProfile;
  avoid: Array<FactMemory | FactAvoidKey | FactNoveltySignature | string>;
  rabbitHole?: string | null;
  factAngle: FactAngle;
}): GenerationOperationContext {
  const settings = Object.freeze({ ...input.settings });
  const fallbackDifficulty = normalizeDifficulty(settings.obscurity);
  const selectedTopicPaths = Object.freeze(input.topicPaths.map(topic => Object.freeze([...topic.path])));
  const suppliedTopicQueries = Object.freeze(selectedTopicPaths.map(path => preparePriorFactTopicQuery(path)));
  const targetByInput = new Map<number, Difficulty>();
  const assignments = Object.freeze(Array.from({ length: input.targetCount }, (_, index) => {
    const suppliedIndex = index % input.topicPaths.length;
    const supplied = input.topicPaths[suppliedIndex];
    const path = selectedTopicPaths[suppliedIndex];
    let target = targetByInput.get(suppliedIndex);
    if (target === undefined) {
      target = supplied.difficulty ?? getTopicLearningProfile(input.learningProfile, [...path], fallbackDifficulty).targetDifficulty;
      targetByInput.set(suppliedIndex, target);
    }
    if (!Number.isInteger(target) || target < 1 || target > 10) throw new RangeError("A batch slot has an unsupported difficulty target.");
    return Object.freeze({
      index,
      slotId: supplied.slotId,
      weight: supplied.weight,
      path,
      target,
      priorClaimTopic: suppliedTopicQueries[suppliedIndex]
    });
  }));
  const priorMemory = Object.freeze(normalizeAvoidMemory(input.avoid).map(snapshotFactMemory));
  const compactNoveltySignatures = Object.freeze(input.avoid.filter(isFactNoveltySignature).map(snapshotNoveltySignature));
  const noveltyHistory = Object.freeze([...priorMemory, ...compactNoveltySignatures]) as readonly NoveltyInput[];
  const priorAvoidKeys = Object.freeze([...normalizeAvoidKeys(input.avoid)]);
  const angle = Object.freeze({ ...factAngleDefinition(input.factAngle) });
  return Object.freeze({
    targetCount: input.targetCount,
    sentenceCount: input.sentenceCount,
    assignments,
    selectedTopicPaths,
    settings,
    rabbitHole: input.rabbitHole,
    factAngle: input.factAngle,
    angle,
    priorMemory,
    compactNoveltySignatures,
    noveltyHistory,
    priorAvoidKeys
  });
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
    const ids = { type: "ARRAY", items: text };
    const anchor = { type: "OBJECT", properties: {
      field: { type: "STRING", enum: ["title", "hook", "body"] }, sentenceIndex: { type: "INTEGER" }
    }, required: ["field"] };
    return { type: "OBJECT", properties: {
      status: { type: "STRING", enum: ["grounded", "needs_evidence", "duplicate", "angle_unavailable"] },
      title: text, hook: text, claim: text, claimEvidenceIds: ids,
      sentences: { type: "ARRAY", items: text, minItems: sentenceCount, maxItems: sentenceCount },
      evidence: { type: "ARRAY", items: { type: "OBJECT", properties: {
        sentence: { type: "INTEGER" }, evidenceIds: ids
      }, required: ["sentence", "evidenceIds"] } },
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

type CardPassage = GroundingEvidence & { source: WikipediaSource };

// Catalog labels can be generic subtopics or use a different naming convention
// from the article. Keep the subject in the lookup for both generation paths.
function articleForTopic(path: readonly string[]): string {
  const mapped = mappedTopicArticle(path);
  if (mapped) return mapped;
  const subject = subtopicSubject(path);
  if (subject) return articleForTopic(subject);
  const leaf = path.at(-1)!.trim();
  const parent = path.at(-2);
  const category = path.at(-3);
  if (parent && (category === "Presidents" || category === "Vice Presidents") && /\(\d{4}/.test(parent)) {
    return parent.replace(/\s*\(\d{4}.*$/, "");
  }
  if (category && parent === "Political Institutions and Parties") return placeArticle("Politics", category);
  if (category && parent === "Leaders and Governments" && /Leaders|Governments/.test(leaf)) return placeArticle("Politics", category);
  if (category && parent === "Major Political Events") {
    if (leaf === "Modern Government and Elections") return placeArticle("Politics", category);
    if (/^(State Formation and Constitutional Change|Major Wars and Political Crises|Political Parties and Social Movements|Decolonization and International Relations)$/.test(leaf)) return placeArticle("History", category);
  }
  if (path.includes("U.S. Political History")) {
    if (parent && (category === "Governors" || category === "Local Histories")) return placeArticle("History", parent);
    if (parent && category === "Cabinet" && /^(Institutional History|Secretaries and Leadership|Major Decisions and Controversies)$/.test(leaf)) {
      return parent.startsWith("Secretary") ? "United States " + parent.split(" and Secretary")[0]
        : parent.startsWith("Attorney General") ? "United States Attorney General" : "Cabinet of the United States";
    }
    const congress = leaf.match(/^(\d+(?:st|nd|rd|th)) Congress \(\d{4}/);
    if (congress) return congress[1] + " United States Congress";
    const presidential = leaf.match(/^Presidential Election (\d{4})$/);
    if (presidential) return (presidential[1] === "1789" ? "1788–89" : presidential[1]) + " United States presidential election";
    const general = leaf.match(/^General Election Cycle (\d{4})/);
    if (general) return general[1] + " United States elections";
  }
  return leaf.replace(/^(House|Senate) Election Cycle (\d{4})(.*)$/i, (_, chamber, year, suffix) =>
    year + suffix + " United States " + (chamber === "House" ? "House of Representatives" : "Senate") + " elections");
}

// A disambiguation list is not evidence. Only follow a unique title supported by
// the surrounding catalog topic, never an arbitrary first meaning.
function matchingArticle(source: WikipediaSource, path: readonly string[]) {
  if (!source.extract || !/may (?:also )?refer to:/i.test(source.extract.slice(0, 250))) return;
  const subject = normalizedText(source.title);
  const context = normalizedText(path.slice(-3, -1).join(" ")).split(" ").filter(word => word.length >= 4);
  const matches = source.extract.split("\n").map(line => line.split(/, | — /)[0].trim()).filter(title => {
    if (title.length > 100 || /[|{}<>:]/.test(title)) return false;
    const name = normalizedText(title);
    if (!name.startsWith(subject + " ")) return false;
    const suffix = name.slice(subject.length + 1).split(" ");
    return context.some(word => suffix.includes(word));
  });
  return matches.length === 1 ? matches[0] : undefined;
}

async function findCardPassages(slot: GenerationAssignment, count: number, used: ReadonlySet<string>, signal: AbortSignal, useModel: boolean) {
  const title = articleForTopic(slot.path);
  const leaf = slot.path.at(-1)!.trim();
  const passages: CardPassage[] = [];
  function collect(source: WikipediaSource) {
    if (!source.extract || /may (?:also )?refer to:/i.test(source.extract.slice(0, 250))) return;
    for (const {section, quote} of topicPassages(source.extract, leaf, slot.target, count)) {
      const key = hashFactKey([source.canonicalUrl ?? source.url, normalizedText(section), normalizedText(quote)].join("|"));
      if (used.has("e:" + key) || passages.some(item => item.quote === quote)) continue;
      passages.push({source: {...source, extract: `[Section: ${section}]\n${quote}`}, section, quote, sourceIndex: 0});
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
  if (useModel) for (const source of sources) collect(source);
  return { sources, passages };
}

function publishableCard(fact: GroundedFact, slot: GenerationAssignment, passage: CardPassage, sentenceCount: number, model: string): FactCard {
  if (fact.status === "angle_unavailable") throw new Error("The passage cannot support this fact angle.");
  if (fact.status === "duplicate") throw new Error("This fact repeats another fact.");
  if (fact.status !== "grounded") throw new Error("More evidence is needed.");
  const references = new Map([["p1", passage]]);
  const claim = restoreEvidenceReferences([{ sentence: 0, evidenceIds: fact.claimEvidenceIds }], references, sentenceCount);
  const draft: GroundedDraft = {
    title: fact.title ?? "", hook: fact.hook ?? "", claim: fact.claim ?? "",
    claimEvidence: claim.map(item => item.quote), sentences: fact.sentences ?? [],
    evidence: restoreEvidenceReferences(fact.evidence, references, sentenceCount)
  };
  validateDraft(draft, [passage.source], sentenceCount, slot.target);
  const generatedAt = new Date().toISOString();
  const card: FactCard = {
    id: "gemini-" + Date.now() + "-" + slot.index + "-" + Math.random().toString(36).slice(2, 8),
    hook: draft.hook.replace(/[.]+$/, ""), title: draft.title, body: draft.sentences.join(" "),
    sentences: draft.sentences, sentenceCount: normalizeSentenceLength(sentenceCount), claim: draft.claim,
    evidence: draft.evidence, topicPath: [...slot.path],
    sources: [{ ...passage.source, canonicalUrl: passage.source.canonicalUrl ?? passage.source.url,
      url: wikipediaEvidenceLink(passage.source.url, passage.quote) }],
    difficulty: slot.target, obscurity: slot.target,
    accent: ["blue", "lilac", "mint", "sand", "coral"][slot.index % 5] as FactCard["accent"],
    createdAt: generatedAt, provenance: { provider: "gemini", model, generatedAt }
  };
  card.followUpQuestions = createSavedFollowUpQuestions(fact.followUpQuestions, card);
  card.chronology = createSavedCardChronology(fact.chronology, card);
  card.locations = createSavedCardLocations(fact.locations, card);
  return card;
}

type FactRequest = { apiKey: string; allowSavedKey?: boolean; sessionId?: string; topicPaths: Array<{ path: string[]; weight: number; difficulty?: Difficulty; slotId?: string }>; settings: FeedSettings; learningProfile: LearningProfile; avoid: Array<FactMemory | FactAvoidKey | FactNoveltySignature | string>; rabbitHole?: string | null; factAngle?: FactAngle; requestedCount?: number; signal?: AbortSignal; onProgress?: (event: GeminiProgressEvent) => void };

/** Provider-only entry point for model diagnostics and prompt evaluation. */
export function generateGeminiFacts(request: FactRequest) {
  return generateFacts(request, false);
}

export function generateFeedFacts(request: FactRequest) {
  return generateFacts(request, true);
}

async function generateFacts({ apiKey, allowSavedKey = false, sessionId = "default-session", topicPaths, settings, learningProfile, avoid, rabbitHole, factAngle: requestedFactAngle, requestedCount = DEFAULT_CARD_GENERATION_COUNT, signal, onProgress }: FactRequest, allowExcerpts: boolean): Promise<GeminiGenerationResult> {
  const factAngle = normalizeFactAngle(requestedFactAngle);
  if (!allowExcerpts && !apiKey.trim()) throw new GeminiFailure("Paste your Gemini API key in Settings to generate a fresh card.", undefined, [], undefined, false);
  if (!topicPaths.length) throw new GeminiFailure("Choose at least one topic before generating a card.", undefined, [], undefined, false);
  const cards: FactCard[] = [];
  const outcomes: GeminiModelOutcome[] = [];
  if (!Number.isFinite(requestedCount)) throw new RangeError("Choose a valid number of cards.");
  const targetCount = Math.max(1, Math.min(MAX_FACTS_PER_BATCH, Math.round(requestedCount)));
  if (!validStableBatchAssignments(topicPaths, targetCount)) throw new RangeError("Generation slot assignments must contain one verified path, difficulty and stable ID for every requested card.");
  const suppliedSlotIds = topicPaths.map(topic => topic.slotId).filter((id): id is string => typeof id === "string");
  if (suppliedSlotIds.length && (suppliedSlotIds.length !== targetCount || new Set(suppliedSlotIds).size !== suppliedSlotIds.length || suppliedSlotIds.some(id => !id.trim() || id.length > 160))) {
    throw new RangeError("Generation slot assignments must have unique stable IDs for every requested card.");
  }
  const sentenceCount = normalizeSentenceLength(settings.sentenceLength);
  const context = createGenerationOperationContext({ topicPaths, targetCount, sentenceCount, settings, learningProfile, avoid, rabbitHole, factAngle });
  const novelty = new FactNoveltyIndex(context.noveltyHistory);
  const prior = new PriorFactClaimSelector(context.noveltyHistory);
  const used = new Set(context.priorAvoidKeys);
  const diagnostics = new ValidationDiagnostics();
  const slotMappings: GeminiGenerationResult["slotMappings"] = [];
  const emit = (event: GeminiProgressEvent) => {
    if (event.type === "model") outcomes.push(event.outcome);
    onProgress?.(event);
  };
  if (signal?.aborted) throw abortError();
  const pool = apiKey.trim() ? await poolFor(apiKey, sessionId) : undefined;
  const firstUse = allowExcerpts && allowSavedKey && pool && [...pool.checks.values()].every(check => check.status === "unchecked");
  let useModel = Boolean(pool && (pool.ready || firstUse) && (!allowExcerpts || pool.pauseFactsUntil <= Date.now()));
  if (!useModel && !allowExcerpts) throw new GeminiFailure(GEMINI_CONNECTION_REQUIRED, undefined, [], undefined, false);
  let lastError = "";
  let consecutiveFailures = 0;
  let busy = false;

  for (const slot of context.assignments) {
    if (signal?.aborted) throw abortError();
    emit({ type: "slot-start", slot: slot.index, requested: targetCount });
    // Bound the entire lookup, including any redirects and search fallback.
    const lookup = new AbortController();
    const stopLookup = () => lookup.abort();
    signal?.addEventListener("abort", stopLookup, { once: true });
    const timer = setTimeout(stopLookup, CARD_SOURCE_TIMEOUT_MS);
    let passages: CardPassage[];
    let sources: WikipediaSource[];
    try {
      ({ passages, sources } = await findCardPassages(slot, sentenceCount, used, lookup.signal, useModel));
    } catch (error) {
      if (signal?.aborted) throw abortError();
      if (allowExcerpts) {
        lastError = "Wikipedia couldn’t load " + slot.path.at(-1) + ". Retry to continue.";
        emit({type: "slot-error", slot: slot.index, error: lastError});
        if (++consecutiveFailures >= 2) break;
        continue;
      }
      if (!lookup.signal.aborted) throw error;
      throw new GeminiFailure("Wikipedia took too long to supply evidence. Retry to continue from this card.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stopLookup);
    }
    if (signal?.aborted) throw abortError();
    lastError = "Wikipedia had no suitable passage for " + slot.path.at(-1) + ".";
    let card: FactCard | undefined;
    function accept(draft: FactCard) {
      const memory = rememberFact(draft);
      const keys = factAvoidKeySet(memory);
      if (novelty.findDuplicate(memory) || [...keys].some(key => used.has(key) && (draft.provenance?.provider === "wikipedia" || !key.startsWith("e:")))) return false;
      novelty.add(memory);
      prior.add(memory);
      keys.forEach(key => used.add(key));
      return true;
    }
    if (useModel && passages.length) {
      // One shared deadline includes queue time, model fallback and any correction.
      // A user cancellation must never be converted into an excerpt.
      const controller = new AbortController();
      const stop = () => controller.abort();
      signal?.addEventListener("abort", stop, { once: true });
      const deadline = allowExcerpts ? setTimeout(stop, CARD_MODEL_TIMEOUT_MS) : undefined;
      try {
        // The feed already has the original text. Only provider diagnostics need a correction pass.
        const limit = allowExcerpts ? 1 : 2;
        const before = outcomes.length;
        for (let attempt = 0; passages.length && outcomes.length - before < limit; attempt++) {
          const passage = passages[attempt] ?? passages[0];
          const prompt = buildFactCardPrompt({ single: true, sentenceCount, difficulties: [slot.target], rules: [context.angle.instruction], fields: [
            { label: "Fact angle", value: context.angle.label },
            { label: "Topic path", value: slot.path, reference: true },
            { label: "Optional thread context", value: context.rabbitHole, reference: true },
            { label: "Surprise mode", value: context.settings.surpriseMe ? "Choose a surprising example within the selected fact angle and assigned topic." : undefined },
            { label: "Avoid repeating", value: prior.selectPrepared([slot.priorClaimTopic], 4, 600), reference: true },
            { label: "Correction", value: attempt ? lastError : undefined },
            { label: "Wikipedia evidence", value: [{id: "p1", title: passage.source.title, section: passage.section, text: passage.quote}], reference: true }
          ] });
          const result = await requestStructured<GroundedFact>(apiKey, sessionId, prompt, cardSchema(sentenceCount), "grounding",
            12_000 + Math.max(0, sentenceCount - 3) * 1_000, controller.signal, emit, {maxOutputTokens: 2048 + sentenceCount * 256, allowSavedKey: Boolean(firstUse), maxAttempts: limit - (outcomes.length - before)});
          if (controller.signal.aborted) throw abortError();
          try {
            const draft = publishableCard(result.value, slot, passage, sentenceCount, result.resolvedModel ?? result.model);
            if (!accept(draft)) throw new Error("This fact has already been shown.");
            card = draft;
            break;
          } catch (error) {
            lastError = diagnostics.record("grounding", slot.index, classifyFailure(error).message);
            // A second identical passage cannot fix insufficient evidence.
            if (result.value.status !== "grounded" && passages.length === 1) break;
          }
        }
      } catch (error) {
        if (signal?.aborted) throw abortError();
        if (!allowExcerpts || (!controller.signal.aborted && !(error instanceof GeminiFailure))) throw error;
      } finally {
        clearTimeout(deadline);
        signal?.removeEventListener("abort", stop);
      }
      if (!card) {
        useModel = false;
        // Continue learning should not immediately repeat a slow or unusable request.
        if (pool && allowExcerpts) pool.pauseFactsUntil = Date.now() + MODEL_COOLDOWN_MS;
      }
    }
    if (signal?.aborted) throw abortError();
    if (!card && allowExcerpts) {
      for (const source of sources) {
        const choices = excerptChoices(source, slot.path.at(-1)!, sentenceCount, slot.target, context.factAngle);
        for (const choice of choices) {
          const draft = excerptCard(source, choice, slot);
          if (accept(draft)) { card = draft; break; }
        }
        if (card) break;
      }
      if (!card) {
        const delay = !sources.length ? wikipediaBusyMessage() : undefined;
        busy ||= Boolean(delay);
        lastError = delay ?? "No new readable Wikipedia passage for " + slot.path.at(-1) + ". Try another topic.";
      }
    }
    if (!card) {
      emit({ type: "slot-error", slot: slot.index, error: lastError });
      if (!allowExcerpts && passages.length && ++consecutiveFailures >= 2) break;
      continue;
    }
    consecutiveFailures = 0;
    cards.push(card);
    if (slot.slotId) slotMappings.push({ slotId: slot.slotId, cardId: card.id });
    emit({ type: "card", slot: slot.index, slotId: slot.slotId, card });
    // Let React render and process Stop before starting another lookup.
    if (slot.index + 1 < targetCount) await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (!cards.length) {
    const failure = new GeminiFailure((busy && wikipediaBusyMessage()) || lastError, undefined, outcomes);
    failure.validationDiagnostics = diagnostics.snapshot();
    throw failure;
  }
  const partial = cards.length < targetCount;
  return { cards, slotMappings, validationDiagnostics: diagnostics.snapshot(), modelOutcomes: outcomes,
    requestedCount: targetCount, completedCount: cards.length, partial, failedJobs: targetCount - cards.length,
    retryable: partial, retryGuidance: partial ? (busy && wikipediaBusyMessage()) || "Your verified cards are ready. Retry to fill only the missing cards." : undefined };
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
      const article = await resolveWikipediaArticle(source.title, signal);
      extract = article?.extract?.trim() ?? "";
    }
    return extract ? { source: { title: source.title, url: source.canonicalUrl ?? source.url, canonicalUrl: source.canonicalUrl ?? source.url }, originalIndex: sourceIndex, extract } : undefined;
  }));
  const available = resolved.filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!available.length) throw new GeminiFailure("The cited Wikipedia passages could not be loaded to explain these terms.", undefined, [], undefined, true);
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
  const missingOriginalTitles = card.sources.filter(source => !cachedTitles.has(source.title.toLocaleLowerCase())).map(source => source.title);
  const [fetchedOriginals, questionSources] = await Promise.all([
    missingOriginalTitles.length ? resolveWikipediaSources(missingOriginalTitles, 3, signal, { includeImages: false }) : Promise.resolve([]),
    action === "question" && effectiveQuestion ? resolveWikipediaSources([effectiveQuestion], 2, signal, { includeImages: false }) : Promise.resolve([])
  ]);
  const originalSources = [
    ...cachedOriginals,
    ...fetchedOriginals.map(source => ({ ...source, extract: selectEvidence(source.extract ?? "", card.title + " " + card.body, 5) }))
  ];
  const originalUrls = new Set(originalSources.map((source) => source.canonicalUrl ?? source.url));
  const sources = Array.from(new Map([...originalSources, ...questionSources].map((source) => [source.canonicalUrl ?? source.url, source])).values()).slice(0, 5);
  if (!sources.length) throw new GeminiFailure("Wikipedia did not return the cited pages for this fact.", undefined, [], undefined, true);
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
    pool.pauseFactsUntil = 0;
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
