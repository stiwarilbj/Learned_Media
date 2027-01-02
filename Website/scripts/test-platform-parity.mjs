import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),ts=require('typescript');
require('node:module')._extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const web=require('../lib/topic-tree.ts'),catalog=require('../lib/topic-catalog.ts'),preferences=require('../lib/topic-preferences.ts'),youtube=require('../lib/youtube.ts'),storage=require('../lib/snapshot-validation.ts'),videoMetadata=require('../lib/video-metadata.ts');
const workerRecovery=require('../lib/worker-recovery.ts');
const testRecovery={createRecoveringSearchWorker:factory=>workerRecovery.createRecoveringSearchWorker(factory,{clock:{now:()=>0,schedule:()=>0,cancel(){}}})};
const scope={Map,Set,WeakMap,Date,Math,performance,TextEncoder};
runInNewContext(readFileSync(new URL('../../App/Resources/frontend/background-work.js',import.meta.url),'utf8'),scope);
runInNewContext(readFileSync(new URL('../../App/Resources/frontend/shared-policy.js',import.meta.url),'utf8'),scope);
const mac=scope.LEARNED_MEDIA_SHARED,clean=x=>JSON.parse(JSON.stringify(x));
const native=readFileSync(new URL('../../App/Resources/frontend/app.js',import.meta.url),'utf8');
function extract(name,next){return native.slice(native.indexOf('  function '+name+'('),native.indexOf('  function '+next+'('));}
test('complete finalized catalog, aliases, paths, order and defaults agree',()=>{
 assert.deepEqual(clean(mac.createCatalogTopics()),clean(catalog.createCatalogTopics()));
 assert.equal(mac.flattenTopics(mac.createCatalogTopics()).length,16097);
 assert.equal(mac.TOPIC_CATALOG_VERSION,catalog.TOPIC_CATALOG_VERSION);
 assert.deepEqual(clean(mac.DEFAULT_SETTINGS),require('../lib/demo-data.ts').DEFAULT_SETTINGS);
});
test('selection, weights, compact restoration and legacy custom IDs agree',()=>{
 let tree=catalog.createCatalogTopics();const leaf=web.flattenTopics(tree).find(x=>!x.children?.length);
 tree=web.toggleTopicSelection(tree,leaf.id);tree=web.updateTopicTree(tree,leaf.id,n=>({...n,weight:27}));
 tree=tree.concat({id:'legacy-c++',label:'C++',custom:true,weight:10,selected:true});
 const compact=preferences.compactTopicPreferences(tree);
 assert.deepEqual(clean(mac.restoreTopicPreferences(clean(compact))),clean(preferences.restoreTopicPreferences(compact)));
 assert.deepEqual(clean(mac.migrateTopicTree(clean(tree))),clean(web.migrateTopicTree(tree)));
 assert.equal(mac.selectedLeafCount(mac.restoreTopicPreferences(clean(compact))),2);
});
test('every approved identity, individual video and recency default is identical',()=>{
 for(const key of ['APPROVED_YOUTUBE_CHANNELS','APPROVED_INDIVIDUAL_VIDEOS','DEFAULT_YOUTUBE_RECENCY_PREFERENCES','YOUTUBE_TOPICS','YOUTUBE_CATALOG_VERSION'])assert.deepEqual(clean(mac.youtube[key]),clean(youtube[key]));
 assert.ok(mac.youtube.APPROVED_INDIVIDUAL_VIDEOS.some(v=>(v.videoId || v.id)==='QTQVZuBV9oA'));
});
test('native worker sender captures compact initialization, forced rebuild, and incremental payloads',()=>{
 const messages=[];
 class FakeWorker{postMessage(message){messages.push(message);}terminate(){}}
 const source={id:'compact-source',channelId:'approved-channel',channelName:'Approved Channel',title:'Gravitational lensing',description:'Full searchable description. '.repeat(12),tags:['astronomy','optics'],topics:['Science','Astronomy'],publishedAt:'2025-01-01T00:00:00Z',durationSeconds:642,approved:true,special:false,sourceIds:['playlist:approved'],thumbnailUrl:'https://example.test/full.jpg',thumbnailWidth:1280,thumbnailHeight:720,durationLabel:'10:42',embedAvailable:true,metadataRefreshedAt:1234,unrelatedImportField:'retain'};
 const state={youtube:{catalogVersion:3,videos:[source]}};
 const context={state,videoSearch:{VIDEO_SEMANTIC_VERSION:9},window:{LEARNED_MEDIA_VIDEO_METADATA:videoMetadata,LEARNED_MEDIA_WORKER_RECOVERY:testRecovery},shared:mac,youtubeIndexPolicy:'',youtubeIndexedVideos:null,youtubeIndexRevision:0,youtubeById:new Map(),youtubeVideosByTopic:new Map(),youtubeVideosByChannel:new Map(),youtubeSemanticWorker:null,youtubeWorkerPatchQueue:null,youtubeSemanticWorkerFailed:false,youtubeWorkerPending:new Map(),youtubeSmartSearchCache:{clear(){}},preparedVideoSearchCache:{clear(){}},Worker:FakeWorker};
 const indexStart=native.indexOf('  function videoSearchIndex('),indexEnd=native.indexOf('\n  async function localVideoCandidates(',indexStart);
 runInNewContext(native.slice(indexStart,indexEnd)+';api={videoSearchIndex};',context);
 context.api.videoSearchIndex();
 assert.equal(messages.length,1);
 assert.equal(messages[0].type,'initialize');
 assert.deepEqual(clean(messages[0].videos[0]),clean(videoMetadata.toVideoSearchDocument(source)));
 assert.deepEqual(Object.keys(messages[0].videos[0]),['id','channelId','channelName','title','description','tags','topics','publishedAt','durationSeconds','approved','special','sourceIds']);
 assert.equal(state.youtube.videos[0].thumbnailUrl,source.thumbnailUrl,'the primary catalog retains complete display and import data');

 const displayUpdate={...source,thumbnailUrl:'https://example.test/updated.jpg',durationLabel:'10:43'};
 state.youtube.videos=[displayUpdate];context.api.videoSearchIndex();
 assert.equal(messages.length,1,'display-only changes do not send an incremental worker update');
 assert.equal(context.youtubeById.get(source.id).thumbnailUrl,displayUpdate.thumbnailUrl,'the main-thread comparison map still has the full newest record');

 let searchableUpdate={...displayUpdate,description:displayUpdate.description+'New searchable passage.'};
 state.youtube.videos=[searchableUpdate];context.api.videoSearchIndex();
 searchableUpdate={...searchableUpdate,title:'Latest searchable title'};
 state.youtube.videos=[searchableUpdate];context.api.videoSearchIndex();
 state.youtube.videos=[];context.api.videoSearchIndex();
 state.youtube.videos=[searchableUpdate];context.api.videoSearchIndex();
 assert.equal(messages.length,1,'a rapid burst stays pending until one flush');
 context.youtubeWorkerPatchQueue.flush();
 assert.equal(messages.length,2);assert.equal(messages[1].type,'update');
 assert.deepEqual(clean(messages[1].upserts[0]),clean(videoMetadata.toVideoSearchDocument(searchableUpdate)));
 assert.equal(messages[1].upserts[0].thumbnailUrl,undefined);
 assert.deepEqual(clean(messages[1].removeIds),[],'delete then reinsert is one final upsert');
 assert.equal(messages[1].baseRevision,1);
 assert.equal(messages[1].revision,5);

 searchableUpdate={...searchableUpdate,title:'Rebuilt title'};
 state.youtube.videos=[searchableUpdate];context.api.videoSearchIndex();
 context.api.videoSearchIndex(true);
 if(context.youtubeWorkerPatchQueue) context.youtubeWorkerPatchQueue.flush();
 assert.equal(messages.length,3);assert.equal(messages[2].type,'initialize','forced rebuild uses compact initialization documents');
 assert.deepEqual(clean(messages[2].videos[0]),clean(videoMetadata.toVideoSearchDocument(searchableUpdate)));
 assert.equal(context.youtubeIndexedVideos[0].unrelatedImportField,'retain');

 const page=readFileSync(new URL('../../Website/app/page.tsx',import.meta.url),'utf8');
 assert.match(page,/videos: nextVideos\.map\(toVideoSearchDocument\)/,'website rebuilds and initialization project documents');
 assert.match(page,/upserts: patch\.upserts\.map\(toVideoSearchDocument\)/,'website incremental updates project only changed searchable records');
 assert.match(page,/videos: initialVideos\.map\(toVideoSearchDocument\)/,'website startup projects initial records');
 const webWorker=readFileSync(new URL('../../Website/workers/youtube-search.worker.ts',import.meta.url),'utf8');
 assert.match(webWorker,/Map<string, IndexedVideoSearchMetadata>/);
 assert.match(webWorker,/indexVideoSearchMetadata\(video, staged\.get\(video\.id\)\)/,'website prepares fields during initial indexing and reuses prior fields for duplicate IDs');
 assert.match(webWorker,/indexVideoSearchMetadata\(video, previous\)/,'website incremental indexing reuses unchanged derived fields');
 const nativeWorker=readFileSync(new URL('../../App/Resources/frontend/youtube-search.worker.js',import.meta.url),'utf8');
 assert.match(nativeWorker,/LEARNED_MEDIA_VIDEO_SEARCH\.indexVideoSearchMetadata\(video, previous\)/,'Mac indexes the same prepared fields and reuses unchanged values');
});
test('website worker sender captures compact initialization, forced rebuild, and changed-only upserts',async()=>{
 const page=readFileSync(new URL('../../Website/app/page.tsx',import.meta.url),'utf8');
 const start=page.indexOf('const syncYouTubeSearchIndex = useCallback('),end=page.indexOf('\n  }, []);',start);
 assert.ok(start>=0&&end>start,'locate the real website sender callback');
 const callback=page.slice(start+'const syncYouTubeSearchIndex = useCallback('.length,end+4);
 const requestStart=page.indexOf('const requestYouTubeWorkerSearch = useCallback('),requestEnd=page.indexOf('\n  }, []);',requestStart);
 const requestCallback=page.slice(requestStart+'const requestYouTubeWorkerSearch = useCallback('.length,requestEnd+4);
 const compiled=require('typescript').transpileModule(`const syncYouTubeSearchIndex = ${callback}; const requestYouTubeWorkerSearch = ${requestCallback}; globalThis.api = { syncYouTubeSearchIndex, requestYouTubeWorkerSearch };`,{compilerOptions:{target:require('typescript').ScriptTarget.ES2022}}).outputText;
 const messages=[];
 const worker={postMessage(message){messages.push(message);}};
 const context={DOMException,youtubeSearchRequestId:{current:0},YOUTUBE_CATALOG_VERSION:youtube.YOUTUBE_CATALOG_VERSION,VIDEO_SEMANTIC_VERSION:9,createVideoSearchPatchQueue:videoMetadata.createVideoSearchPatchQueue,youtubeSearchWorkerPatches:{current:null},toVideoSearchDocument:videoMetadata.toVideoSearchDocument,diffVideoSearchMetadata:videoMetadata.diffVideoSearchMetadata,setYoutubeSearchIndexRevision(){},youtubeSearchWorker:{current:worker},youtubeSearchWorkerReady:{current:true},youtubeSearchWorkerPendingVideos:{current:null},youtubeSearchWorkerIndexedVideos:{current:new Map()},youtubeSearchWorkerRevision:{current:0},youtubeSearchWorkerNeedsRebuild:{current:false},youtubeSearchWorkerPolicy:{current:''},youtubeSearchPending:{current:new Map()}};
 runInNewContext(compiled,context);
 const source={id:'web-video',channelId:'c',channelName:'Channel',title:'Gravitational lensing',description:'Complete description. '.repeat(10),tags:['astronomy'],topics:['Science'],publishedAt:'2025-01-01',durationSeconds:600,approved:true,special:false,sourceIds:['playlist:approved'],thumbnailUrl:'https://example.test/full.jpg',durationLabel:'10:00',embedAvailable:true};
 context.api.syncYouTubeSearchIndex([source]);
 assert.equal(messages[0].type,'initialize');
 assert.deepEqual(clean(messages[0].videos[0]),clean(videoMetadata.toVideoSearchDocument(source)));
 assert.equal(context.youtubeSearchWorkerIndexedVideos.current.get(source.id).thumbnailUrl,source.thumbnailUrl,'website index comparison map remains a full-record map');
 context.youtubeSearchWorkerReady.current=true; // emulate the worker's ready reply after initialization

 const displayOnly={...source,thumbnailUrl:'https://example.test/new.jpg',durationLabel:'10:01'};
 context.api.syncYouTubeSearchIndex([displayOnly]);
 assert.equal(messages.length,1,'display-only changes do not create worker updates');
 let changed={...displayOnly,description:displayOnly.description+'Added searchable content.'};
 context.api.syncYouTubeSearchIndex([changed]);
 changed={...changed,title:'Latest title'};
 context.api.syncYouTubeSearchIndex([changed]);
 context.api.syncYouTubeSearchIndex([]);
 context.api.syncYouTubeSearchIndex([changed]);
 assert.equal(messages.length,1,'website coalesces the burst before projecting a patch');
 context.youtubeSearchWorkerPatches.current.flush();
 assert.equal(messages.length,2);assert.equal(messages[1].type,'update');
 assert.deepEqual(clean(messages[1].upserts[0]),clean(videoMetadata.toVideoSearchDocument(changed)));
 assert.equal(messages[1].upserts[0].thumbnailUrl,undefined);
 assert.deepEqual(clean(messages[1].removeIds),[],'delete then reinsert is one final upsert');
 assert.equal(messages[1].baseRevision,1);
 assert.equal(messages[1].revision,5);

 changed={...changed,title:'Rebuilt title'};
 context.api.syncYouTubeSearchIndex([changed]);
 context.api.syncYouTubeSearchIndex([changed],true);
 context.youtubeSearchWorkerPatches.current.flush();
 assert.equal(messages.length,3);assert.equal(messages[2].type,'initialize','forced rebuild posts projected documents');
 assert.deepEqual(clean(messages[2].videos[0]),clean(videoMetadata.toVideoSearchDocument(changed)));
 context.youtubeSearchWorkerReady.current=true;
 changed={...changed,title:'Search immediately after editing'};
 context.api.syncYouTubeSearchIndex([changed]);
 assert.equal(messages.length,3);
 const result=context.api.requestYouTubeWorkerSearch({query:'history',plan:{terms:['history']},topic:'All',limit:80},new AbortController().signal);
 assert.deepEqual(messages.slice(-2).map(message=>message.type),['update','search'],'search flushes the pending patch before its own message');
 assert.equal(messages.at(-1).revision,messages.at(-2).revision);
 const pending=context.youtubeSearchPending.current.get(messages.at(-1).requestId);
 pending.signal.removeEventListener('abort',pending.onAbort);
 context.youtubeSearchPending.current.clear();pending.resolve({candidates:[]});await result;
});
test('approved channel pools and lossless YouTube activity merging match on web and Mac',()=>{
 const videos=Array.from({length:30000},(_,index)=>({id:String(index),approved:index%17!==0,title:index===15?'A #Shorts clip':'Video '+index,description:'',tags:[],channelName:'Channel',channelId:'c'+index%10,topics:index%2?['Science']:['History'],publishedAt:'2025-01-01'}));
 const websitePools=youtube.createYouTubeChannelPools(videos),nativePools=mac.youtube.createYouTubeChannelPools(videos);
 const poolIDs=pools=>Array.from(pools,([channelId,pool])=>[channelId,pool.map(video=>video.id)]);
 assert.deepEqual(clean(poolIDs(nativePools)),clean(poolIDs(websitePools)));
 for(const [channelId,pool] of websitePools){
  assert.deepEqual(pool.map(video=>video.id),youtube.filterYouTubeVideos(videos,'','All',channelId).map(video=>video.id));
  assert.ok(pool.every(video=>youtube.isApprovedYouTubeVideo(video)));
 }
 const legacy={savedIds:['legacy','shared'],history:[{videoId:'old'},{videoId:'same',watchedAt:'old'}],playbackPositions:{older:3,shared:4},prioritizeRecentByChannel:{'Crash Course':true,'History Matters':true}};
 const canonical={savedIds:['new','shared'],history:[{videoId:'newer'},{videoId:'same',watchedAt:'new'}],playbackPositions:{older:8,current:9},prioritizeRecentByChannel:{'Crash Course':false,'Mental Floss':false}};
 assert.deepEqual(clean(mac.youtube.mergeYouTubeActivity(legacy,canonical)),clean(youtube.mergeYouTubeActivity(legacy,canonical)));
});
test('large video grouping and progress batching match on website and Mac',()=>{
 const videos=Array.from({length:30000},(_,id)=>({id:String(id)}));
 const reasons={"7":{relevance:'broader'},"20000":{relevance:'broader'}};
 const websiteGroups=youtube.partitionYouTubeVideoResults(videos,reasons),nativeGroups=mac.youtube.partitionYouTubeVideoResults(videos,reasons);
 assert.deepEqual(clean(nativeGroups),clean(websiteGroups));
 const websiteUnsplit=youtube.partitionYouTubeVideoResults(videos,{}),nativeUnsplit=mac.youtube.partitionYouTubeVideoResults(videos,{});
 assert.equal(websiteUnsplit.strong,videos);assert.equal(nativeUnsplit.strong,videos);
 for(const createStore of [youtube.createYouTubeProgressStore,mac.youtube.createYouTubeProgressStore]){
  const frames=new Map();let nextFrame=0,notifications=0;
  const store=createStore({phase:'importing',completedChannels:0,totalChannels:4,importedVideos:0},callback=>{const id=++nextFrame;frames.set(id,callback);return {kind:'timeout',id};},frame=>frames.delete(frame.id));
  store.subscribe(()=>notifications++);
  store.publish({phase:'importing',completedChannels:0,totalChannels:4,importedVideos:0});
  store.publish({phase:'importing',completedChannels:1,totalChannels:4,importedVideos:10});
  store.publish({phase:'importing',completedChannels:2,totalChannels:4,importedVideos:20});
  assert.equal(notifications,0);
  [...frames.values()][0]();frames.clear();
  assert.equal(notifications,1);assert.equal(store.getSnapshot().importedVideos,20);
  store.publish({phase:'complete',completedChannels:4,totalChannels:4,importedVideos:30});
  assert.equal(notifications,2);assert.equal(store.getSnapshot().phase,'complete');
 }
});
test('a canceled native YouTube import cannot clear a newer attempt',async()=>{
 const pending=[];
 const state={youtubeKey:'fixture',youtube:{channels:[],videos:[],sourceStates:{},discoverIds:[],prioritizeRecentByChannel:{},incomplete:false},youtubeProgress:{phase:'idle'},connectionToken:0,youtubeStatus:'not-configured',youtubeError:''};
 const context={state,youtubeSyncActive:false,youtubeSyncToken:0,window:{LEARNED_MEDIA_YOUTUBE:{CHANNELS:[],YOUTUBE_CATALOG_VERSION:1,sync:()=>new Promise(resolve=>pending.push(resolve)),shuffle:()=>[]}},shared:{youtube:{YOUTUBE_CATALOG_VERSION:1}},publishNativeYouTubeProgress(progress){state.youtubeProgress=progress;},render(){},bridge:()=>Promise.resolve(),discoveryVideos:()=>[],videoSearchIndex(){},saveState(){},showToast(){},Date,Promise,Object,Boolean};
 context.state.youtube.discoverIds=[];
 runInNewContext(native.slice(native.indexOf('  function invalidateNativeYouTubeSync('),native.indexOf('  const videoSearch ='))+';api={youtubeConnect,invalidateNativeYouTubeSync};',context);
 const result={channels:[],videos:[],sourceStates:{},incomplete:false,lastSyncAt:'2026-10-25T00:00:00.000Z',progress:{},completedCheckpointSources:[]};
 context.api.youtubeConnect(false);
 assert.equal(pending.length,1);
 context.api.invalidateNativeYouTubeSync();
 state.connectionToken+=1;
 context.api.youtubeConnect(false);
 assert.equal(pending.length,2,'the next import should start immediately after cancellation');
 pending[0](result);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(context.youtubeSyncActive,true,'the stale attempt must not clear the replacement attempt’s active state');
 pending[1](result);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(context.youtubeSyncActive,false,'the current attempt clears its own active state on completion');
});
test('website YouTube progress ignores aborted imports and imports from another workspace',()=>{
 const page=readFileSync(new URL('../../Website/app/page.tsx',import.meta.url),'utf8');
 assert.match(page,/!controller\.signal\.aborted && youtubeKeyRef\.current\.trim\(\) === keyAtStart && workspaceIdRef\.current === workspaceAtStart/);
 assert.match(page,/publishYouTubeImportProgress\(\{ phase: "idle", completedChannels: 0, totalChannels: APPROVED_YOUTUBE_CHANNELS\.length, importedVideos: 0, completedSources: 0 \}, true\)/);
 assert.match(page,/if \(credentialOwner\.current !== owner\) \{\s*cancelWorkspaceRequests\(\);/);
 assert.match(native,/state\.account\?\.id !== result\.account\?\.id\) \{ cancelWorkspaceOperations\(\);/);
});
test('native Discover reuses strict topic pools instead of rescanning the catalog',()=>{
 const videos=[{id:'a',approved:true,title:'A',description:'',tags:[],channelName:'Channel',channelId:'c',publishedAt:'2025-01-01',topics:['Science']},{id:'b',approved:true,title:'B',description:'',tags:[],channelName:'Channel',channelId:'c',publishedAt:'2025-01-01',topics:['History']},{id:'short',approved:true,title:'A #Shorts clip',description:'',tags:[],channelName:'Channel',channelId:'c',publishedAt:'2025-01-01',topics:['Science']}];
 let scans=0,indexes=0;
 const context={state:{youtube:{topic:'Science',videos}},youtubeIndexedVideos:null,youtubeVideosByTopic:new Map(),window:{LEARNED_MEDIA_YOUTUBE:{filter(){scans++;return [];}}}};
 context.videoSearchIndex=()=>{indexes++;context.youtubeIndexedVideos=context.state.youtube.videos;context.youtubeVideosByTopic=mac.youtube.createYouTubeTopicPools(context.state.youtube.videos);};
 runInNewContext(extract('discoveryVideos','relatedVideosFor')+';result=discoveryVideos();',context);
 assert.deepEqual(clean(context.result).map(v=>v.id),['a']);
 assert.equal(indexes,1);assert.equal(scans,0,'the cached pool should serve Discover directly');
});
test('native channel and Discover lists stay stable across unrelated activity changes',()=>{
 const videos=Array.from({length:30000},(_,index)=>({id:String(index),approved:index%17!==0,title:index===5?'A #Shorts clip':'Video '+index,description:'',tags:[],channelName:'Channel',channelId:'c'+index%10,topics:['Science'],publishedAt:new Date(Date.UTC(2025,0,index%28+1)).toISOString()}));
 const state={workspaceId:'workspace',youtube:{videos,savedIds:[],history:[],tab:'channels',searchText:'',smartRan:false,selectedChannelId:'c5',topic:'Science',order:'random',discoverIds:['5','15','25'],prioritizeRecentByChannel:{}}};
 let shuffles=0,filters=0;
 const context={state,youtubeIndexRevision:1,youtubeFilteredListMemo:mac.youtube.createYouTubeListMemo(),youtubeById:new Map(videos.map(video=>[video.id,video])),youtubeVideosByChannel:mac.youtube.createYouTubeChannelPools(videos),videoSearchIndex(){},window:{LEARNED_MEDIA_YOUTUBE:{filter(list,query,topic,channel){filters++;return youtube.filterYouTubeVideos(list,query,topic,channel);},shuffle(list){shuffles++;return [...list].reverse();}}}};
 runInNewContext(extract('youtubeFilteredVideos','discoveryVideos')+';api={youtubeFilteredVideos};',context);
 const first=context.api.youtubeFilteredVideos();
 assert.equal(first.length,youtube.filterYouTubeVideos(videos,'','Science','c5').length);
 state.youtube.savedIds=['5'];state.youtube.history=[{videoId:'15'}];
 assert.equal(context.api.youtubeFilteredVideos(),first,'saving and viewing history must not invalidate a channel list');
 assert.equal(shuffles,1,'a random channel must not reshuffle after saving a video');
 assert.equal(filters,1,'an indexed channel list must not rescan its 30,000-video catalog');
 state.youtube.tab='discover';state.youtube.selectedChannelId=undefined;
 const discover=context.api.youtubeFilteredVideos();
 state.youtube.savedIds=['25'];state.youtube.history=[{videoId:'5'}];
 assert.equal(context.api.youtubeFilteredVideos(),discover,'Saved and History changes must not invalidate Discover');
 assert.equal(filters,2,'Discover must filter only its loaded IDs after building indexed pools');
});
test('native playback preserves the channel/search origin and completed search identity',()=>{
 const anchor={dataset:{videoId:'anchor'},getBoundingClientRect:()=>({top:125,bottom:225})};
 const root={scrollTop:700,getBoundingClientRect:()=>({top:0,bottom:800})};
 const state={account:{id:'account'},workspaceId:'workspace',cloudOwnerId:'account',view:'videos',key:'fixture',youtube:{selectedVideoId:null,selectedChannelId:'channel',activeTab:'channels',searchText:'black holes',topic:'Science',order:'random',history:[]}};
 const context={state,document:{querySelector:()=>root,querySelectorAll:()=>[anchor]},getComputedStyle:()=>({overflowY:'auto'}),window:{scrollY:0,innerHeight:800},saveState(){},render(){},youtubeOwnerID:()=>state.account.id,scopedCacheKey:()=>"completed-search",videoSearch:{normalizeVideoQuery:value=>value.trim().toLowerCase()},videoSearchIndex(){},youtubeIndexRevision:1,youtubeSearchController:null,youtubeSmartSearchCalls:0,youtubeSmartSearch(){context.youtubeSmartSearchCalls++;},cancelYoutubeSearch(){context.youtubeSearchController=null;},youtubeSearchAutoKey:'completed-search'};
 const autoStart=native.indexOf('  function automaticYoutubeSearch('),autoEnd=native.indexOf('\n  async function showMoreYoutube',autoStart);
 const code='let playerEndedIdentity="",youtubeBrowseReturn=null;'+extract('youtubeOpenVideo','youtubeOpenChannel')+extract('youtubeBackToVideos','videoTabs')+native.slice(autoStart,autoEnd)+';api={youtubeOpenVideo,youtubeBackToVideos,automaticYoutubeSearch,get browseReturn(){return youtubeBrowseReturn;}};';
 runInNewContext(code,context);
 context.api.youtubeOpenVideo('first');
 assert.equal(state.youtube.selectedChannelId,'channel');
 assert.equal(state.youtube.searchText,'black holes');
 const originalReturn=context.api.browseReturn;
 assert.equal(originalReturn.anchorVideoID,'anchor');assert.equal(originalReturn.anchorOffset,125);
 context.api.youtubeOpenVideo('related');
 assert.equal(context.api.browseReturn,originalReturn,'related navigation should keep the original browse anchor');
 context.api.youtubeBackToVideos();
 assert.equal(state.youtube.selectedVideoId,null);
 assert.equal(state.youtube.selectedChannelId,'channel');
 assert.equal(state.youtube.searchText,'black holes');
 state.youtube.selectedVideoId='first';
 context.api.automaticYoutubeSearch();
 assert.equal(context.youtubeSearchAutoKey,'completed-search','opening the player keeps a completed search identity');
 state.youtube.selectedVideoId=null;
 context.api.automaticYoutubeSearch();
 assert.equal(context.youtubeSmartSearchCalls,0,'returning to completed results must not restart search');
 context.youtubeSearchAutoKey='completed-search';context.youtubeSearchController={};
 state.youtube.selectedVideoId='first';context.api.automaticYoutubeSearch();
 assert.equal(context.youtubeSearchAutoKey,'','only canceled unfinished work should be eligible to resume');
 state.youtube.selectedVideoId=null;context.api.automaticYoutubeSearch();
 assert.equal(context.youtubeSmartSearchCalls,1,'canceled unfinished search can resume when returning');
});
test('native checkpoint restoration prefers newer local playback and retains legacy activity',()=>{
 const record={id:'workspace',state:{youtube:{savedIds:['legacy'],history:[{videoId:'legacy-history'}],playbackPositions:{'old-video':4}},youtubeActivity:{savedIds:['canonical'],history:[{videoId:'canonical-history'}],playbackPositions:{'old-video':8}}}};
 const context={shared:mac,record,youtubeLivePlaybackCheckpoints:new Map([['account\0workspace',{videoID:'live-video',seconds:90,updatedAt:300}]]),Object,Number,String};
 const code=extract('mergeNativePlaybackCheckpoints','currentWorkspaceSnapshot')+';result=mergeNativePlaybackCheckpoints([record],"account",{workspace:{videoID:"saved-video",seconds:12,updatedAt:200}});';
 runInNewContext(code,context);
 const activity=context.result[0].state.youtubeActivity;
 assert.deepEqual(clean(activity.savedIds),['canonical','legacy']);
 assert.deepEqual(clean(activity.history.map(item=>item.videoId)),['canonical-history','legacy-history']);
 assert.deepEqual(clean(activity.playbackPositions),{'old-video':8,'live-video':90});
});
test('website player navigation preserves channel origin and separates All channels from Back to videos',()=>{
 const page=readFileSync(new URL('../../Website/app/page.tsx',import.meta.url),'utf8'),component=readFileSync(new URL('../../Website/components/learned-media/VideoWorkspace.tsx',import.meta.url),'utf8');
 assert.match(page,/return \{ \.\.\.current, selectedVideoId: id, history \}/,'opening a video should not discard the originating channel and query');
 assert.match(page,/onBack=\{backFromVideo\}/);assert.match(page,/onBackFromChannel=\{backFromChannel\}/);
 assert.match(page,/anchorVideoId: anchor\?\.dataset\.videoId/);assert.match(page,/origin\.anchorVideoId/);
 assert.match(component,/data-video-id=\{video\.id\}/);
 assert.match(component,/onClick=\{onBackFromChannel\}>[\s\S]*?All channels/);
 assert.match(component,/onClick=\{\(\) => \{ setEndedIdentity\(null\); onBack\(\); \}\}>[\s\S]*?Back to videos/);
});
test('related videos are computed only for the ended workspace-video identity and use topic pools',()=>{
 const videos=[{id:'current',approved:true,title:'Current',description:'',tags:[],channelName:'Channel',channelId:'c',publishedAt:'2025-01-01',topics:['Science']},{id:'near',approved:true,title:'Nearby',description:'',tags:[],channelName:'Channel',channelId:'c',publishedAt:'2025-01-01',topics:['Science']},{id:'other',approved:true,title:'Other',description:'',tags:[],channelName:'Channel',channelId:'c',publishedAt:'2025-01-01',topics:['History']}];
 let indexes=0;const context={playerEndedIdentity:'',state:{youtube:{videos,prioritizeRecentByChannel:{}}},youtubeVideosByTopic:mac.youtube.createYouTubeTopicPools(videos),videoSearchIndex(){indexes++;},shared:mac};
 runInNewContext(extract('relatedVideosFor','videoTabs')+';before=relatedVideosFor(state.youtube.videos[0],"workspace:current");playerEndedIdentity="workspace:current";after=relatedVideosFor(state.youtube.videos[0],"workspace:current");playerEndedIdentity="other:current";stale=relatedVideosFor(state.youtube.videos[0],"workspace:current");',context);
 assert.deepEqual(clean(context.before),[]);assert.equal(indexes,1);
 assert.ok(context.after.some(video=>video.id==='near'));assert.ok(context.after.every(video=>video.id!=='other'));
 assert.deepEqual(clean(context.stale),[]);assert.equal(indexes,1,'switching identities clears recs without recalculating them');
});
test('website defers related-video work until the active player ends',()=>{
 const component=readFileSync(new URL('../../Website/components/learned-media/VideoWorkspace.tsx',import.meta.url),'utf8');
 assert.match(component,/const relatedPool = useMemo\(\(\) => \{\s*if \(!ended \|\| !activeVideo\) return \[\];/);
 assert.match(component,/const related = useMemo\(\(\) => ended && activeVideo \? relatedYouTubeVideos\(relatedPool/);
 assert.match(component,/const activeIdentity = activeVideo \? `\$\{workspaceId\}:\$\{activeVideo\.id\}` : null;/);
 assert.match(component,/setEndedIdentity\(`\$\{workspaceId\}:\$\{activeVideo\.id\}`\)/);
 assert.match(component,/useEffect\(\(\) => \{ setEndedIdentity\(null\); \}, \[workspaceId\]\)/);
});
test('native selected-video lookup and playback checkpoints avoid full workspace saves',()=>{
 assert.doesNotMatch(native,/state\.youtube\.videos\.find\(function \(video\) \{ return video\.id === state\.youtube\.selectedVideoId/);
 const saveStart=native.indexOf('saveIntervalMs: 15000');const saveEnd=native.indexOf('\n        }',saveStart);const callback=native.slice(saveStart,saveEnd);
 assert.match(callback,/saveYouTubePlaybackCheckpoint/);assert.doesNotMatch(callback,/saveState\(/);
 const renderStart = native.indexOf('  function render() {');
 const renderGuards = native.slice(renderStart, native.indexOf('    const keepPlayer', renderStart));
 assert.match(renderGuards, /if\s*\(state\.view !== "videos" && youtubeSearchController\) cancelYoutubeSearch\(\);/);
 assert.match(renderGuards, /if\s*\(state\.view === "videos"\) videoSearchIndex\(\);/);
 const swift=readFileSync(new URL('../../App/Sources/LearnedMediaApp/main.swift',import.meta.url),'utf8');
 assert.match(swift,/case "saveYouTubePlaybackCheckpoint"/);
 assert.match(swift,/youtubePlaybackCheckpoints\.mergingIntoSnapshot\(workspace\.load\(\)\)/);
 assert.match(swift,/workspace\.save\(youtubePlaybackCheckpoints\.mergingIntoSnapshot\(value\)\)/);
});
test('native fact memory retains string quotations and comparison signatures',()=>{
 const context={factFingerprint:()=> 'fingerprint',claimMemoryFingerprint:()=> 'claim'};
 runInNewContext(native.slice(native.indexOf('  function memoryEvidence('),native.indexOf('  const app ='))+';result=normalizeMemory({id:"card",title:"Title",body:"Body",sources:[{url:"https://en.wikipedia.org/wiki/Test"}],evidence:[{sourceIndex:0,quote:"Exact quote",section:"History"}]});',context);
 assert.deepEqual(clean(context.result.evidence),['Exact quote']);assert.equal(context.result.evidenceSections[0],'History');
 assert.equal(storage.validateSnapshot([clean(context.result)],'memory','save'),true);
});
test('card search includes the same original text on both platforms',()=>{
 const card={title:'Tōhoku',hook:'An observation',body:'Complete original body.',topicPath:['Science'],sources:[{title:'Earthquake'}]};
 assert.equal(mac.cards.cardSearchText(card),require('../lib/card-search-text.ts').cardSearchText(card));
});
test('card-search callers register scoped ordered eligibility and reuse its revision while typing',()=>{
 const page=readFileSync(new URL('../../Website/app/page.tsx',import.meta.url),'utf8');
 assert.match(page,/cardSearchEligibilityScope = JSON\.stringify\(\[account\?\.id \?\? "local", workspaceId, view\]\)/);
 assert.match(page,/type: "register-eligibility"[^\n]*eligibilityRevision: eligibility\.revision, ids: eligibility\.ids/);
 assert.match(page,/type: "search"[^\n]*eligibilityRevision: eligibility\.revision, viewKey: view/);
 assert.doesNotMatch(page.slice(page.indexOf('const cardSearchEligibilityScope'),page.indexOf('const cardById')),/eligibleIds/,'website queries carry the list revision rather than eligible IDs');

 const start=native.indexOf('  let nativeCardWorker='),end=native.indexOf('  function collectionView(',start);
 assert.ok(start>=0&&end>start,'locate the native card-search caller');
 const messages=[];
 class FakeWorker{postMessage(message){messages.push(message);}terminate(){}}
 const state={account:{id:'account-a'},workspaceId:'workspace-a',view:'feed',query:'first query',cards:[{id:'one',title:'First fact',saved:true},{id:'two',title:'Second fact',saved:false}]};
 const context={state,window:{LEARNED_MEDIA_WORKER_RECOVERY:testRecovery},shared:{search:{normalizeSearchText:value=>String(value).toLowerCase().trim(),searchScoreNormalized:()=>0},cards:{cardSearchText:card=>card.title}},Worker:FakeWorker,render(){}};
 runInNewContext(native.slice(start,end)+';api={searchedCards};',context);
 context.api.searchedCards('feed');
 const firstRegistration=messages.find(message=>message.type==='register-eligibility');
 const firstSearch=messages.find(message=>message.type==='search');
 assert.deepEqual(clean(firstRegistration.ids),['one','two']);
 assert.equal(firstSearch.eligibilityRevision,firstRegistration.eligibilityRevision);
 state.query='second query';context.api.searchedCards('feed');
 assert.equal(messages.filter(message=>message.type==='register-eligibility').length,1,'typing another query does not resend the list');
 assert.equal(messages.filter(message=>message.type==='search').length,2);
 assert.equal(messages.at(-1).eligibilityRevision,firstRegistration.eligibilityRevision);
 assert.equal(messages.at(-1).eligibleIds,undefined);
 context.api.searchedCards('saved');
 const registrations=messages.filter(message=>message.type==='register-eligibility');
 assert.equal(registrations.length,2,'switching collection registers a separate list');
 assert.deepEqual(clean(registrations.at(-1).ids),['one']);
 assert.notEqual(registrations.at(-1).eligibilityScope,firstRegistration.eligibilityScope);
 assert.match(registrations.at(-1).eligibilityScope,/account-a.*workspace-a.*saved/);
});
test('bridge status and detail preferences are independent and scoped',()=>{
 assert.match(native,/card\.questionDetailed=!card\.questionDetailed/);
 assert.match(native,/Answer options/);
 for(const structure of ['automatic','short-explanation','ordered-steps','side-by-side-comparison'])assert.ok(native.includes(structure),`native menu includes ${structure}`);
 assert.match(native,/answerDetailed=questionResolution\?questionResolution\.effectiveDetailed/);
 assert.match(native,/card\.learnMoreSources=result\.citations/);
 const swift=readFileSync(new URL('../../App/Sources/LearnedMediaApp/main.swift',import.meta.url),'utf8');
 assert.match(swift,/activityKeys = \["prioritizeRecentByChannel"/);
 assert.match(swift,/scopedPayload\["requestId"\] = id/);
});
test('generated-file checks reject stale outputs without writing them',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'learned-readonly-'));try{
 const file=path.join(dir,'output');writeFileSync(file,'old');
 const helper=new URL('./generated-output.mjs',import.meta.url).href;
 const result=spawnSync(process.execPath,['--input-type=module','-e',`import {writeFileSync} from ${JSON.stringify(helper)};writeFileSync(${JSON.stringify(file)},'new');`,'--','--check'],{encoding:'utf8'});
 assert.notEqual(result.status,0);assert.equal(readFileSync(file,'utf8'),'old');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('website and native content manifests match',()=>assert.deepEqual(JSON.parse(readFileSync(new URL('../public/release.json',import.meta.url))),JSON.parse(readFileSync(new URL('../../App/Resources/frontend/release.json',import.meta.url)))));
test('native measured rows use the viewport and shrink after closing panels',()=>{
 const frames=[];let resized;
 const main={clientHeight:100000,parentElement:null,getBoundingClientRect:()=>({top:0,bottom:100000}),overflowY:'visible'};
 function element(){return {style:{},dataset:{},children:[],isConnected:true,parentElement:main,appendChild(child){child.parentElement=this;this.children.push(child);},remove(){this.parentElement.children=this.parentElement.children.filter(x=>x!==this);},contains:()=>false,getBoundingClientRect:()=>({top:0,bottom:100000})};}
 const context={Map,Set,Math,globalThis:null,document:{createElement:element,addEventListener(){},activeElement:null},window:{innerHeight:800,addEventListener(){},scrollBy(){}},getComputedStyle:el=>({overflowY:el.overflowY||'visible'}),requestAnimationFrame:fn=>(frames.push(fn),frames.length),cancelAnimationFrame(){},ResizeObserver:class{constructor(fn){resized=fn;}observe(){}unobserve(){}disconnect(){}}};context.globalThis=context;
 runInNewContext(readFileSync(new URL('../../App/Resources/frontend/windowed-list.js',import.meta.url),'utf8'),context);
 const host=context.LEARNED_MEDIA_WINDOWED.create(Array.from({length:1000},(_,id)=>({id})),{key:x=>x.id,render:element,estimatedHeight:400});
 for(let i=0;i<3&&frames.length;i++)frames.shift()();
 assert.ok(host.children.length<10,'must not render the complete document-sized main');
 const before=parseFloat(host.style.height);resized([{target:host.children[0],borderBoxSize:[{blockSize:200}]}]);
 assert.ok(parseFloat(host.style.height)<before,'closed panels must reduce the measured row height');
});

test('native compact navigation retains icon wrappers and the Explore icon',()=>{
 const css=readFileSync(new URL('../../App/Resources/frontend/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.top-nav-link > \.icon\s*\{ display: inline-flex/);
 assert.match(native,/compass: '<circle/);
});
for(const order of [['learn','question'],['question','learn']])test('native learning keeps drafts, detail labels and citations independent: '+order.join(' then '),async()=>{
 const card={id:'card',body:'Original fact',questionDetailed:true,questionHistory:[]},requests=new Map(),cache=new Map();
 const state={workspaceId:'workspace',keyEditEpoch:0,key:'fixture',cards:[card],errorByCard:{}};
 const runtime={};runInNewContext(readFileSync(new URL('../../App/Resources/frontend/answer-structure.js',import.meta.url),'utf8'),runtime);
 const context={state,generationToken:0,geminiReady:()=>true,geminiWritesCards:()=>true,Map,Boolean,window:{LEARNED_MEDIA_ANSWER_STRUCTURE:runtime.LEARNED_MEDIA_ANSWER_STRUCTURE},questionStructures:new Map(),questionStructureRevisions:new Map(),questionInstructionPreferences:new Map(),questionInstructionRevisions:new Map(),questionDrafts:new Map(),questionDraftKey:c=>state.workspaceId+'\0'+c.id,answerOptionsOpenKey:'',cardExplanations:{cardExplanationFingerprint:c=>c.body},scopedCacheKey:(_key,x)=>JSON.stringify(x),learningResponseCache:cache,render(){},mergeGeminiModelOutcomes(){},saveState(){},bridge(action,payload){assert.equal(action,'learn');return new Promise(resolve=>requests.set(payload.action,resolve));}};
 runInNewContext(native.slice(native.indexOf('  const learningTasks=new Map();'),native.indexOf('  function toggleCard('))+';api={runCardLearning};',context);
 const jobs={learn:context.api.runCardLearning(card,'learn'),question:context.api.runCardLearning(card,'question','Why?')};
 card.questionDetailed=false;
 for(const action of order){requests.get(action)({answer:action+' response',citations:[{title:action,url:'https://en.wikipedia.org/wiki/'+action}]});await jobs[action];}
 assert.equal(card.learnMoreSources[0].title,'learn');assert.equal(card.answerSources[0].title,'question');
 assert.equal(card.answerDetailed,true);assert.equal(card.questionDetailed,false);assert.equal(card.question,'Why?');
});
test('native stale learning completion cannot clear a newer operation',async()=>{
 const card={id:'card',body:'Original',questionDetailed:false},state={workspaceId:'old',keyEditEpoch:0,key:'fixture',cards:[card],errorByCard:{}};let resolve;
 const runtime={};runInNewContext(readFileSync(new URL('../../App/Resources/frontend/answer-structure.js',import.meta.url),'utf8'),runtime);
 const context={state,generationToken:0,Map,Boolean,window:{LEARNED_MEDIA_ANSWER_STRUCTURE:runtime.LEARNED_MEDIA_ANSWER_STRUCTURE},questionStructures:new Map(),questionStructureRevisions:new Map(),questionInstructionPreferences:new Map(),questionInstructionRevisions:new Map(),questionDrafts:new Map(),questionDraftKey:c=>state.workspaceId+'\0'+c.id,cardExplanations:{cardExplanationFingerprint:c=>c.body},scopedCacheKey:()=> 'cache',learningResponseCache:new Map(),render(){},mergeGeminiModelOutcomes(){throw Error('stale outcome');},saveState(){throw Error('stale save');},bridge:()=>new Promise(done=>resolve=done)};
 runInNewContext(native.slice(native.indexOf('  const learningTasks=new Map();'),native.indexOf('  function toggleCard('))+';api={runCardLearning};',context);
 const task=context.api.runCardLearning(card,'question','Why?');state.workspaceId='new';state.questionLoading='new-card';
 resolve({answer:'Obsolete',citations:[]});await task;
 assert.equal(card.answer,undefined);assert.equal(state.questionLoading,'new-card');
});
test('native question captures its structure and preserves a newer draft choice',async()=>{
 const card={id:'structured-card',body:'Original',questionDetailed:true,questionHistory:[]};
 const state={workspaceId:'workspace',keyEditEpoch:0,key:'fixture',cards:[card],errorByCard:{}};
 const runtime={};runInNewContext(readFileSync(new URL('../../App/Resources/frontend/answer-structure.js',import.meta.url),'utf8'),runtime);
 const key=state.workspaceId+'\0'+card.id,questionStructures=new Map([[key,'ordered-steps']]),questionStructureRevisions=new Map([[key,2]]),questionInstructionPreferences=new Map([[key,'settings']]),questionInstructionRevisions=new Map([[key,4]]),questionDrafts=new Map([[key,'Why did it fail? Answer in one sentence.']]);
 let request;
 const context={state,generationToken:0,Map,Boolean,window:{LEARNED_MEDIA_ANSWER_STRUCTURE:runtime.LEARNED_MEDIA_ANSWER_STRUCTURE},questionStructures,questionStructureRevisions,questionInstructionPreferences,questionInstructionRevisions,questionDrafts,questionDraftKey:c=>state.workspaceId+'\0'+c.id,cardExplanations:{cardExplanationFingerprint:c=>c.body},scopedCacheKey:(_key,x)=>JSON.stringify(x),learningResponseCache:new Map(),render(){},mergeGeminiModelOutcomes(){},saveState(){},bridge(action,payload){assert.equal(action,'learn');request=payload;return new Promise(resolve=>{context.resolve=resolve;});}};
 runInNewContext(native.slice(native.indexOf('  const learningTasks=new Map();'),native.indexOf('  function toggleCard('))+';api={runCardLearning};',context);
 const task=context.api.runCardLearning(card,'question','Why did it fail? Answer in one sentence.','ordered-steps',2,'settings',4);
 assert.equal(request.structure,'ordered-steps');assert.equal(request.detailed,true);
 assert.equal(request.instructionPreference,'settings');
 questionInstructionPreferences.set(key,'written');questionInstructionRevisions.set(key,5);questionDrafts.set(key,'A newer question');
 questionStructures.set(key,'side-by-side-comparison');questionStructureRevisions.set(key,3);
 context.resolve({directAnswer:'Pressure moves the diaphragm.',resolvedStructure:'ordered-steps',steps:['Pressure rises.','The diaphragm moves.'],citationIndexes:[0],citations:[{title:'Mechanism',url:'https://en.wikipedia.org/wiki/Mechanism'}],modelOutcomes:[]});
 await task;
 assert.equal(card.answerStructure,'ordered-steps');assert.match(card.answer,/1\. Pressure rises\./);assert.equal(card.answerDetailed,true);
 assert.equal(questionStructures.get(key),'side-by-side-comparison');assert.equal(questionStructureRevisions.get(key),3);
 assert.equal(questionInstructionPreferences.get(key),'written');assert.equal(questionInstructionRevisions.get(key),5);
});

test('native video recovery reinitializes current data, replays only relevant requests and settles fallback',()=>{
 const workers=[],messages=[],settled=[];
 class FakeWorker{constructor(){workers.push(this);}postMessage(message){messages.push(message);}terminate(){this.terminated=true;}}
 const video={id:'video',channelId:'c',channelName:'Science',title:'Biology',description:'Complete description',tags:[],topics:['Science'],approved:true,publishedAt:'2024-01-01',durationSeconds:600};
 const state={workspaceId:'workspace',account:{id:'account'},youtube:{catalogVersion:3,videos:[video]}};
 const context={state,videoSearch:{VIDEO_SEMANTIC_VERSION:9},window:{LEARNED_MEDIA_VIDEO_METADATA:videoMetadata,LEARNED_MEDIA_WORKER_RECOVERY:testRecovery},shared:mac,youtubeIndexPolicy:'',youtubeIndexedVideos:null,youtubeIndexRevision:0,youtubeById:new Map(),youtubeVideosByTopic:new Map(),youtubeVideosByChannel:new Map(),youtubeSemanticWorker:null,youtubeWorkerPatchQueue:null,youtubeSemanticWorkerFailed:false,youtubeWorkerPending:new Map(),youtubeSmartSearchCache:{clear(){}},preparedVideoSearchCache:{clear(){}},Worker:FakeWorker};
 const start=native.indexOf('  function videoSearchIndex('),end=native.indexOf('\n  async function localVideoCandidates(',start);
 runInNewContext(native.slice(start,end)+';api={videoSearchIndex};',context);context.api.videoSearchIndex();
 const revision=context.youtubeIndexRevision;
 for(const [id,viewKey] of [[1,'workspace:account'],[2,'old:account']])context.youtubeWorkerPending.set(id,{message:{type:'search',requestId:id,revision,viewKey},reject:()=>settled.push(id),resolve(){}});
 workers[0].onmessageerror();assert.equal(workers.length,2);assert.equal(workers[0].terminated,true);
 assert.equal(messages.at(-1).type,'initialize');assert.equal(messages.at(-1).videos[0].description,video.description);
 workers[1].onmessage({data:{type:'ready',revision}});
 assert.deepEqual(settled,[2]);assert.deepEqual(messages.filter(m=>m.type==='search').map(m=>m.requestId),[1]);
 workers[0].onmessage({data:{requestId:1,revision,candidates:[]}});assert.equal(context.youtubeWorkerPending.size,1,'retired worker cannot settle the replay');
 workers[1].onerror();assert.equal(context.youtubeSemanticWorkerFailed,true);assert.equal(context.youtubeSemanticWorker,null);assert.deepEqual(settled,[2,1]);assert.equal(context.youtubeWorkerPending.size,0);
});

test('website video recovery rebuilds latest snapshot and settles pagination plus ready waiters on final failure',()=>{
 const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
 const start=page.indexOf('  useEffect(() => {\n    if (!hydrated || view !== "videos"'),end=page.indexOf('\n  }, [hydrated, view, youtubeSearchWorkerFailed',start);
 assert.ok(start>0&&end>start);
 const callback=page.slice(start+'  useEffect('.length,end)+'\n  }';
 const compiled=ts.transpileModule('globalThis.start='+callback.replace('new URL("../workers/youtube-search.worker.ts", import.meta.url)','"youtube-search.worker.js"'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const transports=[],messages=[],settled=[];let waiters=0;
 class FakeWorker{constructor(){transports.push(this);}postMessage(message){messages.push(message);}terminate(){this.terminated=true;}}
 const ref=value=>({current:value}), initial={id:'video',title:'Original'},latest={id:'video',title:'Latest'};
 const context={hydrated:true,view:'videos',Worker:FakeWorker,createRecoveringSearchWorker:testRecovery.createRecoveringSearchWorker,youtubeSearchWorkerFailed:false,youtubeSearchWorker:ref(null),youtubeSearchWorkerPatches:ref(null),youtubeSearchWorkerReady:ref(false),youtubeSearchWorkerNeedsRebuild:ref(false),youtubeSearchWorkerPolicy:ref(''),youtubeSearchWorkerIndexedVideos:ref(null),youtubeSearchWorkerRevision:ref(3),youtubeWorkspace:{videos:[initial]},youtubeWorkspaceRef:ref({videos:[latest]}),youtubeSearchWorkerPendingVideos:ref(null),youtubeSearchPending:ref(new Map()),youtubeSearchWorkerReadyWaiters:ref([()=>waiters++]),YOUTUBE_CATALOG_VERSION:3,VIDEO_SEMANTIC_VERSION:9,toVideoSearchDocument:video=>({...video}),syncYouTubeSearchIndex(){},setYoutubeSearchWorkerReadyState(){},setYoutubeSearchWorkerFailed(value){context.failed=value;}};
 runInNewContext(compiled,context);context.start();
 const signal=new AbortController().signal;
 context.youtubeSearchPending.current.set(7,{message:{type:'search',requestId:7,revision:3},signal,onAbort(){},reject:()=>settled.push(7),resolve(){}});
 context.youtubeSearchPending.current.set(8,{message:{type:'search',requestId:8,revision:2},signal,onAbort(){},reject:()=>settled.push(8),resolve(){}});
 transports[0].onerror();assert.equal(transports.length,2);assert.equal(messages.at(-1).videos[0].title,'Latest');
 transports[1].onmessage({data:{type:'ready',revision:3}});assert.equal(waiters,1);assert.deepEqual(settled,[8]);assert.deepEqual(messages.filter(m=>m.type==='search').map(m=>m.requestId),[7]);
 context.youtubeSearchWorkerReadyWaiters.current.push(()=>waiters++);transports[1].onmessageerror();assert.equal(context.failed,true);assert.equal(waiters,2);assert.deepEqual(settled,[8,7]);assert.equal(context.youtubeSearchPending.current.size,0);assert.equal(context.youtubeSearchWorker.current,null);
});

test('website pagination completes through local fallback after exhausted worker recovery',async()=>{
 const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8'),start=page.indexOf('const showMoreYouTube = useCallback('),end=page.indexOf('\n  }, [account?.id',start);
 assert.ok(start>0&&end>start);
 const callback=page.slice(start+'const showMoreYouTube = useCallback('.length,end)+'\n  }';
 const ref=current=>({current}),first={id:'first'},second={id:'second'};let localCalls=0;
 const context={AbortController,DOMException,account:{id:'a'},workspaceId:'w',youtubeWorkspaceRef:ref({searchText:'biology',videos:[first,second],selectedTopic:'All'}),youtubeSearchMoreAbort:ref(null),youtubeSearchPlan:ref({terms:['biology']}),youtubeSearchWorkerRevision:ref(2),youtubeSearchResultsRef:ref([first]),youtubeSearchWorker:ref({}),youtubeFallbackIndex:ref(null),youtubePreparedSearchCache:ref({get:()=>({})}),youtubeIndexes:{videoById:new Map([[first.id,first],[second.id,second]])},createVideoSearchIndexLoader:()=>({load:async videos=>videos}),requestYouTubeWorkerSearch:async()=>{throw Error('worker failed');},searchPreparedSemanticVideosYielding:async(videos,plan,limit,excluded)=>{localCalls++;assert.equal(excluded.has('first'),true);return [{video:second,score:1}];},setYoutubeSearchResults(cards){context.result=cards;},setYoutubeSearchHasMore(value){context.more=value;},setYoutubeSearchReasons(){},videoSearchReason:()=>({})};
 runInNewContext(ts.transpileModule('globalThis.start='+callback,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 context.start();for(let i=0;i<10&&context.youtubeSearchMoreAbort.current;i++)await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(localCalls,1);assert.deepEqual(clean(context.result.map(card=>card.id)),['first','second']);assert.equal(context.youtubeSearchMoreAbort.current,null);assert.equal(context.more,false);
});

test('native searches arriving during restart wait for the rebuilt catalog and cancel independently',async()=>{
 const workers=[],messages=[];class FakeWorker{constructor(){workers.push(this);}postMessage(message){messages.push(message);}terminate(){}}
 const video={id:'video',channelId:'c',channelName:'Science',title:'Biology',description:'Complete description',tags:[],topics:['Science'],approved:true,publishedAt:'2024-01-01',durationSeconds:600};
 const state={workspaceId:'w',account:null,youtube:{catalogVersion:3,videos:[video],searchText:'biology',topic:'All'}};
 const context={AbortController,DOMException,state,videoSearch:{VIDEO_SEMANTIC_VERSION:9},window:{LEARNED_MEDIA_VIDEO_METADATA:videoMetadata,LEARNED_MEDIA_WORKER_RECOVERY:testRecovery},shared:mac,youtubeIndexPolicy:'',youtubeIndexedVideos:null,youtubeIndexRevision:0,youtubeWorkerRequest:0,youtubeWorkerReady:false,youtubeById:new Map(),youtubeVideosByTopic:new Map(),youtubeVideosByChannel:new Map(),youtubeSemanticWorker:null,youtubeWorkerPatchQueue:null,youtubeSemanticWorkerFailed:false,youtubeWorkerPending:new Map(),youtubeSmartSearchCache:{clear(){}},preparedVideoSearchCache:{clear(){}},Worker:FakeWorker};
 const start=native.indexOf('  function videoSearchIndex('),end=native.indexOf('\n  function changeVideoSearch(',start);
 runInNewContext(native.slice(start,end)+';api={localVideoCandidates};',context);
 const firstController=new AbortController(),first=context.api.localVideoCandidates({terms:['biology']},80,firstController.signal);
 const firstRejected=assert.rejects(first,/canceled/);
 assert.equal(messages.filter(m=>m.type==='search').length,0,'startup queues work until ready');
 workers[0].onmessage({data:{type:'ready',revision:context.youtubeIndexRevision}});assert.equal(messages.filter(m=>m.type==='search').length,1);
 workers[0].onerror();const second=context.api.localVideoCandidates({terms:['biology']},80,new AbortController().signal);
 assert.equal(messages.filter(m=>m.type==='search').length,1,'a newer query cannot overtake restart initialization');
 firstController.abort();await firstRejected;
 workers[1].onmessage({data:{type:'ready',revision:context.youtubeIndexRevision}});
 assert.deepEqual(messages.filter(m=>m.type==='search').map(m=>m.requestId),[1,2],'canceled work is not replayed');
 workers[1].onmessage({data:{requestId:2,revision:context.youtubeIndexRevision,candidates:[{videoId:'video',score:7}]}});
 assert.equal((await second)[0].video,video);assert.equal(context.youtubeWorkerPending.size,0);
 context.youtubeSemanticWorker.terminate();
});

const volcanoArticle={title:'Volcano',url:'https://en.wikipedia.org/wiki/Volcano',canonicalUrl:'https://en.wikipedia.org/wiki/Volcano',extract:Array.from({length:4},(_,i)=>`\n== Part ${i+1} ==\nVolcano ${['Etna','Fuji','Hekla','Pelee'][i]} sends out ash because hot gas pushes the melted rock upward. People built ${['walls','roads','towers','bridges'][i]} near this place after the first eruption.`).join('\n')+'\nVolcano watchers use drones because the slopes are too hot to cross. Volcano maps help towns plan safe routes for buses. Volcano drills prevent panic when the sirens sound at night. Volcano dust helps farmers because it feeds the soil. Volcano tours use small groups to protect the paths. Volcano museums help visitors picture the first eruption.'};
const cardWriterFiles=['session-cache.js','card-writer.js'].map(file=>readFileSync(new URL('../../App/Resources/frontend/'+file,import.meta.url),'utf8'));
/** Loads the app's bundled card writer. Everything it needs from the page is listed here. */
function nativeCardWriterFactory(){
 const window={},bundle={performance,window,setTimeout,clearTimeout,AbortController,DOMException,Response,TextEncoder,TextDecoder,URL,crypto,fetch(){throw new Error('The app must send requests through its native side.');},LEARNED_MEDIA_DIAGNOSTICS:{recordPerformance(){},performanceDiagnostics:{}}};
 for(const file of cardWriterFiles)runInNewContext(file,bundle);
 return bundle.LEARNED_MEDIA_CARD_WRITER;
}
function nativeCardWriter(resolveWikipediaArticle){
 return nativeCardWriterFactory()({wikipedia:{wikipediaEvidenceLink:require('../lib/wikipedia.ts').wikipediaEvidenceLink,wikipediaBusyMessage(){},resolveWikipediaArticle}});
}
const nativeCardWriterAdapter=native.slice(native.indexOf('  // Articles that come with the app.'),native.indexOf('  const ALLOWED_GEMINI_MODELS ='));
/** Answers one request as Gemini would, with the sentences of the passage that it was sent. */
function geminiReply({model,body}){
 const quote=JSON.parse(JSON.parse(body).contents[0].parts[0].text.split('Wikipedia evidence: ')[1]).data[0].text;
 const sentences=quote.match(/[^.]+\./g).slice(0,2).map(text=>text.trim());
 const card={status:'grounded',title:'Volcano',hook:'How a volcano shapes the towns nearby',claim:sentences[0],sentences};
 return {status:200,retryAfter:'',body:JSON.stringify({modelVersion:model,candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(card)}]}}]})};
}
/** Runs the app's own batch code with its native side and screen replaced. */
function nativeBatch({topics,article,gemini,sources='wikipedia',saved=()=>{throw new Error('not saved');}}){
 const calls=[],frames=[],requests=[],replay={};runInNewContext(readFileSync(new URL('../../App/Resources/frontend/batch-replay.js',import.meta.url),'utf8'),replay);
 const novelty={};runInNewContext(readFileSync(new URL('../../App/Resources/frontend/fact-novelty.js',import.meta.url),'utf8'),novelty);
 const state={key:gemini?'fixture-'+Math.random():'',geminiStatus:gemini?'saved':'not-configured',modelChecks:[],workspaceId:'w',account:null,cards:[],profile:{},settings:{obscurity:5,sentenceLength:2,displayMode:'text',surpriseMe:false,sources},factMemory:[],rabbitHole:null,started:true};
 const context={state,performance,Set,Map,Promise,Error,Object,Array,Response,DOMException,AbortController,setTimeout,window:{setTimeout,clearTimeout,LEARNED_MEDIA_CARD_WRITER:nativeCardWriterFactory()},requestAnimationFrame(){},generationToken:0,cardRun:null,activeGenerationTask:null,activeGenerationDetourId:null,generationSource:'wikipedia',activeFactBatch:null,selectedFactAngle:'varied',WIKIPEDIA_WAIT_NOTICE_MS:4000,WIKIPEDIA_TIMEOUT_MS:5000,
  batchReplay:replay.LEARNED_MEDIA_BATCH_REPLAY,factNovelty:novelty.LEARNED_MEDIA_FACT_NOVELTY,sourceSpotlight:require('../lib/source-spotlight.ts'),selectedCount:()=>topics.length,weightedTopicPaths:limit=>topics.slice(0,limit).map(path=>({path,weight:10,difficulty:5})),
  factAngleOption:()=>({label:'Varied'}),normalizeSentenceLength:Number,completeActiveFactBatch(){context.activeFactBatch=null;},saveState(){},showToast(){},checkNativeTopicDetourProgress(){},
  ALLOWED_GEMINI_MODELS:require('../lib/gemini.ts').ALLOWED_GEMINI_MODELS,factFingerprint:card=>card.id,claimMemoryFingerprint:card=>card.claim,
  render(){frames.push({cards:state.cards.length,loading:state.loading});},
  acceptNewFact(card,_length,_detour,slotId){context.activeFactBatch.accepted[slotId]=card.id;state.cards.push(card);state.factMemory.push(context.normalizeMemory(card));return true;},
  bridge(action,payload){calls.push(action==='wikipediaArticle'?(payload.site?payload.site+': ':'')+payload.title+(payload.search?' (search)':''):action==='savedFile'?payload.name:action);if(action==='geminiRequest')requests.push(payload);let cancel;
   const task=Promise.race([new Promise((_,reject)=>{cancel=()=>reject(new Error('Request canceled.'));}),Promise.resolve().then(()=>action==='geminiRequest'?gemini(payload):action==='savedFile'?saved(payload.name):article(payload.title,payload.search,payload.site))]);task.cancel=()=>{calls.push('cancel '+action);cancel();};return task;}};
 runInNewContext(native.slice(native.indexOf('  function memoryEvidence('),native.indexOf('  const app ='))+nativeCardWriterAdapter+native.slice(native.indexOf('  /** Limits and outages'),native.indexOf('  async function testKey('))+';api={generateBatch};normalizeMemory=normalizeMemory;',context);
 return {state,calls,frames,requests,run:()=>context.api.generateBatch(0,7)};
}
test('the Mac app writes the same Wikipedia cards as the website',()=>{
 const shared=nativeCardWriter(),lookup=require('../lib/topic-lookup.ts'),excerpts=require('../lib/wikipedia-excerpts.ts');
 const paths=[];(function visit(nodes,above){for(const node of nodes){const path=[...above,node.label];if(node.children?.length)visit(node.children,path);else paths.push(path);}})(catalog.createCatalogTopics(),[]);
 assert.ok(paths.length>14000);
 for(const path of paths)assert.equal(shared.articleForTopic(path),lookup.articleForTopic(path));
 assert.deepEqual(clean(shared.excerptChoices(volcanoArticle,'Volcano',2,5,'varied')),clean(excerpts.excerptChoices(volcanoArticle,'Volcano',2,5,'varied')));
});
test('the Mac app starts without a key and shows each Wikipedia card before the next',async()=>{
 const {state,calls,frames,run}=nativeBatch({topics:[['Science','Volcano']],article:()=>volcanoArticle});
 await run();
 assert.equal(state.generationError,'');assert.equal(state.cards.length,7);assert.equal(state.loading,false);
 assert.ok(state.cards.every(card=>card.provenance.provider==='wikipedia'));
 assert.equal(calls.includes('geminiRequest'),false);
 const quotes=state.cards.flatMap(card=>card.evidence.map(item=>item.quote));
 assert.equal(new Set(quotes).size,quotes.length,'no sentence appears on two cards');
 for(let count=1;count<=7;count++)assert.ok(frames.some(frame=>frame.cards===count),count+' cards were on screen at some point');
 assert.doesNotMatch(native,/Connect Gemini first|before generating facts|before creating three topic cards/);
 assert.match(native,/No API key needed to start/);
});
test('the Mac app waits out a busy Wikipedia, and another topic replaces one without an article',async()=>{
 let first=true;
 const busy=nativeBatch({topics:[['Science','Volcano']],article:()=>first?(first=false,null):volcanoArticle});await busy.run();
 assert.equal(busy.state.cards.length,7);assert.deepEqual(busy.calls.slice(0,2),['Volcano','Volcano']);
 const missing=nativeBatch({topics:[['Mine','Nothing here'],['Science','Volcano']],article:title=>title==='Volcano'?volcanoArticle:null});await missing.run();
 assert.equal(missing.state.cards.length,7);assert.ok(missing.state.cards.every(card=>card.topicPath[1]==='Volcano'));
 assert.equal(missing.calls.filter(call=>call.startsWith('Nothing here')).length,3,'a topic that failed is not asked for again');
 const offline=nativeBatch({topics:[['Science','Volcano']],article:()=>null});await offline.run();
 assert.match(offline.state.generationError,/didn’t return an article for Volcano/);assert.equal(offline.state.loading,false);
});
test('the Mac app takes turns between Wikipedia and other websites, unless only Wikipedia is chosen',async()=>{
 const elsewhere={title:'Volcano',url:'https://simple.wikipedia.org/wiki/Volcano',canonicalUrl:'https://simple.wikipedia.org/wiki/Volcano',extract:volcanoArticle.extract.replaceAll('People built','Farmers planted').replaceAll('Volcano watchers use','Volcano pilots use')};
 const article=(_title,_search,site)=>site==='simple'?elsewhere:site?null:volcanoArticle;
 const both=nativeBatch({topics:[['Science','Volcano']],article,sources:'all'});await both.run();
 assert.equal(both.state.cards.length,7);
 assert.match(both.state.cards[0].sources[0].url,/^https:\/\/en\.wikipedia\.org/);assert.match(both.state.cards[1].sources[0].url,/^https:\/\/simple\.wikipedia\.org/);
 const one=nativeBatch({topics:[['Science','Volcano']],article,sources:'wikipedia'});await one.run();
 assert.ok(one.calls.every(call=>call==='Volcano'));
 const files=new URL('../../App/Resources/frontend/',import.meta.url),saved=name=>readFileSync(new URL(name,files),'utf8');
 const health=nativeBatch({topics:[['Science','Diseases','Cholera']],article:()=>null,sources:'all',saved});await health.run();
 assert.ok(health.state.cards.length>0);assert.ok(health.state.cards.every(card=>card.sources[0].url.startsWith('https://medlineplus.gov/')));
 const space=nativeBatch({topics:[['Science','Space','Solar System','Mars']],article:()=>null,sources:'all',saved});await space.run();
 assert.ok(space.state.cards.length>0);assert.ok(space.state.cards.every(card=>card.sources[0].url.startsWith('https://science.nasa.gov/mars/')));
 const alone=nativeBatch({topics:[['Science','Space','Solar System','Mars']],article:()=>null,sources:'wikipedia',saved});await alone.run();
 assert.equal(alone.state.cards.length,0);assert.ok(alone.calls.every(call=>!call.includes('library')));
 for(const name of ['medlineplus.json','library/index.json','library/mars-facts.txt'])assert.equal(saved(name),readFileSync(new URL('../public/'+name,import.meta.url),'utf8'));
});
test('the Mac app never sends a request that is already canceled',async()=>{
 let sent=0;const start=native.indexOf('  async function requestWikipediaArticle('),context={DOMException,bridge(){sent++;return Promise.resolve({});},withWikipediaTimeout:task=>task};
 runInNewContext(native.slice(start,native.indexOf('\n  }\n',start)+5)+';api=requestWikipediaArticle;',context);
 const run=new AbortController();run.abort();
 await assert.rejects(context.api({title:'Volcano',site:'simple'},run.signal),{name:'AbortError'});assert.equal(sent,0);
 assert.ok(await context.api({title:'Volcano'},new AbortController().signal));assert.equal(sent,1);
});
test('both apps offer the same choice of sources and name the website a card came from',()=>{
 const view=readFileSync(new URL('../components/learned-media/SettingsView.tsx',import.meta.url),'utf8'),swift=readFileSync(new URL('../../App/Sources/LearnedMediaApp/main.swift',import.meta.url),'utf8');
 for(const copy of ['Where facts come from','Wikipedia and other websites','Only Wikipedia','Adds Simple English Wikipedia, NASA, VOA Learning English, MedlinePlus and Wikivoyage. Every card names its source.','Gemini, with Wikipedia as backup','Gemini writes each card from a Wikipedia article. If Gemini is slow or unavailable, the card comes straight from Wikipedia.','Connect a Gemini API key below to use this. Until then, cards come straight from Wikipedia.'])for(const source of [view,native])assert.ok(source.includes(copy),copy);
 const {sourceSite}=nativeCardWriter();
 for(const [url,name] of [['https://en.wikipedia.org/wiki/A','Wikipedia'],['https://simple.wikipedia.org/wiki/A','Simple English Wikipedia'],['https://en.wikivoyage.org/wiki/A','Wikivoyage'],['https://medlineplus.gov/a.html','MedlinePlus'],['https://learningenglish.voanews.com/a/b/1.html','VOA Learning English'],['https://science.nasa.gov/mars/facts/','NASA Science']])assert.equal(sourceSite({url}).name,name);
 for(const host of ['simple.wikipedia.org','en.wikivoyage.org'])assert.ok(swift.includes(`"https://${host}/w/api.php"`),host);
 const {validateSnapshot}=require('../lib/snapshot-validation.ts'),snapshot=sources=>({persistenceVersion:3,topics:catalog.createCatalogTopics(),cards:[],settings:{obscurity:5,displayMode:'text',sentenceLength:3,...(sources?{sources}:{})}});
 for(const sources of [undefined,'all','wikipedia','gemini'])assert.equal(validateSnapshot(snapshot(sources),'state','read'),true,String(sources));
 assert.equal(validateSnapshot(snapshot('anything'),'state','read'),false);
 // The Mac app saves through its Swift validator, which rejects the whole workspace for an unknown choice.
 const validator=readFileSync(new URL('../../App/Sources/LearnedMediaCore/SnapshotValidation.swift',import.meta.url),'utf8');
 const accepted=JSON.parse(validator.match(/optional\(settings\["sources"\], \{ (\[[^\]]+\])\.contains/)[1]);
 const offered=[...view.matchAll(/\{ value: "(\w+)", label: /g)].map(match=>match[1]);
 assert.deepEqual(offered,['all','wikipedia','gemini']);assert.deepEqual(accepted,offered);
});
test('a second click on a reference closes it, and both apps close it from anywhere else',()=>{
 const sourceSpotlightStates=new Map(),state={workspaceId:'w',revealGradually:false},card={id:'a'};
 const context={state,sourceSpotlightStates,sourceSpotlightRequests:new Map(),nativeSpotlightKey:c=>c.id,nativeCardRevealModel:()=>({}),cardReveal:{getCardRevealProgress:()=>null},nativeCancelSpotlightRequests(){},storeNativeSpotlightState:(key,value)=>sourceSpotlightStates.set(key,value),focusedSpotlightTrigger:null,render(){}};
 runInNewContext(native.slice(native.indexOf('  function toggleNativeSpotlight('),native.indexOf('  function toggleNativeSpotlightContext('))+';api=toggleNativeSpotlight;',context);
 context.api(card,0,'sentence-0');assert.equal(sourceSpotlightStates.get('a').sentenceIndex,0);
 context.api(card,1,'sentence-1');assert.equal(sourceSpotlightStates.get('a').sentenceIndex,1);
 context.api(card,1,'footer-source-0');assert.equal(sourceSpotlightStates.size,0);
 const website=readFileSync(new URL('../components/learned-media/FactCard.tsx',import.meta.url),'utf8');
 assert.match(website,/document\.addEventListener\("click"/);
 assert.match(native,/document\.addEventListener\("click", function \(event\) \{\n\s+if \(!sourceSpotlightStates\.size/);
});
test('both apps link to the exact fact and show the same relevance score',()=>{
 const view=readFileSync(new URL('../components/learned-media/FactCard.tsx',import.meta.url),'utf8');
 for(const source of [view,native]){assert.ok(source.includes('Relevance score: how closely this article and passage match'));assert.ok(source.includes('source-relevance'));assert.ok(!source.includes('canonicalWikipediaUrl('),'a card link opens the top of the article');}
 // Every place that links to a source shows its score: the footer, the source panel, the glossary, explanations, Learn more and answers.
 assert.equal(view.match(/<RelevanceScore /g).length,3);assert.equal(view.match(/<AnswerSource /g).length,4);assert.equal(view.match(/href=\{sourceLink\(/g).length,3);
 assert.equal(native.match(/relevanceScore\(card, source/g).length,4);assert.equal(native.match(/ answerSource\(card, source|\(answerSource\(card, source/g).length,4);assert.equal(native.match(/sourceSpotlight\.sourceLink\(/g).length,3);
 const {sourceRelevance,answerRelevance}=nativeCardWriter(),{sourceRelevance:web,answerRelevance:webAnswer}=require('../lib/relevance.ts');
 // An answer about Titan is judged by its own article, not by how much that article is about Saturn.
 const asked={topicPath:['Space','Saturn'],body:'Saturn has rings.',evidence:[],sources:[{title:'Saturn',url:'https://en.wikipedia.org/wiki/Saturn',relevance:96}]},text='Christiaan Huygens discovered Titan in 1655.';
 for(const score of [answerRelevance,webAnswer]){
  assert.equal(score(asked,{title:'Titan (moon)',url:'https://en.wikipedia.org/wiki/Titan',extract:'[Section: Discovery]\nThe Dutch astronomer Christiaan Huygens discovered Titan on March 25, 1655.'},text),100);
  assert.ok(score(asked,{title:'Ring',url:'https://en.wikipedia.org/wiki/Ring',extract:'Rings are round.'},text)<20);
  assert.equal(score(asked,{title:'Saturn',url:'https://en.wikipedia.org/wiki/Saturn#Rings'},text),96);
  assert.equal(score(asked,{title:'Moon',url:'https://en.wikipedia.org/wiki/Moon',relevance:52},''),52);
 }
 for(const [topicPath,title,quote] of [[['Space','Saturn'],'Saturn','Saturn has bright rings.'],[['Space','Saturn'],'Jupiter','Its rings are dark.'],[['Europe','Belgium','Economy'],'Belgium','Belgium has an open economy.']]){
  const card={topicPath,body:quote,evidence:[{sentence:0,sourceIndex:0,section:'Overview',quote}]},source={title,url:'https://en.wikipedia.org/wiki/A'};
  assert.equal(sourceRelevance(card,source,0),web(card,source,0));
 }
 const {validateSnapshot}=require('../lib/snapshot-validation.ts'),saved=relevance=>({persistenceVersion:3,topics:catalog.createCatalogTopics(),settings:{obscurity:5,displayMode:'text',sentenceLength:3},cards:[{id:'a',title:'Saturn',body:'Saturn has rings.',topicPath:['Space','Saturn'],sources:[{title:'Saturn',url:'https://en.wikipedia.org/wiki/Saturn',relevance}]}]});
 for(const [score,valid] of [[undefined,true],[88,true],['high',false]])assert.equal(validateSnapshot(saved(score),'state','read'),valid,String(score));
});
test('a changed key cancels the open Wikipedia request, and the running batch asks again',async()=>{
 let cancellations=3;
 const {state,calls,run}=nativeBatch({topics:[['Science','Volcano']],article:()=>{if(cancellations-->0)throw new Error('Request canceled.');return volcanoArticle;}});
 await run();
 assert.equal(state.generationError,'');assert.equal(state.cards.length,7);
 assert.ok(calls.every(call=>call==='Volcano'),'a canceled request is repeated, not searched for');
});
test('the Mac app asks Gemini for one card at a time and uses every answer',async()=>{
 let open=0;const {state,requests,frames,run}=nativeBatch({topics:[['Science','Volcano']],article:()=>volcanoArticle,sources:'gemini',gemini:async request=>{assert.equal(open++,0,'one request at a time');await new Promise(resolve=>setTimeout(resolve,5));open--;return geminiReply(request);}});
 await run();
 assert.equal(state.generationError,'');assert.equal(state.cards.length,7);assert.equal(state.geminiStatus,'connected');
 assert.equal(state.cards[0].provenance.provider,'gemini','Gemini goes first when it is the chosen source');
 const written=state.cards.filter(card=>card.provenance.provider==='gemini').length;
 assert.ok(written>=3);assert.equal(requests.length,written,'no request is wasted');
 const passages=requests.map(request=>JSON.parse(request.body).contents[0].parts[0].text.split('Wikipedia evidence: ')[1]);
 assert.equal(new Set(passages).size,passages.length,'no passage is sent twice');
 assert.equal(requests[0].model,'gemini-3.6-flash');
 for(let count=1;count<=7;count++)assert.ok(frames.some(frame=>frame.cards===count),count+' cards were on screen at some point');
});
test('a saved Gemini key writes no cards on the Mac unless Gemini is the chosen source',async()=>{
 for(const sources of [undefined,'all','wikipedia']){
  const {state,requests,run}=nativeBatch({topics:[['Science','Volcano']],article:()=>volcanoArticle,sources,gemini:()=>{throw new Error('not asked');}});await run();
  assert.equal(state.cards.length,7,String(sources));assert.equal(requests.length,0,String(sources));
 }
});
test('the Mac app fills the cards Gemini could not write from Wikipedia',async()=>{
 const busy=nativeBatch({topics:[['Science','Volcano']],article:()=>volcanoArticle,sources:'gemini',gemini:()=>({status:503,retryAfter:'',body:'{"error":{"message":"busy"}}'})});await busy.run();
 assert.equal(busy.state.cards.length,7);assert.equal(busy.state.generationError,'');assert.equal(busy.requests.length,4,'each model is asked once');
 const rejected=nativeBatch({topics:[['Science','Volcano']],article:()=>volcanoArticle,sources:'gemini',gemini:()=>({status:400,retryAfter:'',body:'{"error":{"message":"API key not valid. Please pass a valid API key."}}'})});await rejected.run();
 assert.equal(rejected.state.cards.length,7);assert.equal(rejected.requests.length,1);assert.equal(rejected.state.geminiStatus,'invalid');
});
test('a restored key costs no request until the first card, and old facts keep their used passages',()=>{
 assert.match(native,/function useRestoredNativeKey\(key\) \{[\s\S]{0,220}state\.geminiStatus = "saved";/);
 assert.equal(native.match(/\btestKey\(/g).length,2,'only the Connect button and Enter test a key');
 const context={factFingerprint:()=>'f',claimMemoryFingerprint:()=>'c'};
 runInNewContext(native.slice(native.indexOf('  function memoryEvidence('),native.indexOf('  const app ='))+';api={normalizeMemory};',context);
 const card={id:'a',title:'T',body:'B',sources:[{url:'https://en.wikipedia.org/wiki/Test#x',canonicalUrl:'https://en.wikipedia.org/wiki/Test'}],evidence:[{sourceIndex:0,quote:'Café walls, built in 1900.',section:'Early life'}]};
 const expected=clean(require('../lib/fact-quality.ts').rememberFact(card).evidenceKeys);
 const memory=context.api.normalizeMemory(card);assert.deepEqual(clean(memory.evidenceKeys),expected);
 assert.deepEqual(clean(context.api.normalizeMemory({...memory,evidenceKeys:['https en wikipedia org wiki test|early life|cafe walls built in 1900']}).evidenceKeys),expected);
});
test('connecting the same key again clears an earlier rejection on both sides',async()=>{
 const order=[],state={key:'same-key',geminiStatus:'invalid',modelChecks:[],geminiConnectionToken:0,modelChecking:false};
 const context={state,Date,ALLOWED_GEMINI_MODELS:['gemini-3.6-flash'],render(){},showToast(){},clearSessionSearchCaches(){},mergeGeminiModelOutcomes(){},bridge:async action=>{order.push(action);return true;},cardWriter:{testGeminiKey:async key=>{order.push('test '+key);return {status:'connected',models:[],message:'ok'};}}};
 const start=native.indexOf('  async function testKey(');
 runInNewContext(native.slice(start,native.indexOf('\n  }\n',start)+5)+';api={testKey};',context);
 await context.api.testKey();
 assert.deepEqual(order,['resetGemini','test same-key']);assert.equal(state.geminiStatus,'connected');
 const swift=readFileSync(new URL('../../App/Sources/LearnedMediaApp/main.swift',import.meta.url),'utf8');
 assert.match(swift,/case "resetGemini":[\s\S]{0,160}await gemini\.reset\(\)/);
 assert.match(swift,/func reset\(\) async \{[\s\S]{0,120}await scheduler\.reset\(\)/);
});
test('Learn more without a key adds another passage from the same Wikipedia article',async()=>{
 const card=clean(nativeCardWriter().excerptCard(volcanoArticle,nativeCardWriter().excerptChoices(volcanoArticle,'Volcano',2,5,'varied')[0],{path:['Science','Volcano'],target:5,index:0}));
 const runtime={};runInNewContext(readFileSync(new URL('../../App/Resources/frontend/answer-structure.js',import.meta.url),'utf8'),runtime);
 const state={workspaceId:'w',keyEditEpoch:0,key:'',cards:[card],errorByCard:{}};
 const context={state,generationToken:0,geminiReady:()=>false,geminiWritesCards:()=>false,cardWriter:nativeCardWriter(async()=>volcanoArticle),window:{LEARNED_MEDIA_ANSWER_STRUCTURE:runtime.LEARNED_MEDIA_ANSWER_STRUCTURE},questionStructureRevisions:new Map(),questionInstructionRevisions:new Map(),questionDraftKey:c=>c.id,cardExplanations:{cardExplanationFingerprint:c=>c.body},scopedCacheKey:()=>'k',learningResponseCache:new Map(),render(){},mergeGeminiModelOutcomes(){},saveState(){},bridge(){throw new Error('Gemini must not be asked');}};
 runInNewContext(native.slice(native.indexOf('  const learningTasks=new Map();'),native.indexOf('  function toggleCard('))+';api={learnMore,askQuestion};',context);
 await context.api.learnMore(card.id);
 assert.equal(state.errorByCard[card.id+':learn'],'');assert.equal(card.learnMoreProvider,'wikipedia');assert.ok(card.learnMore.length>40);assert.ok(!card.body.includes(card.learnMore));
 context.api.askQuestion(card.id,'Why?');assert.match(state.errorByCard[card.id],/need a connected Gemini key/);
});
