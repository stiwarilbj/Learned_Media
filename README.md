# Learned Media

Learn topics with fact cards drawn from Wikipedia and other free references, plus a curated video library. Use the website or the native macOS app.

## Website

[Open Learned Media on GitHub Pages](https://stiwarilbj.github.io/Learned_Media/)

The Learning URL serves the same app with the shared Project Lab navbar above it. Both URLs update with each GitHub Pages deployment. [Open Learned Media from Project Lab](https://stiwarilbj.github.io/Learned_Media/Shantanu_Tiwari/learning/)

### Get started

1. Choose topics and press **Start learning**. No API key is required, on the website or in the Mac app.
2. Open **Videos** to browse the approved creator and video catalog.
3. To import or refresh videos, add a YouTube Data API v3 key in Settings.

Cards appear one at a time. The website writes a card, shows it, then starts the next. After seven cards, press **Continue learning** for more. Topic and setting changes apply to the next card.

Wikipedia limits how many requests a network can make each minute. During a pause, cards can come from the other websites below. If none of them covers your topic, the feed says so, waits up to about a minute and carries on. After that, press **Try again**. Gemini cards wait too, because each one starts from a Wikipedia passage.

When you choose **Gemini, with Wikipedia as backup**, Gemini writes cards from a Wikipedia passage on both the website and the Mac app. This needs a Gemini key. One card takes one request:

- If a Gemini card takes longer than 4 seconds, an excerpt about your next topic appears first. The Gemini card follows when it’s done, so its request isn’t wasted.
- `gemini-3.6-flash` goes first, then `gemini-3.8-flash`, `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`. The next model is tried only when one quickly reports a limit or an outage. A card that takes about 9 seconds is abandoned after that one request. An excerpt takes its place, and Gemini rests for 20 seconds. The rest gets longer each time this repeats.
- A model that reaches its daily limit is left alone for up to an hour at a time, while the others carry on.
- A passage that an earlier card used isn’t sent again while the article has unused text.

Free limits depend on your Google project. Check them in [Google AI Studio](https://aistudio.google.com/).

With the other two choices, or without a working key or model, the website and the Mac app edit excerpts from real articles on your computer. This uses fixed rules, no AI model, and takes a fraction of a second. It works in four steps:

1. **Pick a passage.** Every paragraph is scored on how it reads: things that happen, reasons, contrasts and records count for it, while jargon, lists, stock phrases and unexplained names count against it. One dull sentence in the middle may be left out.
2. **Edit each sentence.** Formatting, asides and overly exact dates and figures go. Long sentences are split, stiff phrases become everyday ones, and “was written by” becomes “wrote” when a person is named.
3. **Edit the card as a whole.** Repeated subjects become “it” or “they”, short sentences are joined, openings vary, and “In 1986 … In 1988 …” becomes “Two years later …”.
4. **Write a title from the fact**, such as “Why sea ice floats on the ocean’s surface” or “What led to the War of 1812”.

The rules never add a claim. Each card links back to the original passage. A short article can yield a shorter card. **Learn more** on an excerpt looks for another passage in the same article.

### Where facts come from

Open **Settings → Where facts come from** to pick one of three choices. Your choice is saved with your workspace and starts with the next card.

- **Wikipedia and other websites** is the default. It uses no Gemini quota.
- **Only Wikipedia** stays with the main English Wikipedia. It uses no Gemini quota either.
- **Gemini, with Wikipedia as backup** has Gemini write each card from a Wikipedia article. If Gemini is slow or unavailable, or you have no key, the card comes straight from Wikipedia.

By default, cards take turns between Wikipedia and five other free websites:

| Website | Used for | License |
| --- | --- | --- |
| [Simple English Wikipedia](https://simple.wikipedia.org/) | Any topic except diseases, where its numbers are often old | CC BY-SA 4.0 |
| [Wikivoyage](https://en.wikivoyage.org/) | Geography topics, from the part of each guide that describes the place | CC BY-SA 4.0 |
| [MedlinePlus](https://medlineplus.gov/) | Diseases and matching custom topics | Public domain |
| [VOA Learning English](https://learningenglish.voanews.com/) | U.S. presidents, wars, elections, court cases and national parks, plus some inventions and books | Public domain |
| [NASA Science](https://science.nasa.gov/) | Planets, moons, stars, galaxies and other space topics | Public domain |

Another website is used only when its passage reads well, or when Wikipedia is busy or has no article. Every card names and links to its source.

The website and the Mac app carry their own copies of the MedlinePlus, VOA and NASA articles, because a browser can’t read most of those pages from another website. A card downloads only the article it needs.

- `Website/public/medlineplus.json` holds the MedlinePlus topic summaries. Run `npm run update:medlineplus` to refresh it.
- `Website/public/library` holds the VOA and NASA articles listed in `Website/scripts/library-topics.json`. Run `npm run update:library` to refresh them. The script leaves out interviews, dated remarks and stories from news agencies, which are still under copyright.

After either update, run `npm run generate:native` from `Website`.

A connected Gemini key always answers questions and writes explanations, whichever source you choose. Neither reloading the page nor opening the Mac app tests a saved key.

### Run locally

```bash
cd Website
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To build the static GitHub Pages site locally, run:

```bash
npm run build:github-pages
```

The build writes the site to `Website/out/`. Pushes to `main` deploy automatically through [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

Large video catalog imports and restoration yield between short processing batches and check cancellation, keeping input and workspace changes responsive. Import pages and their continuation tokens still save atomically.

Workspace saves and imports validate supported formats and required fields before replacing recovery copies. Invalid data keeps the last valid copy; bounded local diagnostics record only failure codes and counts (`LearnedMediaStorageDiagnostics` in the browser, `storageValidation` in Mac diagnostics).

### Keys and privacy

The website remembers API keys in encrypted browser storage. When you sign in with Google, Gemini and YouTube keys sync privately to the same account across devices and sessions, separately from workspace data. Signing out clears account keys from the active session; Remove clears that key from the account too. Offline edits remain saved locally and retry on reconnection. The imported YouTube catalog stays on the device. Keys are never committed to GitHub.

On GitHub Pages, requests to Gemini, YouTube, Wikipedia and the other reference websites run directly from your browser.

Workspace saves keep one active write and only the latest waiting snapshot. New edits and workspace switches preserve active uploads; failed uploads retain their exact revision for retry. Recovery journals wait for local persistence and, when signed in, the corresponding cloud acknowledgment. Older writes cannot clear newer recovery entries.

## Videos

Videos are limited to approved creators and individually approved videos. The workspace includes:

- Search, channel and topic filters, saved videos, history, and playback
- Gemini-powered search that ranks approved videos by meaning and explains each match
- Daily refreshes for overdue creator sources, plus an immediate **Refresh videos** action
- Refreshes reuse unchanged video records and search entries; changed metadata and source permissions still update normally
- Imports save each validated page and continuation token together, so interruptions resume from the last committed page on the website and Mac app
- Catalog refreshes write added or changed videos in batches of at most 100, publish their references atomically, and retire removed records; playback activity is saved separately
- Playback saves compare whole seconds and skip unchanged positions. Pause, seek completion, video changes, and page exit flush changed progress immediately; saving progress does not reload the web player.
- 3Blue1Brown videos from the approved Neural Networks and Statistics playlists, including future additions

## macOS app

Open [`App/Learned Media.app`](App/Learned%20Media.app) to launch the bundled app, or rebuild it from source:

```bash
cd App

# Build for the current Mac
./script/build_app.sh

# Build a universal arm64 + x86_64 app
./script/build_universal.sh
```

The build scripts create an ad-hoc signed app bundle and require macOS 13 or later. The app stores learning data in macOS Application Support and keeps API keys in the Mac’s Keychain. Google sign-in is available when the Supabase provider is configured; Gemini generation works without sign-in.

See the [website README](Website/README.md) and [macOS app README](App/README.md) for client-specific details.
