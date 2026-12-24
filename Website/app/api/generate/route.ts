import { readFile } from "node:fs/promises";
import path from "node:path";
import { describeGeminiError, generateFeedFact, geminiFailureDetails } from "@/lib/gemini";
import type { FactAvoidKey, FactMemory } from "@/lib/fact-quality";
import type { FactNoveltySignature } from "@/lib/fact-novelty";
import { isFactAngle, normalizeFactAngle } from "@/lib/fact-angle";
import { setHealthTopicReader, WikipediaBusyError } from "@/lib/wikipedia";
import type { Difficulty, FeedSettings, LearningProfile } from "@/lib/types";
import { NextResponse } from "next/server";

type GenerateBody = {
  topic?: { path: string[]; difficulty?: Difficulty };
  settings?: FeedSettings;
  learningProfile?: LearningProfile;
  avoid?: Array<FactNoveltySignature | FactMemory | FactAvoidKey | string>;
  rabbitHole?: string | null;
  factAngle?: string;
  index?: number;
  quick?: boolean;
};

setHealthTopicReader(async () => JSON.parse(await readFile(path.join(process.cwd(), "public", "medlineplus.json"), "utf8")));

/** One request writes one card. */
export async function POST(request: Request) {
  try {
    const body = await request.json() as GenerateBody;
    if (body.factAngle !== undefined && !isFactAngle(body.factAngle)) return NextResponse.json({ error: "Choose a supported fact angle before generating a card." }, { status: 400 });
    const result = await generateFeedFact({
      apiKey: request.headers.get("x-gemini-api-key")?.trim() ?? "",
      allowSavedKey: true,
      sessionId: request.headers.get("x-learned-media-session")?.trim() || "browser-session",
      topic: body.topic ?? { path: [] },
      settings: body.settings ?? { obscurity: 5, displayMode: "picture-text", sentenceLength: 3, surpriseMe: false },
      learningProfile: body.learningProfile ?? {},
      avoid: body.avoid ?? [],
      rabbitHole: body.rabbitHole,
      factAngle: normalizeFactAngle(body.factAngle),
      index: body.index,
      quick: body.quick === true,
      signal: request.signal
    });
    return NextResponse.json(result);
  } catch (error) {
    const failure = error as { validationDiagnostics?: unknown };
    const { status, outcomes } = geminiFailureDetails(error);
    return NextResponse.json({ error: describeGeminiError(error), modelOutcomes: outcomes, modelStatus: status, validationDiagnostics: failure.validationDiagnostics ?? [], retryAfterMs: error instanceof WikipediaBusyError ? error.retryAfterMs : undefined }, { status: 502 });
  }
}
