"use client";

import type { CardSources, FactCard, GeminiModelCheck, GeminiStatus } from "@/lib/types";
import { DownloadSettings } from "./CardDownloads";
import { APPROVED_YOUTUBE_CHANNELS } from "@/lib/youtube";
import { Icon } from "./icons";
import { useYouTubeImportProgress } from "./youtubeImportProgress";

type SyncStatus = "signed-out" | "syncing" | "synced" | "offline" | "error";

type SettingsViewProps = {
  sources: CardSources;
  onSourcesChange: (sources: CardSources) => void;
  wikipediaCards: boolean;
  onWikipediaCardsChange: (enabled: boolean) => void;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  status: GeminiStatus;
  feedback?: string;
  modelChecks: GeminiModelCheck[];
  modelChecking: boolean;
  onTestConnection: () => void;
  onRemoveKey: () => void;
  theme: "light" | "dark";
  onThemeChange: (theme: "light" | "dark") => void;
  revealGradually: boolean;
  onRevealGraduallyChange: (enabled: boolean) => void;
  onResetAll: () => void;
  onDeleteLearningData: () => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  account?: { id: string; email?: string; user_metadata?: Record<string, unknown> | null } | null;
  syncStatus: SyncStatus;
  syncError?: string;
  youtubeKey: string;
  youtubeStatus: "not-configured" | "connecting" | "refreshing" | "connected" | "error";
  youtubeLastSyncAt?: string;
  prioritizeRecentByChannel: Record<string, boolean>;
  onYoutubeKeyChange: (value: string) => void;
  onYoutubeRecentBiasChange: (channelName: string, enabled: boolean) => void;
  onConnectYoutube: () => void;
  onRemoveYoutubeKey: () => void;
  onPauseYoutubeImport: () => void;
  onResumeYoutubeImport: () => void;
  onRetryYoutubeImport: () => void;
  onRefreshYoutube: () => void;
  workspaceName: string;
  cards: FactCard[];
};

const AI_STUDIO_KEY_URL = "https://aistudio.google.com/app/apikey";
const GEMINI_ACCESS_HELP = "https://aistudio.google.com/docs/troubleshooting#project-unavailable";
const YOUTUBE_PROJECT_URL = "https://console.cloud.google.com/projectcreate";
const YOUTUBE_LIBRARY_URL = "https://console.cloud.google.com/apis/library/youtube.googleapis.com";
const YOUTUBE_CREDENTIALS_URL = "https://console.cloud.google.com/apis/credentials";

const CARD_SOURCE_CHOICES: { value: CardSources; label: string; help: string }[] = [
  { value: "all", label: "Wikipedia and other websites", help: "Adds Simple English Wikipedia, NASA, VOA Learning English, MedlinePlus and Wikivoyage. Every card names its source." },
  { value: "wikipedia", label: "Only Wikipedia", help: "Uses the main English Wikipedia and nothing else." }
];

const statusCopy: Record<GeminiStatus, string> = {
  "not-configured": "Optional",
  saved: "Key saved",
  testing: "Testing",
  connected: "Connected",
  invalid: "Invalid key",
  "access-denied": "Access denied",
  "rate-limited": "Rate limited",
  unavailable: "Gemini unavailable"
};

