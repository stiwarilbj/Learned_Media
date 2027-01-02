"use client";
import { DownloadCardMenuItem } from "./CardDownloads";

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { DIFFICULTY_LABELS } from "@/lib/recommendations";
import type { AnswerStructure, CardExplanationMode, DisplayMode, FactCard as FactCardType, FactCardAction, QuestionInstructionPreference, SavedCardLocations, WikipediaSource } from "@/lib/types";
import { ANSWER_STRUCTURES, answerStructureLabel, normalizeAnswerStructure, resolveQuestionInstructions } from "@/lib/answer-structure";
import { resolveWikipediaCoordinates } from "@/lib/wikipedia";
import { originalArticle, sourceSite } from "@/lib/card-sources";
import { answerRelevance, sourceRelevance } from "@/lib/relevance";
import { buildSourceSpotlightModel, locatePassageContext, longestSharedPhraseRange, passageFor, sourceLink, sourceSpotlightContextKey } from "@/lib/source-spotlight";
import { getSourceSpotlightState, setSourceSpotlightState, subscribeSourceSpotlight, updateSourceSpotlightState, type SpotlightContextState } from "@/lib/source-spotlight-state";
import { cardExplanationFingerprint, getCardExplanationSelection, setCardExplanationSelection, subscribeCardExplanationSelection } from "@/lib/card-explanations";
import { buildCardRevealModelForCard, getCardRevealProgress, revealCardThroughSentence, revealNextCardSentence, showAllCardSentences, startCardReveal, subscribeCardRevealProgress } from "@/lib/card-reveal";
import { getCardFollowUpQuestions } from "@/lib/card-follow-ups";
import { cardGlossaryFingerprint, getCardGlossaryPanelOpen, getVisibleCardGlossaryEntries, normalizeCardGlossary, setCardGlossaryPanelOpen, subscribeCardGlossaryPanel } from "@/lib/card-glossary";
import { cardChronologyFingerprint, getCardChronologyEvents, getCardChronologyPanelOpen, setCardChronologyPanelOpen, subscribeCardChronologyPanel } from "@/lib/card-chronology";
import { attachVerifiedLocationCoordinates, cardLocationsFingerprint, getCardLocationPanelOpen, getCardLocationPanelState, getVisibleCardLocations, layoutPocketMap, loadCountryOutlines, setCardLocationPanelOpen, setCardLocationPanelState, subscribeCardLocationPanel, wikiArticleUrl, type CountryOutlines } from "@/lib/card-locations";
import { Icon } from "./icons";
import { CachedCardImage } from "./CachedCardImage";
import type { TopicDetourProgress } from "@/lib/topic-detours";

type FactCardProps = {
  card: FactCardType;
  workspaceId: string;
  displayMode: DisplayMode;
  revealGradually: boolean;
  learnLoading?: boolean;
  questionLoading?: boolean;
  learnError?: string;
  questionError?: string;
  questionDraft?: string;
  questionDetailed?: boolean;
  questionStructure?: AnswerStructure;
  questionStructureRevision?: number;
  questionInstructionPreference?: QuestionInstructionPreference;
  questionInstructionRevision?: number;
  adaptationLoading?: boolean;
  glossaryLoading?: boolean;
  adaptationErrors: Record<string, string | undefined>;
  hasGeminiKey?: boolean;
  onAction: (id: string, action: FactCardAction) => void;
  onLearnMore: (id: string) => void;
  onAskQuestion: (id: string, question: string, detailed: boolean, structure: AnswerStructure, structureRevision: number, instructionPreference: QuestionInstructionPreference, instructionRevision: number) => void;
  onQuestionDraft: (id: string, value: string) => void;
  onQuestionDetailed: (id: string, value: boolean) => void;
  onQuestionStructure: (id: string, value: AnswerStructure) => void;
  onQuestionInstructionPreference: (id: string, value: QuestionInstructionPreference) => void;
  onAdaptExplanation: (id: string, mode?: CardExplanationMode) => void;
  onExplainTerms: (id: string) => void;
  onCancelGlossary: (id: string) => void;
  onLocationsResolved: (id: string, locations: SavedCardLocations) => void;
  onOpenSettings: () => void;
  detourSlot?: number;
  onThreeMore: (id: string) => void;
  onDetourProgress?: (id: string, progress: TopicDetourProgress) => void;
};

function updateContext(workspaceId: string, cardId: string, sentenceIndex: number, contextKey: string, next: SpotlightContextState) {
  updateSourceSpotlightState(workspaceId, cardId, (current) => {
    if (!current || current.sentenceIndex !== sentenceIndex || !current.expandedEvidence.includes(contextKey)) return current;
    return { ...current, contexts: { ...current.contexts, [contextKey]: next } };
  });
}

