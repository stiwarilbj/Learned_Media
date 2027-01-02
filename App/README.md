# Learned Media for Mac

Download the repository ZIP, unzip it, open App, and double-click Learned Media.app. The app stores learning data in your normal macOS Application Support folder and remembers API keys securely in this Mac’s Keychain. Signing in with Google privately syncs Gemini and YouTube keys with the same account on the website and other devices. Sign out clears them from the active session; Remove also clears the account copy.

Choose your topics and press Start learning. No API key is needed: the app downloads a matching article from Wikipedia or [another free website](../README.md#where-facts-come-from) and rewrites a short passage in plainer English, one card at a time. Settings has a choice to use only Wikipedia, or to have Gemini write the cards. **Learn more** adds another passage from the same article.

To ask questions and get deeper explanations, add a free Gemini key. Open Settings, paste the key, and press Connect Gemini. The AI Studio link is built into the app. To have Gemini write the cards too, choose **Gemini, with Wikipedia as backup** under Where facts come from. Each card then takes one request. If Gemini is slow or can’t finish a card, an excerpt takes its place. Opening the app doesn’t use any of your Gemini limit.

Google sign-in is included through Supabase and returns through the app’s learnedmedia:// callback. The dedicated Supabase project is ready; the remaining owner step is to add a Google Cloud OAuth client ID and secret under Authentication > Providers and allow the callback URL learnedmedia://auth/callback.

The included scripts rebuild the app from source:

    ./script/build_app.sh
    ./script/build_universal.sh

The first release is ad-hoc signed because no Developer ID certificate is included. macOS may show a first-launch security warning for downloaded builds; Developer ID signing and notarization remove that warning.

In Videos, connect a YouTube Data API v3 key to import the approved creator library. While connected, overdue sources refresh daily; use **Refresh videos** for an immediate scan. 3Blue1Brown uses only the approved Neural Networks and Statistics playlists.
