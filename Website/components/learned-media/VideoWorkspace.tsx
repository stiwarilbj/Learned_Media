"use client";

import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import type { YouTubeChannelRecord, YouTubeTopic, YouTubeVideo, YouTubeWorkspaceState } from "@/lib/youtube";
import { YOUTUBE_TOPICS, filterYouTubeVideos, partitionYouTubeVideoResults, relatedYouTubeVideos, selectRandomVideos } from "@/lib/youtube";
import type { RankedVideoSearchResult } from "@/lib/gemini";
import { watchYouTubePlayback } from "@/lib/youtube-playback";
import { Icon } from "./icons";
import { VirtualizedRows } from "./VirtualizedRows";
import { useYouTubeImportProgress } from "./youtubeImportProgress";

type VideoWorkspaceProps = {
  workspaceId: string;
  workspace: YouTubeWorkspaceState;
  videoById: ReadonlyMap<string, YouTubeVideo>;
  channelById: ReadonlyMap<string, YouTubeChannelRecord>;
  videosByChannel: ReadonlyMap<string, YouTubeVideo[]>;
  videosByTopic: ReadonlyMap<YouTubeTopic | "All", YouTubeVideo[]>;
  youtubeStatus: "not-configured" | "connecting" | "refreshing" | "connected" | "error";
  error?: string;
  searchResults: YouTubeVideo[];
  searchReasons: Record<string, RankedVideoSearchResult>;
  smartSearchLoading: boolean;
  searchPhase: "idle" | "interpreting" | "checking" | "expanding" | "error";
  smartSearchRan: boolean;
  searchHasMore: boolean;
  onOpenSettings: () => void;
  onTabChange: (tab: YouTubeWorkspaceState["activeTab"]) => void;
  onSearchChange: (value: string) => void;
  onSmartSearch: () => void;
  onCancelSearch: () => void;
  onTopicChange: (topic: YouTubeTopic | "All") => void;
  onShuffle: () => void;
  onShowMore: () => void;
  onOpenVideo: (id: string) => void;
  onOpenChannel: (id: string) => void;
  onBack: () => void;
  onBackFromChannel: () => void;
  onSaveVideo: (id: string) => void;
  onPlaybackPosition: (id: string, seconds: number, workspaceId: string) => void;
  playbackFlushRef: MutableRefObject<(() => void) | null>;
  onChannelOrder: (order: YouTubeWorkspaceState["channelOrder"]) => void;
  onPauseImport: () => void;
  onResumeImport: () => void;
  onRetryImport: () => void;
  onRefreshVideos: () => void;
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Date unavailable" : date.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}

function videoUrl(id: string) { return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`; }
const videoRowKey = (video: YouTubeVideo) => video.id;

function YouTubePlayer({ video, workspaceId, initialSeconds, onPlaybackPosition, playbackFlushRef, onEnded }: {
  video: YouTubeVideo;
  workspaceId: string;
  initialSeconds: number;
  onPlaybackPosition: VideoWorkspaceProps["onPlaybackPosition"];
  playbackFlushRef: VideoWorkspaceProps["playbackFlushRef"];
  onEnded: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ onPlaybackPosition, onEnded });
  callbacks.current = { onPlaybackPosition, onEnded };
  // Resume once when opening this video. Saving progress must not reload its iframe.
  const [resumeSecond] = useState(() => Number.isFinite(initialSeconds) ? Math.max(0, Math.floor(initialSeconds)) : 0);
  const src = `https://www.youtube.com/embed/${encodeURIComponent(video.id)}?enablejsapi=1&origin=https%3A%2F%2Fstiwarilbj.github.io&rel=0&playsinline=1${resumeSecond ? `&start=${resumeSecond}` : ""}`;
  useEffect(() => {
    if (!iframeRef.current) return;
    const playback = watchYouTubePlayback(iframeRef.current, {
      initialSeconds: resumeSecond,
      saveIntervalMs: 30_000,
      onSave: (seconds) => callbacks.current.onPlaybackPosition(video.id, seconds, workspaceId),
      onEnded: () => callbacks.current.onEnded()
    });
    playbackFlushRef.current = playback.flush;
    return () => {
      playback.stop();
      if (playbackFlushRef.current === playback.flush) playbackFlushRef.current = null;
    };
  }, [playbackFlushRef, resumeSecond, video.id, workspaceId]);
  return <iframe ref={iframeRef} title={video.title} src={src} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
}

const VideoCard = memo(function VideoCard({ video, saved, reason, onOpenVideo, onSaveVideo }: { video: YouTubeVideo; saved: boolean; reason?: RankedVideoSearchResult; onOpenVideo: (id: string) => void; onSaveVideo: (id: string) => void }) {
  return <article className="video-card" data-video-id={video.id}>
    <button type="button" className="video-card-main" onClick={() => onOpenVideo(video.id)} aria-label={`Watch ${video.title}`}>
      <div className="video-thumbnail">{video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" loading="lazy" decoding="async" width="320" height="180" /> : <span><Icon name="image" size={22} /></span>}<small>{video.durationLabel}</small></div>
      <div className="video-card-copy"><h3>{video.title}</h3><p>{video.channelName}</p><time dateTime={video.publishedAt}>{formatDate(video.publishedAt)}</time></div>
    </button>
    <button type="button" className={`video-save-button ${saved ? "saved" : ""}`} onClick={() => onSaveVideo(video.id)} aria-label={saved ? "Remove from saved videos" : "Save video"}><Icon name="bookmark" size={16} /></button>
    {reason && <details className="video-match-reason"><summary>{reason.relevance === "broader" ? "Broader recommendation" : "Why this matches"}</summary><p>{reason.explanation}</p><small>{reason.support.join(" · ")}</small></details>}
  </article>;
});

function VideoList({ videos, savedIds, reasons, smartSearchRan, emptyState = "search", onOpenVideo, onSaveVideo }: { videos: YouTubeVideo[]; savedIds: ReadonlySet<string>; reasons?: Record<string, RankedVideoSearchResult>; smartSearchRan?: boolean; emptyState?: "search" | "channel" | "saved" | "history"; onOpenVideo: (id: string) => void; onSaveVideo: (id: string) => void }) {
  const [viewportWidth, setViewportWidth] = useState(1200);
  useEffect(() => {
    const update = () => setViewportWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);
  const renderVideo = useCallback((video: YouTubeVideo) => <VideoCard video={video} saved={savedIds.has(video.id)} reason={reasons?.[video.id]} onOpenVideo={onOpenVideo} onSaveVideo={onSaveVideo} />, [onOpenVideo, onSaveVideo, reasons, savedIds]);
  const { strong, broader } = useMemo(() => partitionYouTubeVideoResults(videos, reasons), [videos, reasons]);
  if (!videos.length) {
    const emptyCopy = emptyState === "saved"
      ? ["No saved videos yet", "Save a video from Discover or a channel and it will appear here."]
      : emptyState === "history"
        ? ["No watch history yet", "Videos you open will appear here so you can pick up where you left off."]
        : emptyState === "channel"
          ? ["No videos match this search", "Try another phrase or adjust the topic and channel filters."]
          : smartSearchRan
            ? ["No relevant approved videos found", "No match is supported by the approved catalog metadata. Try another phrase or remove a conflicting filter."]
            : ["No approved videos match that yet", "Try another phrase, topic, or channel. The search stays inside the approved collection."];
    return <div className="video-empty"><div className="empty-orbit"><Icon name={emptyState === "saved" ? "bookmark" : emptyState === "history" ? "history" : "search"} size={24} /></div><h2>{emptyCopy[0]}</h2><p>{emptyCopy[1]}</p></div>;
  }
  const columns = viewportWidth > 900 ? 3 : viewportWidth > 620 ? 2 : 1;
  const grid = (items: YouTubeVideo[]) => <VirtualizedRows items={items} columns={columns} estimatedHeight={viewportWidth <= 620 ? 285 : 260} gap={13} className="video-grid" getKey={videoRowKey} renderItem={renderVideo} />;
  return <>{strong.length > 0 && grid(strong)}{broader.length > 0 && <section aria-label="Broader recommendations"><h3>Broader recommendations</h3>{grid(broader)}</section>}</>;
}

function VideoTabs({ activeTab, savedCount, onTabChange }: { activeTab: YouTubeWorkspaceState["activeTab"]; savedCount: number; onTabChange: (tab: YouTubeWorkspaceState["activeTab"]) => void }) {
  return <div className="video-tabs" role="tablist" aria-label="Video views" onKeyDown={event => {
    const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
    const current=buttons.indexOf(document.activeElement as HTMLButtonElement);let next:number;
    if(event.key==='ArrowRight')next=(current+1)%buttons.length;else if(event.key==='ArrowLeft')next=(current+buttons.length-1)%buttons.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;else return;
    event.preventDefault();buttons[next]?.focus();buttons[next]?.click();
  }}>{([["discover", "Discover"], ["channels", "Channels"], ["saved", "Saved"], ["history", "History"]] as const).map(([tab, label]) => <button type="button" role="tab" aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1} className={activeTab === tab ? "active" : ""} key={tab} onClick={() => onTabChange(tab)}>{label}{tab === "saved" && savedCount ? <small>{savedCount}</small> : null}</button>)}</div>;
}

export function VideoWorkspace({ workspaceId, workspace, videoById, channelById, videosByChannel, videosByTopic, youtubeStatus, error, searchResults, searchReasons, smartSearchLoading, searchPhase, smartSearchRan, searchHasMore, onOpenSettings, onTabChange, onSearchChange, onSmartSearch, onCancelSearch, onTopicChange, onShuffle, onShowMore, onOpenVideo, onOpenChannel, onBack, onBackFromChannel, onSaveVideo, onPlaybackPosition, playbackFlushRef, onChannelOrder, onPauseImport, onResumeImport, onRetryImport, onRefreshVideos }: VideoWorkspaceProps) {
  const [endedIdentity, setEndedIdentity] = useState<string | null>(null);
  const showMoreRef = useRef<HTMLDivElement>(null);
  const videoViewRef = useRef<HTMLElement>(null);
  const tabChangePending = useRef(false);

  const changeTab = (tab: YouTubeWorkspaceState["activeTab"]) => {
    tabChangePending.current = tab !== workspace.activeTab || Boolean(workspace.selectedVideoId || workspace.selectedChannelId);
    onTabChange(tab);
  };

  useLayoutEffect(() => {
    if (!tabChangePending.current) return;
    tabChangePending.current = false;
    const videoView = videoViewRef.current;
    // A sticky tab can be clicked while the heading is above the viewport.
    videoView?.scrollIntoView({ block: "start" });
    const selectedTab = videoView?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
    selectedTab?.focus({ preventScroll: true });
    selectedTab?.scrollIntoView({ block: "nearest" });
  }, [workspace.activeTab, workspace.selectedVideoId, workspace.selectedChannelId]);

  const savedIds = useMemo(() => new Set(workspace.savedIds), [workspace.savedIds]);
  const deferredSearchText = useDeferredValue(workspace.searchText);
  const activeVideo = workspace.selectedVideoId ? videoById.get(workspace.selectedVideoId) : undefined;
  const activeIdentity = activeVideo ? `${workspaceId}:${activeVideo.id}` : null;
  const ended = activeIdentity !== null && endedIdentity === activeIdentity;
  const handleOpenVideo = useCallback((id: string) => { setEndedIdentity(null); onOpenVideo(id); }, [onOpenVideo]);
  useEffect(() => { setEndedIdentity(null); }, [workspaceId]);
  const activeChannel = workspace.selectedChannelId ? channelById.get(workspace.selectedChannelId) : undefined;
  const channelVideos = useMemo(() => {
    if (!activeChannel) return [];
    const channelPool = videosByChannel.get(activeChannel.id) ?? [];
    const matches = smartSearchRan || deferredSearchText.trim()
      ? searchResults.filter((video) => video.channelId === activeChannel.id)
      : filterYouTubeVideos(channelPool, "", workspace.selectedTopic, activeChannel.id);
    if (workspace.channelOrder === "relevance") return matches;
    if (workspace.channelOrder === "newest") return [...matches].sort((left, right) => right.publishedAt.localeCompare(left.publishedAt));
    if (workspace.channelOrder === "oldest") return [...matches].sort((left, right) => left.publishedAt.localeCompare(right.publishedAt));
    return selectRandomVideos(matches, matches.length, [], workspace.prioritizeRecentByChannel);
  }, [activeChannel, deferredSearchText, searchResults, smartSearchRan, videosByChannel, workspace.channelOrder, workspace.prioritizeRecentByChannel, workspace.selectedTopic]);
  const historyVideos = useMemo(() => workspace.history.map((item) => videoById.get(item.videoId)).filter((video): video is YouTubeVideo => Boolean(video)), [videoById, workspace.history]);
  const savedVideos = useMemo(() => workspace.savedIds.map((id) => videoById.get(id)).filter((video): video is YouTubeVideo => Boolean(video)), [videoById, workspace.savedIds]);
  const relatedPool = useMemo(() => {
    if (!ended || !activeVideo) return [];
    const seen = new Set<string>();
    const pool: YouTubeVideo[] = [];
    for (const topic of activeVideo.topics) {
      for (const video of videosByTopic.get(topic) ?? []) {
        if (video.id === activeVideo.id || seen.has(video.id)) continue;
        seen.add(video.id);
        pool.push(video);
      }
    }
    return pool;
  }, [activeVideo, ended, videosByTopic]);
  const related = useMemo(() => ended && activeVideo ? relatedYouTubeVideos(relatedPool, activeVideo, 6, workspace.prioritizeRecentByChannel) : [], [activeVideo, ended, relatedPool, workspace.prioritizeRecentByChannel]);

  useEffect(() => {
    if (workspace.activeTab !== "discover" || workspace.selectedVideoId || workspace.selectedChannelId || workspace.searchText.trim() || smartSearchRan || !workspace.videos.length) return;
    const sentinel = showMoreRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.unobserve(sentinel);
      onShowMore();
    }, { rootMargin: "400px 0px" });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onShowMore, smartSearchRan, workspace.activeTab, workspace.discoverIds.length, workspace.searchText, workspace.selectedChannelId, workspace.selectedVideoId, workspace.videos.length]);

  if (activeVideo) return <section className="content-view video-workspace" ref={videoViewRef}>
    <VideoTabs activeTab={workspace.activeTab} savedCount={workspace.savedIds.length} onTabChange={changeTab} />
    <button type="button" className="text-button video-back-button" onClick={() => { setEndedIdentity(null); onBack(); }}><Icon name="chevronRight" size={15} /> Back to videos</button>
    <div className="video-player-layout">
      <div className="video-player-column">
        <div className="video-player-shell">{activeVideo.embedAvailable ? <YouTubePlayer key={`${workspaceId}:${activeVideo.id}`} video={activeVideo} workspaceId={workspaceId} initialSeconds={workspace.playbackPositions[activeVideo.id] ?? 0} onPlaybackPosition={onPlaybackPosition} playbackFlushRef={playbackFlushRef} onEnded={() => setEndedIdentity(`${workspaceId}:${activeVideo.id}`)} /> : <div className="video-unavailable"><Icon name="external" size={24} /><strong>Watch this one on YouTube</strong><a href={videoUrl(activeVideo.id)} target="_blank" rel="noreferrer">Open video</a></div>}</div>
        <div className="video-player-heading"><div><span className="eyebrow">Now watching</span><h1>{activeVideo.title}</h1><p>{activeVideo.channelName} · {formatDate(activeVideo.publishedAt)} · {activeVideo.durationLabel}</p></div><button type="button" className={`secondary-button ${workspace.savedIds.includes(activeVideo.id) ? "selected" : ""}`} onClick={() => onSaveVideo(activeVideo.id)}><Icon name="bookmark" size={15} /> {workspace.savedIds.includes(activeVideo.id) ? "Saved" : "Save video"}</button></div>
        <div className="video-player-links"><a className="ghost-button" href={videoUrl(activeVideo.id)} target="_blank" rel="noreferrer">Watch on YouTube <Icon name="external" size={13} /></a><span>{activeVideo.topics.join(" · ")}</span></div>
        {ended && related.length > 0 && <section className="video-related"><div className="section-heading"><div><span className="eyebrow">Up next to explore</span><h2>More like this</h2></div></div><VideoList videos={related} savedIds={savedIds} onOpenVideo={handleOpenVideo} onSaveVideo={onSaveVideo} /></section>}
      </div>
    </div>
  </section>;

  if (activeChannel) return <section className="content-view video-workspace" ref={videoViewRef}>
    <button type="button" className="text-button video-back-button" onClick={onBackFromChannel}><Icon name="chevronRight" size={15} /> All channels</button>
    <div className="view-heading video-heading"><div><span className="eyebrow">Channel catalog</span><h1>{activeChannel.name}</h1><p>{activeChannel.videoCount.toLocaleString()} imported videos from this approved channel</p></div></div>
    <VideoTabs activeTab={workspace.activeTab} savedCount={workspace.savedIds.length} onTabChange={changeTab} />
    <div className="video-controls"><label className="video-search"><Icon name="search" size={16} /><input type="search" value={workspace.searchText} onChange={(event) => onSearchChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onSmartSearch(); } }} placeholder="Search this channel" aria-label="Search this channel" enterKeyHint="search" /></label><button type="button" className="ghost-button" onClick={onSmartSearch} disabled={smartSearchLoading || !workspace.searchText.trim()} title="Search by meaning in the approved catalog">{smartSearchLoading ? "Searching" : "Smart search"}</button><select value={workspace.channelOrder} onChange={(event) => onChannelOrder(event.target.value as YouTubeWorkspaceState["channelOrder"])} aria-label="Sort channel videos"><option value="relevance">Relevance</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="random">Random</option></select></div>
    <SearchProgress loading={smartSearchLoading} phase={searchPhase} onCancel={onCancelSearch} />
    {searchPhase === "error" && error && <p className="video-search-error" role="alert">{error}</p>}
    <VideoList videos={channelVideos} savedIds={savedIds} reasons={searchReasons} smartSearchRan={smartSearchRan} emptyState={deferredSearchText.trim() ? "channel" : "search"} onOpenVideo={handleOpenVideo} onSaveVideo={onSaveVideo} />
    {deferredSearchText.trim() && searchHasMore && <div className="video-show-more"><button type="button" className="small-load-button" onClick={onShowMore} disabled={smartSearchLoading}>Show more matching videos</button></div>}
  </section>;

  const sortedChannels = [...workspace.channels].sort((a, b) => a.name.localeCompare(b.name));
  if (workspace.activeTab === "channels") return <section className="content-view video-workspace" ref={videoViewRef}><div className="view-heading video-heading"><div><span className="eyebrow">Approved creators</span><h1>Channels worth wandering through</h1><p>Every catalog here is limited to the channels you approved</p></div></div>{workspace.libraryIncomplete && <ImportNotice error={error} onPause={onPauseImport} onResume={onResumeImport} onRetry={onRetryImport} />}<VideoTabs activeTab={workspace.activeTab} savedCount={workspace.savedIds.length} onTabChange={changeTab} />{sortedChannels.length ? <div className="channel-grid">{sortedChannels.map((channel) => <button type="button" className="channel-card" key={channel.id} onClick={() => onOpenChannel(channel.id)}>{channel.thumbnailUrl ? <img src={channel.thumbnailUrl} alt="" /> : <span className="channel-avatar">{channel.name.slice(0, 1)}</span>}<span><strong>{channel.name}</strong><small>{channel.videoCount.toLocaleString()} videos</small></span><Icon name="chevronRight" size={17} /></button>)}</div> : <EmptyVideoSetup onOpenSettings={onOpenSettings} />}</section>;

  let videos = searchResults;
  if (workspace.activeTab === "saved") videos = savedVideos;
  if (workspace.activeTab === "history") videos = historyVideos;
  const title = workspace.activeTab === "saved" ? "Saved videos" : workspace.activeTab === "history" ? "Watch history" : "A calmer way to find something good";
  return <section className="content-view video-workspace" ref={videoViewRef}>
    <div className="view-heading video-heading"><div><span className="eyebrow">Learned Media Videos</span><h1>{title}</h1><p>{workspace.activeTab === "saved" ? "The videos you saved for another time" : workspace.activeTab === "history" ? "Videos you have opened in this workspace" : "Discover approved creators, search their full imported catalogs, and watch without leaving your workspace"}</p></div>{workspace.activeTab === "discover" && <div className="video-heading-actions"><button type="button" className="secondary-button" onClick={onRefreshVideos} disabled={youtubeStatus === "connecting" || youtubeStatus === "refreshing"}><Icon name="reset" size={15} /> Refresh videos</button><button type="button" className="secondary-button" onClick={onShuffle} disabled={!workspace.videos.length}><Icon name="reset" size={15} /> Shuffle</button><button type="button" className="primary-button small" onClick={onShowMore} disabled={!workspace.videos.length || Boolean(workspace.searchText.trim() && !searchHasMore)}><Icon name="plus" size={15} /> Show more</button></div>}</div>
    {(youtubeStatus === "connecting" || youtubeStatus === "refreshing") && <ImportNotice error={error} onPause={onPauseImport} onResume={onResumeImport} onRetry={onRetryImport} />}
    {youtubeStatus === "error" && <ImportNotice error={error} onPause={onPauseImport} onResume={onResumeImport} onRetry={onRetryImport} />}
    {workspace.libraryIncomplete && youtubeStatus !== "connecting" && youtubeStatus !== "refreshing" && <div className="video-incomplete"><Icon name="help" size={15} /> This library is still incomplete. You can browse now and resume importing from Settings</div>}
    <VideoTabs activeTab={workspace.activeTab} savedCount={workspace.savedIds.length} onTabChange={changeTab} />
    {workspace.activeTab === "discover" && <>
      <div className="video-controls"><label className="video-search"><Icon name="search" size={16} /><input type="search" value={workspace.searchText} onChange={(event) => onSearchChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onSmartSearch(); } }} placeholder="Search approved videos" aria-label="Search approved videos" enterKeyHint="search" /></label><button type="button" className="ghost-button" onClick={onSmartSearch} disabled={smartSearchLoading || !workspace.searchText.trim()} title="Search by meaning in the approved catalog">{smartSearchLoading ? "Searching" : "Smart search"}</button></div>
      <SearchProgress loading={smartSearchLoading} phase={searchPhase} onCancel={onCancelSearch} />
      {searchPhase === "error" && error && <p className="video-search-error" role="alert">{error}</p>}
      <div className="video-topic-filters" aria-label="Video topics"><button type="button" className={workspace.selectedTopic === "All" ? "active" : ""} onClick={() => onTopicChange("All")}>All topics</button>{YOUTUBE_TOPICS.map((topic) => <button type="button" key={topic} className={workspace.selectedTopic === topic ? "active" : ""} onClick={() => onTopicChange(topic)}>{topic}</button>)}</div>
    </>}
    {workspace.videos.length || workspace.activeTab !== "discover" ? <VideoList videos={videos} savedIds={savedIds} reasons={searchReasons} smartSearchRan={smartSearchRan} emptyState={workspace.activeTab === "saved" ? "saved" : workspace.activeTab === "history" ? "history" : "search"} onOpenVideo={handleOpenVideo} onSaveVideo={onSaveVideo} /> : <EmptyVideoSetup onOpenSettings={onOpenSettings} />}
    {workspace.activeTab === "discover" && workspace.videos.length > 0 && <div className="video-show-more" ref={showMoreRef}><button type="button" className="small-load-button" onClick={onShowMore} disabled={Boolean(workspace.searchText.trim() && !searchHasMore)}>Show more approved videos</button></div>}
    {workspace.videos.length > 0 && <p className="video-library-note">{workspace.videos.length.toLocaleString()} approved videos available · No view, like, or comment counts are shown{workspace.lastSyncAt ? ` · Last refresh ${new Date(workspace.lastSyncAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : ""}</p>}
    {void onPlaybackPosition}
  </section>;
}

function SearchProgress({ loading, phase, onCancel }: { loading: boolean; phase: VideoWorkspaceProps["searchPhase"]; onCancel: () => void }) {
  if (!loading) return null;
  const label = phase === "interpreting" ? "Understanding your search" : phase === "expanding" ? "Looking more broadly" : "Checking matches";
  return <div className="video-search-progress" role="status"><span>{label}</span><button type="button" className="text-button" onClick={onCancel}>Cancel</button></div>;
}

function ImportNotice({ error, onPause, onResume, onRetry }: { error?: string; onPause: () => void; onResume: () => void; onRetry: () => void }) {
  const progress = useYouTubeImportProgress();
  const completed = `${progress.completedChannels}/${progress.totalChannels} channels`;
  return <div className="video-import-notice" role="status"><div><strong>{progress.phase === "paused" ? "Import paused" : "Building your approved library"}</strong><span>{completed} · {progress.importedVideos.toLocaleString()} videos imported{error ? ` · ${error}` : ""}</span></div>{progress.phase === "paused" ? <button type="button" className="ghost-button" onClick={onResume}>Resume</button> : progress.phase === "complete" || progress.phase === "error" ? <button type="button" className="ghost-button" onClick={onRetry}>Retry</button> : <button type="button" className="ghost-button" onClick={onPause}>Pause</button>}</div>;
}

function EmptyVideoSetup({ onOpenSettings }: { onOpenSettings: () => void }) {
  return <div className="video-empty"><div className="empty-orbit"><Icon name="image" size={24} /></div><h2>Connect YouTube to start discovering</h2><p>Paste your own YouTube Data API key in Settings. The catalog stays limited to the approved creators and videos</p><button type="button" className="primary-button" onClick={onOpenSettings}>Open video settings</button></div>;
}