function SourceCredit({ source }: { source?: WikipediaSource }) {
  const { credit, license } = sourceSite(source);
  return <span>Adapted from {credit} · {license === "Public domain" ? license : <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">{license}</a>}</span>;
}

/** How closely the passage matches the card's topic. Reading it needs no model, so every source has a score. */
function RelevanceScore({ card, source, sourceIndex, text }: { card: FactCardType; source: WikipediaSource; sourceIndex?: number; text?: string }) {
  const score = text === undefined ? sourceRelevance(card, source, sourceIndex) : answerRelevance(card, source, text), topic = card.topicPath.at(-1);
  return <span className="source-relevance" title={text ? "Relevance score: how well this article covers the text above" : `Relevance score: how closely this article and passage match${topic ? ` “${topic}”` : " your topic"}`}>Relevance {score}%</span>;
}

/** A source under an answer, an explanation or a glossary entry. The link opens the sentence that comes closest to the text. */
function AnswerSource({ card, source, text }: { card: FactCardType; source: WikipediaSource; text: string }) {
  const passage = useMemo(() => passageFor(card, source, text), [card, source, text]);
  return <span className="source-link-controls"><a href={sourceLink(source, passage)} target="_blank" rel="noreferrer" title={`Open this fact on ${sourceSite(source).name}`}>{source.title}<Icon name="external" size={11} /></a><RelevanceScore card={card} source={source} text={text} /></span>;
}

function EvidenceContextLoader({ workspaceId, cardId, sentenceIndex, expanded, evidenceIndex, source, quote, section, status }: {
  workspaceId: string;
  cardId: string;
  sentenceIndex: number;
  expanded: boolean;
  evidenceIndex: number;
  source: WikipediaSource;
  quote: string;
  section?: string;
  status?: SpotlightContextState;
}) {
  useEffect(() => {
    if (!expanded || status && status.status !== "idle") return;
    const controller = new AbortController();
    const contextKey = sourceSpotlightContextKey(evidenceIndex);
    updateContext(workspaceId, cardId, sentenceIndex, contextKey, { status: "loading" });
    const stored = locatePassageContext(source.extract, quote, section);
    const enoughStoredContext = stored.status === "found" && stored.before && stored.after;
    const load = enoughStoredContext
      ? Promise.resolve(stored)
      : originalArticle(source, controller.signal).then((article) => locatePassageContext(article?.extract, quote, section));
    load.then((context) => {
      if (controller.signal.aborted) return;
      updateContext(workspaceId, cardId, sentenceIndex, contextKey, context.status === "found"
        ? { status: "ready", before: context.before, after: context.after }
        : { status: "unverified" });
    }).catch(() => {
      if (controller.signal.aborted) return;
      updateContext(workspaceId, cardId, sentenceIndex, contextKey, { status: "error" });
    });
    return () => {
      controller.abort();
      updateSourceSpotlightState(workspaceId, cardId, (current) => {
        if (!current || current.sentenceIndex !== sentenceIndex || current.contexts[contextKey]?.status !== "loading") return current;
        return { ...current, contexts: { ...current.contexts, [contextKey]: { status: "idle" } } };
      });
    };
  }, [cardId, evidenceIndex, expanded, quote, section, source, status?.status === "idle" ? status.attempt : undefined, sentenceIndex, workspaceId]);
  return null;
}

export const FactCard = memo(function FactCard({ card, workspaceId, displayMode, revealGradually, learnLoading, questionLoading, learnError, questionError, questionDraft, questionDetailed, questionStructure, questionStructureRevision = 0, questionInstructionPreference = "written", questionInstructionRevision = 0, adaptationLoading, glossaryLoading, adaptationErrors, hasGeminiKey, onAction, onLearnMore, onAskQuestion, onQuestionDraft, onQuestionDetailed, onQuestionStructure, onQuestionInstructionPreference, onAdaptExplanation, onExplainTerms, onCancelGlossary, onLocationsResolved, onOpenSettings, detourSlot, onThreeMore, onDetourProgress }: FactCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [questionFocused, setQuestionFocused] = useState(false);
  const [followUpDismissed, setFollowUpDismissed] = useState(false);
  const [difficultyMenuOpen, setDifficultyMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [learnMenuOpen, setLearnMenuOpen] = useState(false);
  const [answerOptionsOpen, setAnswerOptionsOpen] = useState(false);
  const difficultyPickerRef = useRef<HTMLDivElement>(null);
  const difficultyTriggerRef = useRef<HTMLButtonElement>(null);
  const difficultyMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreMenuItemsRef = useRef<HTMLDivElement>(null);
  const learnMenuRef = useRef<HTMLDivElement>(null);
  const learnMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const learnMenuItemsRef = useRef<HTMLDivElement>(null);
  const answerOptionsRef = useRef<HTMLDivElement>(null);
  const answerOptionsTriggerRef = useRef<HTMLButtonElement>(null);
  const answerOptionsMenuRef = useRef<HTMLDivElement>(null);
  const glossaryHeadingRef = useRef<HTMLSpanElement>(null);
  const chronologyHeadingRef = useRef<HTMLHeadingElement>(null);
  const locationHeadingRef = useRef<HTMLHeadingElement>(null);
  const locationTriggerRef = useRef<HTMLButtonElement>(null);
  const locationTitleRef = useRef<HTMLHeadingElement>(null);
  const focusLocationHeadingOnOpenRef = useRef(false);
  const focusGlossaryHeadingOnOpenRef = useRef(false);
  const focusChronologyHeadingOnOpenRef = useRef(false);
  const questionBoxRef = useRef<HTMLDivElement>(null);
  const questionInputRef = useRef<HTMLInputElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const explanationMode = useSyncExternalStore(
    (listener) => subscribeCardExplanationSelection(workspaceId, card.id, listener),
    () => getCardExplanationSelection(workspaceId, card.id),
    () => undefined
  );
  const spotlight = useSyncExternalStore(
    (listener) => subscribeSourceSpotlight(workspaceId, card.id, listener),
    () => getSourceSpotlightState(workspaceId, card.id),
    () => undefined
  );
  const triggerRefs = useRef(new Map<string, HTMLButtonElement>());
  const spotlightModel = useMemo(() => buildSourceSpotlightModel(card), [card]);
  const revealModel = useMemo(() => buildCardRevealModelForCard(card, spotlightModel.mapped ? spotlightModel.sentences : undefined), [card, spotlightModel]);
  const revealProgress = useSyncExternalStore(
    (listener) => subscribeCardRevealProgress(workspaceId, card.id, listener),
    () => getCardRevealProgress(workspaceId, card.id, revealModel),
    () => undefined
  );
  const graduallyRevealing = !revealProgress?.complete && (Boolean(revealProgress) || revealGradually);
  const visibleSentenceCount = graduallyRevealing ? revealProgress?.visibleCount ?? 0 : revealModel.sentences.length;
  const question = questionDraft ?? card.question ?? "";
  const followUpQuestions = useMemo(() => getCardFollowUpQuestions(card), [card]);
  const showFollowUpQuestions = questionFocused && !question.trim() && !followUpDismissed && followUpQuestions.length > 0;
  const detailed = questionDetailed ?? Boolean(card.questionDetailed);
  const selectedStructure = normalizeAnswerStructure(questionStructure);
  const questionInstruction = useMemo(() => resolveQuestionInstructions(question, detailed, selectedStructure, questionInstructionPreference), [detailed, question, questionInstructionPreference, selectedStructure]);
  const showImage = displayMode === "picture-text";
  const reportDetourProgress = useCallback(() => {
    if (detourSlot === undefined || !onDetourProgress) return;
    const article = articleRef.current;
    if (!article) return;
    const host = document.querySelector<HTMLElement>(".main-scroll");
    const overflowY = host ? getComputedStyle(host).overflowY : "";
    const scrollHost = host && (overflowY === "auto" || overflowY === "scroll") ? host : null;
    const articleBounds = article.getBoundingClientRect();
    const rootTop = scrollHost?.getBoundingClientRect().top ?? 0;
    const rootBottom = scrollHost?.getBoundingClientRect().bottom ?? window.innerHeight;
    if (articleBounds.bottom <= rootTop) onDetourProgress(card.id, "passed");
    else if (articleBounds.top < rootBottom && articleBounds.bottom > rootTop) {
      onDetourProgress(card.id, articleBounds.bottom <= rootBottom ? "bottom" : "visible");
    }
  }, [card.id, detourSlot, onDetourProgress]);
  useEffect(() => {
    if (detourSlot === undefined || !onDetourProgress) return;
    const host = document.querySelector<HTMLElement>(".main-scroll");
    const overflowY = host ? getComputedStyle(host).overflowY : "";
    const scrollTarget: EventTarget = host && (overflowY === "auto" || overflowY === "scroll") ? host : window;
    let frame = 0;
    const onScroll = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = 0; reportDetourProgress(); });
    };
    scrollTarget.addEventListener("scroll", onScroll, { passive: true });
    frame = requestAnimationFrame(() => { frame = 0; reportDetourProgress(); });
    return () => {
      scrollTarget.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [card.id, detourSlot, onDetourProgress, reportDetourProgress]);
  const savedExplanation = explanationMode ? card.explanations?.[explanationMode] : undefined;
  const selectedExplanation = savedExplanation?.fingerprint === cardExplanationFingerprint(card) ? savedExplanation : undefined;
  const adaptationError = explanationMode ? adaptationErrors[`${card.id}:adapt:${explanationMode}`] : undefined;
  const glossaryFingerprint = useMemo(() => cardGlossaryFingerprint(card), [card]);
  const glossaryOpen = useSyncExternalStore(
    (listener) => subscribeCardGlossaryPanel(workspaceId, card.id, listener),
    () => getCardGlossaryPanelOpen(workspaceId, card.id, glossaryFingerprint),
    () => false
  );
  const savedGlossary = useMemo(() => normalizeCardGlossary(card), [card]);
  const glossaryError = adaptationErrors[`${card.id}:glossary`];
  const visibleGlossaryText = `${card.hook} ${card.title} ${graduallyRevealing ? revealModel.sentences.slice(0, visibleSentenceCount).join(" ") : card.body}`;
  const visibleGlossaryEntries = getVisibleCardGlossaryEntries(savedGlossary, visibleGlossaryText);
  const chronologyFingerprint = useMemo(() => cardChronologyFingerprint(card), [card]);
  const chronologyOpen = useSyncExternalStore(
    (listener) => subscribeCardChronologyPanel(workspaceId, card.id, listener),
    () => getCardChronologyPanelOpen(workspaceId, card.id, chronologyFingerprint),
    () => false
  );
  const chronologyEvents = useMemo(() => getCardChronologyEvents(card, visibleSentenceCount, !graduallyRevealing || visibleSentenceCount >= revealModel.sentences.length), [card, graduallyRevealing, revealModel.sentences.length, visibleSentenceCount]);
  const showChronology = chronologyEvents.length >= 2;
  const chronologyPanelOpen = chronologyOpen && showChronology;
  const locationFingerprint = useMemo(() => cardLocationsFingerprint(card), [card]);
  const cardLocations = useMemo(() => getVisibleCardLocations(card, visibleSentenceCount, !graduallyRevealing || visibleSentenceCount >= revealModel.sentences.length), [card, graduallyRevealing, revealModel.sentences.length, visibleSentenceCount]);
  const locationPanelOpen = useSyncExternalStore(
    (listener) => subscribeCardLocationPanel(workspaceId, card.id, listener),
    () => getCardLocationPanelOpen(workspaceId, card.id, locationFingerprint),
    () => false
  );
  const locationPanelState = useSyncExternalStore(
    (listener) => subscribeCardLocationPanel(workspaceId, card.id, listener),
    () => getCardLocationPanelState(workspaceId, card.id, locationFingerprint),
    () => getCardLocationPanelState(workspaceId, card.id, locationFingerprint)
  );
  const [countryOutlines, setCountryOutlines] = useState<CountryOutlines | null>(null);
  const [outlineErrorKey, setOutlineErrorKey] = useState<string | null>(null);
  const outlineError = outlineErrorKey === `${workspaceId}\u0000${card.id}`;
  const locatedPlaces = useMemo(() => cardLocations.map(place => ({ ...place, url: wikiArticleUrl(place.articleTitle) })), [cardLocations]);
  const pendingLocationTitles = locatedPlaces.filter(place => place.latitude === undefined || place.longitude === undefined).map(place => place.articleTitle);
  const pendingLocationKey = pendingLocationTitles.map(title => title.toLocaleLowerCase()).sort().join("\u0000");
  const mapLayout = useMemo(() => countryOutlines ? layoutPocketMap(countryOutlines.countries, locatedPlaces) : null, [countryOutlines, locatedPlaces]);

  useEffect(() => {
    if (!difficultyMenuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!difficultyPickerRef.current?.contains(event.target as Node)) setDifficultyMenuOpen(false);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [difficultyMenuOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!moreMenuRef.current?.contains(event.target as Node)) setMoreMenuOpen(false);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!learnMenuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!learnMenuRef.current?.contains(event.target as Node)) setLearnMenuOpen(false);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [learnMenuOpen]);

  useEffect(() => {
    if (!answerOptionsOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!answerOptionsRef.current?.contains(event.target as Node)) setAnswerOptionsOpen(false);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [answerOptionsOpen]);

  useEffect(() => {
    if (!answerOptionsOpen) return;
    const items = Array.from(answerOptionsMenuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitemradio'], [role='menuitemcheckbox']") ?? []);
    (items.find(item => item.getAttribute("role") === "menuitemradio" && item.getAttribute("aria-checked") === "true") ?? items[0])?.focus();
  }, [answerOptionsOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    moreMenuItemsRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']")?.focus();
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!learnMenuOpen) return;
    learnMenuItemsRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']")?.focus();
  }, [learnMenuOpen]);

  const spotlightOpen = Boolean(spotlight);
  useEffect(() => {
    if (!spotlightOpen) return;
    // Wait for the click itself. Closing on press would move the button being pressed.
    const closeOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (articleRef.current?.contains(target) && target.closest(".source-spotlight-panel, [data-source-spotlight-trigger]")) return;
      // Dragging to select a quotation can end outside the panel.
      if (window.getSelection()?.toString()) return;
      setSourceSpotlightState(workspaceId, card.id, undefined);
    };
    document.addEventListener("click", closeOutside);
    return () => document.removeEventListener("click", closeOutside);
  }, [card.id, spotlightOpen, workspaceId]);

  useEffect(() => {
    if (!glossaryOpen || !focusGlossaryHeadingOnOpenRef.current) return;
    focusGlossaryHeadingOnOpenRef.current = false;
    glossaryHeadingRef.current?.focus();
  }, [glossaryOpen]);

  useEffect(() => {
    if (!chronologyPanelOpen || !focusChronologyHeadingOnOpenRef.current) return;
    focusChronologyHeadingOnOpenRef.current = false;
    chronologyHeadingRef.current?.focus();
  }, [chronologyPanelOpen]);

  useEffect(() => {
    if (!locationPanelOpen || !focusLocationHeadingOnOpenRef.current) return;
    focusLocationHeadingOnOpenRef.current = false;
    locationHeadingRef.current?.focus();
  }, [locationPanelOpen]);

  useEffect(() => {
    if (!locationPanelOpen || countryOutlines || outlineError) return;
    let active = true;
    loadCountryOutlines().then(value => { if (active) setCountryOutlines(value); }).catch(() => { if (active) setOutlineErrorKey(`${workspaceId}\u0000${card.id}`); });
    return () => { active = false; };
  }, [countryOutlines, locationPanelOpen, outlineError]);

  useEffect(() => {
    if (!locationPanelOpen || !pendingLocationKey) return;
    const current = getCardLocationPanelState(workspaceId, card.id, locationFingerprint);
    if (current.requestedKey === pendingLocationKey && (current.status === "ready" || current.status === "error" || current.status === "loading")) return;
    const controller = new AbortController();
    setCardLocationPanelState(workspaceId, card.id, { fingerprint: locationFingerprint, requestedKey: pendingLocationKey, status: "loading", attempt: current.attempt });
    resolveWikipediaCoordinates(pendingLocationTitles, controller.signal).then(coordinates => {
      if (controller.signal.aborted) return;
      const saved = attachVerifiedLocationCoordinates(card, coordinates.map(place => ({ articleTitle: place.requestedTitle, latitude: place.latitude, longitude: place.longitude, broad: place.broad })));
      if (saved) onLocationsResolved(card.id, saved);
      setCardLocationPanelState(workspaceId, card.id, { fingerprint: locationFingerprint, requestedKey: pendingLocationKey, status: "ready", attempt: current.attempt });
    }).catch(error => {
      if (controller.signal.aborted || error instanceof Error && error.name === "AbortError") return;
      setCardLocationPanelState(workspaceId, card.id, { fingerprint: locationFingerprint, requestedKey: pendingLocationKey, status: "error", attempt: current.attempt });
    });
    return () => {
      controller.abort();
      const latest = getCardLocationPanelState(workspaceId, card.id, locationFingerprint);
      if (latest.status === "loading" && latest.requestedKey === pendingLocationKey) setCardLocationPanelState(workspaceId, card.id, { fingerprint: locationFingerprint, status: "idle", attempt: current.attempt });
    };
  }, [card, card.id, locationFingerprint, locationPanelOpen, locationPanelState.attempt, onLocationsResolved, pendingLocationKey, workspaceId]);

  useEffect(() => {
    if (locationPanelOpen && !cardLocations.length) {
      setCardLocationPanelOpen(workspaceId, card.id, locationFingerprint, false);
      requestAnimationFrame(() => (locationTriggerRef.current ?? locationTitleRef.current)?.focus());
    }
  }, [card.id, cardLocations.length, locationFingerprint, locationPanelOpen, workspaceId]);

  useEffect(() => {
    if (chronologyOpen && !showChronology) {
      setCardChronologyPanelOpen(workspaceId, card.id, chronologyFingerprint, false);
      if (learnMenuOpen) setLearnMenuOpen(false);
      requestAnimationFrame(() => learnMenuTriggerRef.current?.focus());
    }
  }, [card.id, chronologyFingerprint, chronologyOpen, learnMenuOpen, showChronology, workspaceId]);

  useEffect(() => {
    if (!difficultyMenuOpen) return;
    const options = Array.from(difficultyMenuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitemradio']") ?? []);
    const selected = options.find((option) => option.getAttribute("aria-checked") === "true");
    (selected ?? options[0])?.focus();
  }, [difficultyMenuOpen]);

  function chooseExplanation(mode?: CardExplanationMode) {
    setCardExplanationSelection(workspaceId, card.id, mode);
    setDifficultyMenuOpen(false);
    requestAnimationFrame(() => difficultyTriggerRef.current?.focus());
    onAdaptExplanation(card.id, mode);
  }

  function handleDifficultyMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitemradio']"));
    const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + options.length) % options.length;
    else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      setDifficultyMenuOpen(false);
      difficultyTriggerRef.current?.focus();
      return;
    }
    if (nextIndex !== undefined) {
      event.preventDefault();
      options[nextIndex]?.focus();
    }
  }

  function closeMoreMenu(restoreFocus = false) {
    setMoreMenuOpen(false);
    if (restoreFocus) requestAnimationFrame(() => moreTriggerRef.current?.focus());
  }

  function closeLearnMenu(restoreFocus = false) {
    setLearnMenuOpen(false);
    if (restoreFocus) requestAnimationFrame(() => learnMenuTriggerRef.current?.focus());
  }

  function handleLearnMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitem']"));
    const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + options.length) % options.length;
    else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      closeLearnMenu(true);
      return;
    }
    if (nextIndex !== undefined) {
      event.preventDefault();
      options[nextIndex]?.focus();
    }
  }

  function closeAnswerOptions(restoreFocus = false) {
    setAnswerOptionsOpen(false);
    if (restoreFocus) requestAnimationFrame(() => answerOptionsTriggerRef.current?.focus());
  }

  function handleAnswerOptionsKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitemradio'], [role='menuitemcheckbox']"));
    const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + options.length) % options.length;
    else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Escape") { event.preventDefault(); closeAnswerOptions(true); return; }
    if (nextIndex !== undefined) { event.preventDefault(); options[nextIndex]?.focus(); }
  }

  function chooseAnswerStructure(value: AnswerStructure) {
    onQuestionStructure(card.id, value);
    closeAnswerOptions(true);
  }

  function openGlossary() {
    closeLearnMenu();
    focusGlossaryHeadingOnOpenRef.current = true;
    setCardGlossaryPanelOpen(workspaceId, card.id, glossaryFingerprint, true);
    onExplainTerms(card.id);
  }

  function closeGlossary() {
    setCardGlossaryPanelOpen(workspaceId, card.id, glossaryFingerprint, false);
    onCancelGlossary(card.id);
    requestAnimationFrame(() => learnMenuTriggerRef.current?.focus());
  }

  function openChronology() {
    closeLearnMenu();
    focusChronologyHeadingOnOpenRef.current = true;
    setCardChronologyPanelOpen(workspaceId, card.id, chronologyFingerprint, true);
  }

  function closeChronology() {
    setCardChronologyPanelOpen(workspaceId, card.id, chronologyFingerprint, false);
    requestAnimationFrame(() => learnMenuTriggerRef.current?.focus());
  }

  function openLocationMap() {
    focusLocationHeadingOnOpenRef.current = true;
    setCardLocationPanelOpen(workspaceId, card.id, locationFingerprint, true);
  }

  function closeLocationMap() {
    setCardLocationPanelOpen(workspaceId, card.id, locationFingerprint, false);
    requestAnimationFrame(() => locationTriggerRef.current?.focus());
  }

  function retryLocationMap() {
    setOutlineErrorKey(null);
    setCardLocationPanelState(workspaceId, card.id, { fingerprint: locationFingerprint, status: "idle", attempt: (locationPanelState.attempt ?? 0) + 1 });
  }

  function handleMoreMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitem']"));
    const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + options.length) % options.length;
    else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      closeMoreMenu(true);
      return;
    }
    if (nextIndex !== undefined) {
      event.preventDefault();
      options[nextIndex]?.focus();
    }
  }

  function chooseMoreAction(action: "reveal" | FactCardAction) {
    closeMoreMenu(true);
    if (action === "reveal") startCardReveal(workspaceId, card.id, revealModel);
    else onAction(card.id, action);
  }

  function submitQuestion() {
    const clean = question.trim();
    if (!clean || questionLoading) return;
    onAskQuestion(card.id, clean, detailed, selectedStructure, questionStructureRevision, questionInstructionPreference, questionInstructionRevision);
  }

  /** Open a sentence's references, or close them if they are already open. */
  function toggleSpotlight(sentenceIndex: number, triggerId: string) {
    if (graduallyRevealing && sentenceIndex >= visibleSentenceCount) {
      revealCardThroughSentence(workspaceId, card.id, revealModel, sentenceIndex);
    }
    const current = getSourceSpotlightState(workspaceId, card.id);
    if (current?.sentenceIndex === sentenceIndex) {
      closeSpotlight();
      return;
    }
    setSourceSpotlightState(workspaceId, card.id, {
      sentenceIndex,
      triggerId,
      expandedEvidence: current?.expandedEvidence ?? [],
      contexts: current?.contexts ?? {}
    });
  }

  function closeSpotlight() {
    const triggerId = getSourceSpotlightState(workspaceId, card.id)?.triggerId;
    setSourceSpotlightState(workspaceId, card.id, undefined);
    requestAnimationFrame(() => triggerRefs.current.get(triggerId ?? "")?.focus());
  }

  function toggleContext(evidenceIndex: number) {
    const contextKey = sourceSpotlightContextKey(evidenceIndex);
    updateSourceSpotlightState(workspaceId, card.id, (current) => {
      if (!current) return current;
      const expanded = current.expandedEvidence.includes(contextKey);
      const expandedEvidence = expanded ? current.expandedEvidence.filter((key) => key !== contextKey) : [...current.expandedEvidence, contextKey];
      const contexts = expanded ? { ...current.contexts, [contextKey]: { status: "idle", attempt: (current.contexts[contextKey]?.status === "idle" ? current.contexts[contextKey].attempt ?? 0 : 0) + 1 } as SpotlightContextState } : current.contexts;
      return { ...current, expandedEvidence, contexts };
    });
  }

  function sourceSentenceIndex(sourceIndex: number) {
    if (spotlight && spotlight.sentenceIndex >= 0 && spotlightModel.groups[spotlight.sentenceIndex]?.some((group) => group.sourceIndex === sourceIndex)) return spotlight.sentenceIndex;
    const earliest = spotlightModel.groups.findIndex((groups) => groups.some((group) => group.sourceIndex === sourceIndex));
    return earliest >= 0 ? earliest : 0;
  }

  function spotlightPanel(sentenceIndex: number, groups: typeof spotlightModel.groups[number], id: string) {
    const isOpen = spotlight?.sentenceIndex === sentenceIndex;
    return (
      <span className="source-spotlight-panel" id={id} role="region" aria-label="Source spotlight" hidden={!isOpen} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); closeSpotlight(); } }}>
        {isOpen && <>
          <span className="source-spotlight-heading"><strong>Source spotlight</strong><button type="button" className="source-spotlight-close" onClick={closeSpotlight} aria-label="Close source spotlight">Close <Icon name="x" size={12} /></button></span>
          {groups.map((group) => (
            <span className="source-spotlight-group" key={group.sourceIndex}>
              <span className="source-spotlight-source"><strong>{group.source.title}</strong><a href={sourceLink(group.source, group.evidence[0])} target="_blank" rel="noreferrer" title={`Open this sentence on ${sourceSite(group.source).name}`} aria-label={`Open this sentence in ${group.source.title} on ${sourceSite(group.source).name}`}><Icon name="external" size={12} /></a><RelevanceScore card={card} source={group.source} sourceIndex={group.sourceIndex} /></span>
              {group.evidence.map((evidence) => {
                const contextKey = sourceSpotlightContextKey(evidence.index);
                const context = spotlight.contexts[contextKey];
                const expanded = spotlight.expandedEvidence.includes(contextKey);
                const quote = evidence.quote;
                const highlight = longestSharedPhraseRange(quote, spotlightModel.mapped ? spotlightModel.sentences[sentenceIndex] : "", spotlightModel.mapped ? "" : card.claim ?? "");
                return <Fragment key={evidence.index}>
                  <EvidenceContextLoader workspaceId={workspaceId} cardId={card.id} sentenceIndex={sentenceIndex} expanded={expanded} evidenceIndex={evidence.index} source={group.source} quote={quote} section={evidence.section} status={context} />
                  <span className="source-spotlight-quote-wrap">
                    {evidence.section && <span className="source-spotlight-section">{evidence.section}</span>}
                    <span className="source-spotlight-quote">
                      {expanded && context?.status === "ready" && context.before && <><span className="source-spotlight-context">{context.before} </span></>}
                      “{highlight ? <>{quote.slice(0, highlight.start)}<mark>{quote.slice(highlight.start, highlight.end)}</mark>{quote.slice(highlight.end)}</> : quote}”
                      {expanded && context?.status === "ready" && context.after && <><span className="source-spotlight-context"> {context.after}</span></>}
                    </span>
                    <span className="source-spotlight-context-actions">
                      <button type="button" onClick={() => toggleContext(evidence.index)} disabled={context?.status === "loading"}>{expanded ? "Hide context" : "Read around this passage"}</button>
                      {expanded && context?.status === "loading" && <span role="status">Loading nearby text…</span>}
                      {expanded && context?.status === "unverified" && <span className="source-spotlight-note">This article has changed, or this quotation could not be located unambiguously. The saved evidence above is unchanged.</span>}
                      {expanded && context?.status === "error" && <span className="source-spotlight-note">Surrounding text could not be loaded. Your saved evidence is unchanged.</span>}
                      {expanded && (context?.status === "error" || context?.status === "unverified") && <button type="button" onClick={() => updateSourceSpotlightState(workspaceId, card.id, (current) => current ? { ...current, contexts: { ...current.contexts, [contextKey]: { status: "idle", attempt: (current.contexts[contextKey]?.status === "idle" ? current.contexts[contextKey].attempt ?? 0 : 0) + 1 } } } : current)}>Retry</button>}
                    </span>
                  </span>
                </Fragment>;
              })}
            </span>
          ))}
        </>}
      </span>
    );
  }

  const activeSentence = spotlight?.sentenceIndex ?? -1;
  const bodyGroups = spotlightModel.groups;

  return (
    <article
      ref={articleRef}
      data-fact-card-id={card.id}
      className={`fact-card accent-${card.accent} ${card.feedback ? `feedback-${card.feedback}` : ""}`}
      onFocusCapture={() => {
        if (detourSlot !== undefined) onDetourProgress?.(card.id, "focus");
        reportDetourProgress();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (chronologyPanelOpen) {
          event.preventDefault();
          closeChronology();
          return;
        }
        if (locationPanelOpen) {
          event.preventDefault();
          closeLocationMap();
          return;
        }
        if (!glossaryOpen) return;
        event.preventDefault();
        closeGlossary();
      }}
    >
      {card.surprise && <div className="surprise-banner"><Icon name="sparkles" size={14} /> Surprise topic</div>}
      {showImage && (
        <div className={`fact-image ${card.image && !imageFailed ? "has-image" : "no-image"}`}>
          {card.image && !imageFailed ? (
            <CachedCardImage key={`${workspaceId}:${card.image.url}`} workspaceId={workspaceId} url={card.image.url} alt={card.image.alt} onError={() => setImageFailed(true)} />
          ) : (
            <div className="image-unavailable"><Icon name="image" size={25} /><span>Image unavailable</span></div>
          )}
          <span className="fact-image-label">{card.topicPath[0]}</span>
          {card.image && !imageFailed && <a className="image-credit" href={card.image.filePageUrl ?? card.image.sourceUrl} target="_blank" rel="noreferrer">{card.image.credit ?? "Wikipedia image"}</a>}
        </div>
      )}
      <div className="fact-content">
        <div className="fact-meta">
          <div className="difficulty-picker" ref={difficultyPickerRef} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDifficultyMenuOpen(false);
          }}>
            <button
              type="button"
              ref={difficultyTriggerRef}
              className={`difficulty-mark difficulty-${card.difficulty}`}
              aria-label={`Difficulty ${card.difficulty} of 10 · ${DIFFICULTY_LABELS[card.difficulty]}. Change this card’s explanation.`}
              aria-haspopup="menu"
              aria-expanded={difficultyMenuOpen}
              aria-controls={`difficulty-menu-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
              onClick={() => setDifficultyMenuOpen((open) => !open)}
            >Difficulty {card.difficulty} · {DIFFICULTY_LABELS[card.difficulty]}<Icon name="chevronDown" size={11} /></button>
            {difficultyMenuOpen && <div id={`difficulty-menu-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} ref={difficultyMenuRef} className="difficulty-menu" role="menu" aria-label="Explanation difficulty" onKeyDown={handleDifficultyMenuKeyDown}>
              {([
                ["simpler", "Simpler"],
                [undefined, "Original"],
                ["deeper", "Deeper"]
              ] as const).map(([mode, label]) => <button type="button" key={label} role="menuitemradio" aria-checked={explanationMode === mode} className={explanationMode === mode ? "selected" : ""} onClick={() => chooseExplanation(mode)}>{label}</button>)}
            </div>}
          </div>
          <div className="fact-location-row">
            <div className="fact-breadcrumbs">{card.topicPath.map((topic) => <span key={topic}>{topic}</span>)}</div>
            {cardLocations.length > 0 && <button type="button" ref={locationTriggerRef} className="card-location-trigger" aria-expanded={locationPanelOpen} aria-controls={`card-location-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} onClick={() => locationPanelOpen ? closeLocationMap() : openLocationMap()}>See the location</button>}
          </div>
        </div>
        <p className="fact-hook">{card.hook}</p>
        <h3 ref={locationTitleRef} tabIndex={-1}>{card.title}</h3>
        <div className="card-reading-body">
        <p className="fact-body">
          {spotlightModel.mapped ? spotlightModel.sentences.slice(0, visibleSentenceCount).map((sentence, sentenceIndex) => {
            const groups = bodyGroups[sentenceIndex] ?? [];
            const markerId = `sentence-${sentenceIndex}`;
            const panelId = `source-spotlight-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}-${sentenceIndex}`;
            return <Fragment key={sentenceIndex}>
              {sentenceIndex > 0 && " "}<span className="fact-sentence">{sentence}</span>
              {groups.length > 0 && <button type="button" className="source-citation-marker" ref={(element) => { if (element) triggerRefs.current.set(markerId, element); else triggerRefs.current.delete(markerId); }} data-source-spotlight-trigger="true" aria-label={`Open sources for sentence ${sentenceIndex + 1}`} aria-expanded={activeSentence === sentenceIndex} aria-controls={panelId} onKeyDown={(event) => { if (event.key === "Escape" && spotlight) { event.preventDefault(); closeSpotlight(); } }} onClick={() => toggleSpotlight(sentenceIndex, markerId)}>{sentenceIndex + 1}</button>}
              {groups.length > 0 && spotlightPanel(sentenceIndex, groups, panelId)}
            </Fragment>;
          }) : <>
            {visibleSentenceCount > 0 ? card.body : null}
            {visibleSentenceCount > 0 && bodyGroups[0]?.length > 0 && <>
              {" "}<button type="button" className="source-citation-marker" ref={(element) => { if (element) triggerRefs.current.set("whole-body", element); else triggerRefs.current.delete("whole-body"); }} data-source-spotlight-trigger="true" aria-label="Open saved sources for this fact" aria-expanded={activeSentence === 0} aria-controls={`source-spotlight-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}-whole`} onKeyDown={(event) => { if (event.key === "Escape" && spotlight) { event.preventDefault(); closeSpotlight(); } }} onClick={() => toggleSpotlight(0, "whole-body")}>1</button>
              {spotlightPanel(0, bodyGroups[0], `source-spotlight-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}-whole`)}
            </>}
          </>}
        </p>
        {graduallyRevealing && <div className="card-reveal-controls">
          <button type="button" className="text-button" onClick={() => revealNextCardSentence(workspaceId, card.id, revealModel)}>Keep reading</button>
          <button type="button" className="text-button" onClick={() => showAllCardSentences(workspaceId, card.id, revealModel)}>Show everything</button>
        </div>}
        <span className="sr-only" aria-live="polite" aria-atomic="true">{revealProgress && revealProgress.visibleCount > 0 ? `Revealed: ${revealModel.sentences[revealProgress.visibleCount - 1] ?? ""}` : ""}</span>
        </div>

        {locationPanelOpen && cardLocations.length > 0 && <section className="learning-answer card-pocket-map" id={`card-location-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} role="region" aria-labelledby={`card-location-heading-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); closeLocationMap(); } }}>
          <div className="card-explanation-heading">
            <h4 ref={locationHeadingRef} tabIndex={-1} id={`card-location-heading-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} className="answer-label">Locations in this fact</h4>
            <button type="button" className="text-button" onClick={closeLocationMap}>Close</button>
          </div>
          {locationPanelState.status === "loading" || !countryOutlines && !outlineError ? <div className="learning-loading" role="status"><span className="loading-dot" /> Loading map details…</div>
            : locationPanelState.status === "error" || outlineError ? <div className="card-location-note" role="status">Location details could not be loaded. <button type="button" className="text-button" onClick={retryLocationMap}>Retry</button></div>
              : <>
                {mapLayout && mapLayout.markers.length > 0 && <div className="card-pocket-map-canvas" role="img" aria-label={`Outline map showing ${mapLayout.markers.map(marker => marker.name).join(" and ")}`}>
                  <svg viewBox={`0 0 ${mapLayout.width} ${mapLayout.height}`} aria-hidden="true" focusable="false">
                    <g className="card-pocket-map-outlines">{mapLayout.outlines.map(outline => <path key={outline.key} d={outline.d} className={outline.selected ? "selected" : ""} />)}</g>
                    <g className="card-pocket-map-pins">{mapLayout.markers.map(marker => <g key={`${marker.number}:${marker.name}`} transform={`translate(${marker.x.toFixed(1)} ${marker.y.toFixed(1)})`}><circle r="12" /><text textAnchor="middle" dominantBaseline="central">{marker.number}</text></g>)}</g>
                  </svg>
                </div>}
                <ol className="card-pocket-map-places">{locatedPlaces.map((place, index) => <li key={`${place.articleTitle}:${place.name}`}>
                  <span className="card-pocket-map-number" aria-hidden="true">{index + 1}</span>
                  <span className="card-pocket-map-place-label"><a href={place.url} target="_blank" rel="noreferrer">{place.name}<Icon name="external" size={11} /></a>{place.broad && <small>Approximate center for orientation</small>}{!place.broad && place.latitude === undefined && <small>Wikipedia has no verified primary coordinates for this title</small>}</span>
                </li>)}</ol>
                <p className="card-pocket-map-caption">Present-day borders are shown for geographic orientation.</p>
              </>}
        </section>}

        {chronologyPanelOpen && <section className="learning-answer card-chronology" role="region" aria-labelledby={`card-chronology-heading-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}>
          <div className="card-explanation-heading">
            <h4 ref={chronologyHeadingRef} tabIndex={-1} id={`card-chronology-heading-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} className="answer-label">Dates in this fact</h4>
            <button type="button" className="text-button" onClick={closeChronology}>Close</button>
          </div>
          <ol className={`card-chronology-list ${chronologyEvents.length > 4 ? "vertical" : `horizontal count-${chronologyEvents.length}`}`}>
            {chronologyEvents.map((event, index) => <li className="card-chronology-event" key={`${event.dateText}-${event.anchor.field}-${event.anchor.sentenceIndex ?? ""}-${index}`}>
              {event.intervalBefore && <span className="card-chronology-interval">{event.intervalBefore}</span>}
              <time className="card-chronology-date">{event.dateText}</time>
              <span className="card-chronology-description">{event.description}</span>
            </li>)}
          </ol>
        </section>}

        {glossaryOpen && <section className="learning-answer card-glossary" role="region" aria-labelledby={`card-glossary-heading-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} aria-live="polite" onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); closeGlossary(); } }}>
          <div className="card-explanation-heading">
            <span ref={glossaryHeadingRef} tabIndex={-1} className="answer-label" id={`card-glossary-heading-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}><Icon name="sparkles" size={14} /> Explain the terms</span>
            <button type="button" className="text-button" onClick={closeGlossary}>Close</button>
          </div>
          {glossaryLoading ? <div className="learning-loading" role="status"><span className="loading-dot" /> Finding the terms that may be unfamiliar…</div>
            : !hasGeminiKey && !savedGlossary ? <div className="card-explanation-settings"><span>Add a Gemini key to explain these terms.</span><button type="button" className="text-button" onClick={onOpenSettings}>Open Settings</button></div>
              : savedGlossary ? savedGlossary.entries.length === 0
                ? <p className="card-glossary-empty">No difficult terms need explaining.</p>
                : visibleGlossaryEntries.length === 0
                  ? <p className="card-glossary-empty">Keep reading to reveal the terms explained later in this fact.</p>
                  : <dl className="card-glossary-list">{visibleGlossaryEntries.map(entry => <div className="card-glossary-entry" key={entry.term}>
                    <dt>{entry.term}</dt><dd>{entry.definition}</dd>
                    <div className="answer-sources">{entry.sourceIndexes.map(sourceIndex => {
                      const source = savedGlossary.sources[sourceIndex];
                      return source ? <AnswerSource card={card} source={source} text={`${entry.term} ${entry.definition}`} key={`${entry.term}:${sourceIndex}`} /> : null;
                    })}</div>
                  </div>)}</dl>
                  : <div className="card-explanation-settings"><span>{glossaryError || "The glossary could not be created."}</span><button type="button" className="text-button" onClick={() => onExplainTerms(card.id)}>Retry</button></div>}
        </section>}

        {explanationMode && <div className={`learning-answer card-explanation ${selectedExplanation ? `card-explanation-${explanationMode}` : ""}`} aria-live="polite">
          <div className="card-explanation-heading">
            <span className="answer-label"><Icon name="sparkles" size={14} /> {explanationMode === "simpler" ? "Simpler explanation" : "Deeper explanation"}</span>
            <button type="button" className="text-button" onClick={() => chooseExplanation(undefined)}>Return to original</button>
          </div>
          {selectedExplanation ? <>
            <p>{selectedExplanation.text}</p>
            <div className="answer-sources">{selectedExplanation.sources.map((source, index) => <AnswerSource card={card} source={source} text={selectedExplanation.text} key={`${source.canonicalUrl ?? source.url}-${index}`} />)}</div>
          </> : adaptationLoading ? <div className="learning-loading" role="status"><span className="loading-dot" /> Writing a {explanationMode} version from this card’s sources…</div>
            : !hasGeminiKey ? <div className="card-explanation-settings"><span>Add a Gemini key to create this explanation.</span><button type="button" className="text-button" onClick={onOpenSettings}>Open Settings</button></div>
              : <div className="card-explanation-settings"><span>{adaptationError || "This explanation could not be created."}</span><button type="button" className="text-button" onClick={() => onAdaptExplanation(card.id, explanationMode)}>Retry</button></div>}
        </div>}

        <div className="fact-sources">
          {card.provenance?.provider === "wikipedia"
            ? <SourceCredit source={card.sources?.[0]} />
            : <span>Wikipedia sources</span>}
          <div>
            {(card.sources ?? []).slice(0, 3).map((source, sourceIndex) => {
              const hasEvidence = bodyGroups.some((groups) => groups.some((group) => group.sourceIndex === sourceIndex));
              const sentenceIndex = sourceSentenceIndex(sourceIndex);
              const triggerId = `footer-source-${sourceIndex}`;
              const markerId = spotlightModel.mapped ? `source-spotlight-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}-${sentenceIndex}` : `source-spotlight-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}-whole`;
              const active = hasEvidence && spotlight?.sentenceIndex === sentenceIndex;
              return <span className="source-link-controls" key={sourceIndex}>
              {hasEvidence ? <button type="button" className="source-spotlight-link" ref={(element) => { if (element) triggerRefs.current.set(triggerId, element); else triggerRefs.current.delete(triggerId); }} data-source-spotlight-trigger="true" aria-expanded={active} aria-controls={markerId} onKeyDown={(event) => { if (event.key === "Escape" && spotlight) { event.preventDefault(); closeSpotlight(); } }} onClick={() => toggleSpotlight(sentenceIndex, triggerId)}>{source.title}</button> : <span>{source.title}</span>}
                <a className="source-external-link" href={sourceLink(source, bodyGroups[sentenceIndex]?.find((group) => group.sourceIndex === sourceIndex)?.evidence[0])} target="_blank" rel="noreferrer" title={`Open this fact on ${sourceSite(source).name}`} aria-label={`Open this fact in ${source.title} on ${sourceSite(source).name}`}><Icon name="external" size={12} /></a>
                {hasEvidence && <RelevanceScore card={card} source={source} sourceIndex={sourceIndex} />}
              </span>;
            })}
          </div>
        </div>

        {card.learnMore && (
          <div className="learning-answer learn-more-answer">
            <span className="answer-label"><Icon name="sparkles" size={14} /> {card.learnMoreProvider === "wikipedia" ? `More from ${sourceSite(card.learnMoreSources?.[0]).name}` : "Learn more"}</span>
            <p>{card.learnMore}</p>
            {Boolean(card.learnMoreSources?.length) && (
              <div className="answer-sources">
                {card.learnMoreProvider === "wikipedia" && <SourceCredit source={card.learnMoreSources![0]} />}
                {card.learnMoreSources!.slice(0, 3).map((source, index) => (
                  <AnswerSource card={card} source={source} text={card.learnMoreProvider === "wikipedia" ? "" : card.learnMore!} key={source.url + "-" + index} />
                ))}
              </div>
            )}
          </div>
        )}
        {learnError && <p className="learning-error">{learnError}</p>}

        <div className="question-box" ref={questionBoxRef} onFocusCapture={() => { setQuestionFocused(true); if (!question.trim()) setFollowUpDismissed(false); }} onBlur={(event) => {
          const next = event.relatedTarget as Node | null;
          if (!next || !questionBoxRef.current?.contains(next)) { setQuestionFocused(false); setFollowUpDismissed(false); }
        }}>
          <div className="question-row">
            <input
              ref={questionInputRef}
              value={question}
              onChange={(event) => { onQuestionDraft(card.id, event.target.value); if (!event.target.value) setFollowUpDismissed(false); }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && showFollowUpQuestions) { event.preventDefault(); setFollowUpDismissed(true); }
                else if (event.key === "Enter") submitQuestion();
              }}
              placeholder="Ask a question about this fact"
              aria-label={`Ask a question about ${card.title}`}
            />
            <div className="answer-options-control" ref={answerOptionsRef}>
              <button type="button" ref={answerOptionsTriggerRef} className="answer-options-trigger" onClick={() => setAnswerOptionsOpen(open => !open)} aria-haspopup="menu" aria-expanded={answerOptionsOpen} aria-controls={`answer-options-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}>
                Answer options <Icon name="chevronDown" size={12} />
              </button>
              {answerOptionsOpen && <div className="answer-options-menu" id={`answer-options-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} ref={answerOptionsMenuRef} role="menu" aria-label="Answer options" onKeyDown={handleAnswerOptionsKeyDown}>
                <button type="button" role="menuitemcheckbox" aria-checked={detailed} onClick={() => { onQuestionDetailed(card.id, !detailed); closeAnswerOptions(true); }}><span>More Details</span><span className="answer-option-check">{detailed ? "✓" : ""}</span></button>
                <span className="answer-options-divider" role="separator" />
                {ANSWER_STRUCTURES.map(option => <button key={option.value} type="button" role="menuitemradio" aria-checked={selectedStructure === option.value} onClick={() => chooseAnswerStructure(option.value)}><span>{option.label}</span><span className="answer-option-check">{selectedStructure === option.value ? "✓" : ""}</span></button>)}
              </div>}
            </div>
            <button type="button" className="question-send" onClick={submitQuestion} disabled={!question.trim() || questionLoading} aria-label="Send question"><Icon name="arrow" size={16} /></button>
          </div>
          {selectedStructure !== "automatic" && <div className="answer-structure-chip" aria-live="polite"><span>{answerStructureLabel(selectedStructure)}</span><button type="button" onClick={() => { onQuestionStructure(card.id, "automatic"); requestAnimationFrame(() => questionInputRef.current?.focus()); }} aria-label={`Remove ${answerStructureLabel(selectedStructure)} answer structure`}>×</button></div>}
          {questionInstruction.conflict && <div className="question-instruction-notice" aria-live="polite"><span>{questionInstructionPreference === "settings" ? "For this answer: normal settings" : `For this answer: ${questionInstruction.conflictLabel}`}</span><button type="button" onClick={() => { onQuestionInstructionPreference(card.id, questionInstructionPreference === "settings" ? "written" : "settings"); requestAnimationFrame(() => questionInputRef.current?.focus()); }}>{questionInstructionPreference === "settings" ? "Use written instruction" : "Use normal settings"}</button></div>}
          {showFollowUpQuestions && <div className="question-suggestions" role="group" aria-label="Suggested questions" onKeyDown={(event) => {
            if (event.key === "Escape") { event.preventDefault(); questionInputRef.current?.focus(); setFollowUpDismissed(true); }
          }}>
            {followUpQuestions.map((suggestion) => <button key={suggestion} type="button" className="question-suggestion" onMouseDown={(event) => event.preventDefault()} onClick={() => {
              onQuestionDraft(card.id, suggestion);
              setFollowUpDismissed(true);
              requestAnimationFrame(() => {
                const input = questionInputRef.current;
                input?.focus();
                input?.setSelectionRange(suggestion.length, suggestion.length);
              });
            }}>{suggestion}</button>)}
          </div>}
          {card.answer && <div className="learning-answer question-answer"><span className="answer-label"><Icon name="message" size={14} /> {card.answerStructure === "ordered-steps" ? "Ordered steps" : card.answerStructure === "side-by-side-comparison" ? "Side-by-side comparison" : card.answerStructure === "short-explanation" ? "Short explanation" : card.answerDetailed ? "Detailed answer" : "Answer"}</span>
            {card.answerPresentation ? <>
              <p>{card.answerPresentation.directAnswer}</p>
              {card.answerPresentation.structure === "ordered-steps" && <ol className="answer-steps">{card.answerPresentation.steps?.map((step, index) => <li key={`${index}:${step}`}>{step}</li>)}</ol>}
              {card.answerPresentation.structure === "side-by-side-comparison" && <dl className="answer-comparison">{card.answerPresentation.comparisonRows?.map((row, index) => <div className="answer-comparison-row" key={`${index}:${row.property}`}><dt>{row.property}</dt><dd><span className="comparison-subject">{card.answerPresentation?.comparisonSubjects?.[0]}</span><span>{row.values[0]}</span></dd><dd><span className="comparison-subject">{card.answerPresentation?.comparisonSubjects?.[1]}</span><span>{row.values[1]}</span></dd></div>)}</dl>}
              {card.answerPresentation.structure === "short-explanation" && card.answerPresentation.paragraphs?.map((paragraph, index) => <p key={`${index}:${paragraph}`}>{paragraph}</p>)}
              {card.answerPresentation.fallbackReason && <p className="answer-format-note">{card.answerPresentation.fallbackReason}</p>}
            </> : <p>{card.answer}</p>}
            <div className="answer-sources">{card.answerSources?.map((source) => <AnswerSource card={card} source={source} text={card.answer!} key={source.url} />)}</div></div>}
          {questionLoading && <div className="learning-loading"><span className="loading-dot" /> Gemini is reading the cited pages</div>}
          {questionError && <p className="learning-error">{questionError}</p>}
        </div>
      </div>
      <div className="fact-actions">
        <div className="learn-more-menu" ref={learnMenuRef}>
          <button type="button" className="learn-more-button" onClick={() => onLearnMore(card.id)} disabled={learnLoading || Boolean(card.learnMore)}><span className="fact-action-icon"><Icon name="sparkles" size={16} /></span><span>{learnLoading ? "Reading" : card.learnMore ? "Learned" : "Learn more"}</span></button>
          <button type="button" ref={learnMenuTriggerRef} className="learn-more-menu-trigger" aria-label="More learning tools" aria-haspopup="menu" aria-expanded={learnMenuOpen} aria-controls={`learn-more-menu-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} onClick={() => setLearnMenuOpen(open => !open)}><span className="fact-action-icon"><Icon name="chevronDown" size={14} /></span></button>
          {learnMenuOpen && <div className="learn-more-popover" id={`learn-more-menu-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} ref={learnMenuItemsRef} role="menu" aria-label="Learning tools" onKeyDown={handleLearnMenuKeyDown}>
            {showChronology && <button type="button" role="menuitem" onClick={openChronology}><Icon name="sparkles" size={14} /> View dates</button>}
            <button type="button" role="menuitem" onClick={openGlossary}><Icon name="sparkles" size={14} /> Explain the terms</button>
          </div>}
        </div>
        <button type="button" className={`feedback-button heard ${card.feedback === "heard" ? "selected" : ""}`} onClick={() => onAction(card.id, "heard")} aria-pressed={card.feedback === "heard"}><span className="fact-action-icon"><Icon name="check" size={15} /></span> <span>Heard</span></button>
        <button type="button" className={`feedback-button unknown ${card.feedback === "unknown" ? "selected" : ""}`} onClick={() => onAction(card.id, "unknown")} aria-pressed={card.feedback === "unknown"}><span className="fact-action-icon"><Icon name="help" size={15} /></span> <span>Unknown</span></button>
        <button type="button" className={card.liked ? "active-like" : ""} onClick={() => onAction(card.id, "like")} aria-label={card.liked ? "Unlike fact" : "Like fact"}><span className="fact-action-icon"><Icon name="heart" size={16} fill={card.liked ? "currentColor" : "none"} /></span> <span>Like</span></button>
        <button type="button" className={card.saved ? "active-save" : ""} onClick={() => onAction(card.id, "save")} aria-label={card.saved ? "Unsave fact" : "Save fact"}><span className="fact-action-icon"><Icon name="bookmark" size={16} fill={card.saved ? "currentColor" : "none"} /></span> <span>Save</span></button>
        <div className="fact-more-menu" ref={moreMenuRef}>
          <button type="button" ref={moreTriggerRef} className="fact-more-trigger" aria-label="More fact actions" aria-haspopup="menu" aria-expanded={moreMenuOpen} aria-controls={`fact-more-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} onClick={() => setMoreMenuOpen((open) => !open)}><span className="fact-action-icon"><Icon name="more" size={17} /></span></button>
          {moreMenuOpen && <div className="fact-more-popover" id={`fact-more-${card.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} ref={moreMenuItemsRef} role="menu" aria-label="More fact actions" onKeyDown={handleMoreMenuKeyDown}>
            <button type="button" role="menuitem" onClick={() => chooseMoreAction("reveal")}><Icon name="sparkles" size={15} /> Reveal gradually</button>
            <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); moreTriggerRef.current?.focus(); onThreeMore(card.id); }}><Icon name="sparkles" size={15} /> Three more from this topic</button>
            <button type="button" role="menuitem" onClick={() => chooseMoreAction("rabbit")}><Icon name="arrow" size={15} /> Start rabbit hole</button>
            <button type="button" role="menuitem" onClick={() => chooseMoreAction("less")}><Icon name="minus" size={15} /> Show fewer like this</button>
            <DownloadCardMenuItem card={card} close={() => { setMoreMenuOpen(false); moreTriggerRef.current?.focus(); }} />
          </div>}
        </div>
      </div>
    </article>
  );
});