export function SettingsView({ sources, onSourcesChange, wikipediaCards, onWikipediaCardsChange, apiKey, onApiKeyChange, status, feedback, modelChecks, modelChecking, onTestConnection, onRemoveKey, theme, onThemeChange, revealGradually, onRevealGraduallyChange, onResetAll, onDeleteLearningData, onGoogleSignIn, onGoogleSignOut, account, syncStatus, syncError, youtubeKey, youtubeStatus, youtubeLastSyncAt, prioritizeRecentByChannel, onYoutubeKeyChange, onYoutubeRecentBiasChange, onConnectYoutube, onRemoveYoutubeKey, onPauseYoutubeImport, onResumeYoutubeImport, onRetryYoutubeImport, onRefreshYoutube, workspaceName, cards }: SettingsViewProps) {
  const checkedCount = modelChecks.filter((model) => model.checkedAt).length;
  const workingCount = new Set(modelChecks.filter((model) => model.status === "working").map((model) => model.resolvedModel ?? model.model)).size;
  const prioritizedChannelCount = APPROVED_YOUTUBE_CHANNELS.filter(({ name }) => prioritizeRecentByChannel[name]).length;
  return (
    <section className="content-view settings-view">
      <div className="view-heading">
        <div>
          <span className="eyebrow">Your workspace</span>
          <h1>Make the feed feel like yours</h1>
          <p>Settings stay calm, clear, and close to the experience they shape</p>
        </div>
        <div className="settings-avatar">S</div>
      </div>

      <div className="settings-grid">
        <div className="settings-main">
          <section className="settings-card card-sources-settings">
            <div className="settings-card-heading">
              <div className="settings-icon mint"><Icon name="compass" size={19} /></div>
              <div><h2 id="card-sources-heading">Where facts come from</h2><p>For cards made without Gemini. Gemini always writes from Wikipedia. Your choice starts with the next card.</p></div>
            </div>
            <div className="card-source-choices" role="radiogroup" aria-labelledby="card-sources-heading">
              {CARD_SOURCE_CHOICES.map(({ value, label, help }) => <label className="reveal-preference-row" key={value}>
                <span><strong>{label}</strong><small id={`card-sources-${value}`}>{help}</small></span>
                <input type="radio" name="card-sources" value={value} checked={sources === value} aria-label={label} aria-describedby={`card-sources-${value}`} onChange={() => onSourcesChange(value)} />
              </label>)}
            </div>
          </section>

          <section className="settings-card gemini-settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon blue"><Icon name="key" size={19} /></div>
              <div>
                <h2>Gemini API key</h2>
                <p>Optional. Cards work without a key, straight from the websites you choose. Add one for far better results: sharper facts, explanations, and Q&A.</p>
              </div>
              <span className={`status-dot ${status}`}>{statusCopy[status]}</span>
            </div>

            <label className="reveal-preference-row">
              <span>
                <strong>Write cards without Gemini</strong>
                <small id="wikipedia-cards-help">Off by default, so a connected key writes your cards with Gemini Flash. Turn this on to save Gemini for questions and explanations.</small>
              </span>
              <input type="checkbox" aria-label="Write cards without Gemini" aria-describedby="wikipedia-cards-help"
                checked={wikipediaCards} onChange={event => onWikipediaCardsChange(event.target.checked)} />
            </label>
            <label className="field-label" htmlFor="gemini-key">Paste your API key here</label>
            <div className="key-input-row">
              <input id="gemini-key" type="password" value={apiKey} onChange={(event) => onApiKeyChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onTestConnection(); } }} placeholder="Paste your API key here" autoComplete="new-password" aria-describedby="gemini-key-note" />
              <div className="key-actions">
                <button type="button" className="primary-button small" onClick={onTestConnection} disabled={!apiKey.trim() || status === "testing"}><Icon name="sparkles" size={15} /> {status === "testing" ? "Connecting" : "Connect Gemini"}</button>
                <button type="button" className="ghost-button" onClick={onRemoveKey}>Remove</button>
              </div>
            </div>
            <div className="security-note" id="gemini-key-note">
              <Icon name="shield" size={16} />
              <span>Your key is remembered in encrypted browser storage and privately synced when you sign in with Google. Remove also clears it from your account. Sign out on a shared device</span>
            </div>
            {feedback && <p className="settings-feedback" role="status">{feedback}</p>}
            {status === "access-denied" && <p className="settings-feedback"><a className="api-key-link" href={GEMINI_ACCESS_HELP} target="_blank" rel="noreferrer">Troubleshoot Gemini access <Icon name="external" size={14} /></a></p>}

            <div className="model-check-heading">
              <div><strong>Available Gemini models</strong><span>{checkedCount ? `${checkedCount} checked · ${workingCount} ready` : "Connect to check available models"}</span></div>
              <button type="button" className="ghost-button" onClick={onTestConnection} disabled={modelChecking || !apiKey.trim()}>{modelChecking ? "Checking" : "Check connection"}</button>
            </div>
            {modelChecks.length > 0 && <div className="model-check-list" aria-live="polite">{modelChecks.map((model, index) => <div className="model-check-row" key={model.model}><span className={`model-status-dot ${model.status}`} aria-label={model.status} /><div><strong>{model.model}{index === 0 ? " · Default" : ""}</strong><small>{model.status === "unchecked" ? index === 0 ? "Checked first" : "Automatic fallback · tested if needed" : model.status === "working" ? (model.resolvedModel && model.resolvedModel !== model.model ? `Ready · resolves to ${model.resolvedModel}` : "Ready on real requests") : model.status === "cooldown" && model.retryAt ? `${model.error ?? "Temporarily limited"} · retry after ${new Date(model.retryAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : model.error ?? "Unavailable"}</small></div><span className="model-check-meta">{model.latencyMs ? `${model.latencyMs} ms` : "—"}<br />{model.checkedAt ? new Date(model.checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Not checked"}</span></div>)}</div>}

            <div className="api-key-guide">
              <div className="api-key-guide-icon"><Icon name="sparkles" size={16} /></div>
              <div className="api-key-guide-copy">
                <strong>Need a key?</strong>
                <p>Create or copy one in Google AI Studio, then paste it here</p>
              </div>
              <a className="api-key-link" href={AI_STUDIO_KEY_URL} target="_blank" rel="noreferrer">
                Open AI Studio <Icon name="external" size={14} />
              </a>
            </div>
          </section>

          <section className="settings-card youtube-settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon blue"><Icon name="image" size={19} /></div>
              <div><h2>YouTube Videos</h2><p>Use your own YouTube Data API key for the approved video library</p></div>
              <span className={`status-dot ${youtubeStatus === "connected" || youtubeStatus === "refreshing" ? "connected" : youtubeStatus === "error" ? "unavailable" : ""}`}>{youtubeStatus === "connecting" ? "Connecting" : youtubeStatus === "refreshing" ? "Refreshing" : youtubeStatus === "connected" ? "Connected" : youtubeStatus === "error" ? "Needs attention" : "Not configured"}</span>
            </div>
            <label className="field-label" htmlFor="youtube-key">Paste your YouTube API key here</label>
            <div className="key-input-row"><input id="youtube-key" type="password" value={youtubeKey} onChange={(event) => onYoutubeKeyChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onConnectYoutube(); } }} placeholder="Paste your YouTube API key here" autoComplete="new-password" /><div className="key-actions"><button type="button" className="primary-button small" onClick={onConnectYoutube} disabled={youtubeStatus === "connecting" || youtubeStatus === "refreshing"}>{youtubeStatus === "connecting" ? "Connecting" : youtubeStatus === "refreshing" ? "Refreshing" : "Connect YouTube"}</button><button type="button" className="ghost-button" onClick={onRefreshYoutube} disabled={youtubeStatus === "connecting" || youtubeStatus === "refreshing"}>Refresh videos</button><button type="button" className="ghost-button" onClick={onRemoveYoutubeKey}>Remove key</button></div></div>
            <div className="security-note"><Icon name="shield" size={16} /><span>Your YouTube key is remembered in encrypted browser storage and privately synced when you sign in with Google. Remove key also clears it from your account</span></div>
            <p className="youtube-restriction-note">Videos are randomized with an overall preference for newer uploads. Turn on the stronger setting for channels where you want older videos to appear much less often.</p>
            <details className="youtube-recency-settings">
              <summary><span><strong>Channel recency settings</strong><small>{prioritizedChannelCount} of {APPROVED_YOUTUBE_CHANNELS.length} channels strongly favor recent uploads</small></span><Icon name="chevronRight" size={16} /></summary>
              <div className="youtube-recency-list">{APPROVED_YOUTUBE_CHANNELS.map(({ name }) => {
                const enabled = Boolean(prioritizeRecentByChannel[name]);
                return <div className="youtube-recency-row" key={name}><div><strong>{name}</strong><small>{enabled ? "Older videos appear much less often" : "Standard recency mix"}</small></div><button type="button" className={`toggle ${enabled ? "on" : ""}`} aria-label={`${enabled ? "Stop strongly favoring recent uploads from" : "Strongly favor recent uploads from"} ${name}`} aria-pressed={enabled} onClick={() => onYoutubeRecentBiasChange(name, !enabled)}><span /></button></div>;
              })}</div>
            </details>
            <div className="api-key-guide youtube-guide"><div className="api-key-guide-icon"><Icon name="image" size={16} /></div><div className="api-key-guide-copy"><strong>Need a YouTube key?</strong><p>1. <a href={YOUTUBE_PROJECT_URL} target="_blank" rel="noreferrer">Create or select a Google Cloud project</a><br />2. <a href={YOUTUBE_LIBRARY_URL} target="_blank" rel="noreferrer">Enable YouTube Data API v3</a><br />3. Open <a href={YOUTUBE_CREDENTIALS_URL} target="_blank" rel="noreferrer">Credentials</a> → Create credentials → API key, then restrict it to YouTube Data API v3<br />4. Copy the key here and connect it</p></div></div>
            <p className="youtube-restriction-note">Website keys may be restricted to this GitHub Pages site. The Mac app needs a key that also permits native requests. If a restriction blocks a request, Google will report it here</p>
            {youtubeLastSyncAt && <p className="youtube-restriction-note">Last successful refresh: {new Date(youtubeLastSyncAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</p>}
            <YouTubeImportNotice status={youtubeStatus} onPause={onPauseYoutubeImport} onResume={onResumeYoutubeImport} onRetry={onRetryYoutubeImport} />
          </section>

          <section className="settings-card export-settings-card">
            <div className="settings-card-heading"><div className="settings-icon lilac"><Icon name="bookmark" size={19} /></div><div><h2>Download Facts</h2><p>Save this workspace with its topic paths and sources</p></div></div>
            <DownloadSettings cards={cards} />
            <p className="export-size-note">Downloads include complete original cards and their sources. Separate files arrive in one ZIP folder.</p>
            {!cards.length && <p className="youtube-restriction-note">Generate or save a fact before downloading it</p>}
          </section>

          <section className="settings-card">
            <div className="settings-card-heading"><div className="settings-icon lilac"><Icon name="user" size={19} /></div><div><h2>Account</h2><p>Google sign-in keeps your mix available across sessions</p></div></div>
            <div className="account-row"><div className="account-avatar">{account ? (String(account.user_metadata?.full_name ?? account.user_metadata?.name ?? account.email ?? "G").slice(0, 1).toUpperCase()) : "L"}</div><div><strong>{account ? String(account.user_metadata?.full_name ?? account.user_metadata?.name ?? account.email ?? "Google account") : "Local workspace"}</strong><span>{account ? (syncStatus === "syncing" ? "Syncing your workspace" : syncStatus === "offline" ? "Offline; local changes are safe" : syncStatus === "error" ? "Sync needs attention" : "Synced to your Google account") : "Not signed in · saved locally"}</span></div><button type="button" className="secondary-button" onClick={account ? onGoogleSignOut : onGoogleSignIn}><Icon name="login" size={15} /> {account ? "Sign out" : "Continue with Google"}</button></div>
            {syncError && <p className="settings-feedback" role="alert">{syncError}</p>}
            <p className="youtube-restriction-note">Workspace cards, saved state, learning history, questions, explanations, topic settings, and fact memory sync when you sign in. Gemini and YouTube API keys sync privately with the same Google account. OAuth credentials and the YouTube catalog stay on this device</p>
          </section>

          <section className="settings-card">
            <div className="settings-card-heading"><div className="settings-icon mint"><Icon name="sun" size={19} /></div><div><h2>Appearance</h2><p>Choose the atmosphere you want to return to</p></div></div>
            <div className="theme-switcher"><button type="button" className={theme === "light" ? "selected" : ""} onClick={() => onThemeChange("light")}><Icon name="sun" size={16} /> Light</button><button type="button" className={theme === "dark" ? "selected" : ""} onClick={() => onThemeChange("dark")}><Icon name="moon" size={16} /> Dark</button></div>
            <label className="reveal-preference-row"><span><strong>Reveal gradually</strong><small>Start each fact with its hook and title, then reveal one sentence at a time. This preference applies on this device.</small></span><input type="checkbox" checked={revealGradually} onChange={(event) => onRevealGraduallyChange(event.target.checked)} /></label>
          </section>
        </div>

        <aside className="settings-side">
          <section className="danger-card"><span className="eyebrow">Advanced</span><h2>Clear the slate</h2><p>Feed reset is gentle. These controls affect the rest of your saved workspace</p><button type="button" className="ghost-button full" onClick={onResetAll}><Icon name="reset" size={15} /> Reset all preferences</button><button type="button" className="danger-button full" onClick={onDeleteLearningData}><Icon name="trash" size={15} /> Delete learning data</button></section>
          <section className="settings-help mobile-use-help"><Icon name="smartphone" size={17} /><div><strong>Use Learned Media on mobile</strong><p>Open the site in Safari or Chrome on your iPhone. In Safari, tap Share → Add to Home Screen to keep it beside your other apps. The layout adapts to narrow screens without horizontal scrolling</p></div></section>
          <section className="settings-help"><Icon name="help" size={17} /><div><strong>Privacy by default</strong><p>Your Google profile and Gemini credential never belong in a prompt. The server only sends topic and preference signals</p></div></section>
        </aside>
      </div>
    </section>
  );
}

function YouTubeImportNotice({ status, onPause, onResume, onRetry }: { status: SettingsViewProps["youtubeStatus"]; onPause: () => void; onResume: () => void; onRetry: () => void }) {
  const progress = useYouTubeImportProgress();
  if (progress.phase === "idle") return null;
  const sourceCount = progress.completedSources !== undefined
    ? `${progress.completedSources}/${progress.totalSources ?? 0} sources · `
    : `${progress.completedChannels}/${progress.totalChannels} channels · `;
  const heading = progress.phase === "paused" ? "Import paused" : status === "refreshing" ? "Refreshing library" : "Library import";
  const action = progress.phase === "paused"
    ? <button type="button" className="ghost-button" onClick={onResume}>Resume</button>
    : progress.phase === "complete" || progress.phase === "error"
      ? <button type="button" className="ghost-button" onClick={onRetry}>Retry</button>
      : <button type="button" className="ghost-button" onClick={onPause}>Pause</button>;
  return <div className="video-import-notice" role="status"><div><strong>{heading}</strong><span>{sourceCount}{progress.importedVideos.toLocaleString()} videos</span></div>{action}</div>;
}
