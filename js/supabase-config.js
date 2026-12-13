/**
 * supabase-config.js
 *
 * Supabase project configuration and client initialization — the
 * Supabase-side counterpart to js/firebase-config.js.
 *
 * Runtime: loaded by both index.html and admin.html. Supabase is the
 * application's data store; js/supabase-sync.js reads and writes the
 * canonical public.league_state row. Firebase Authentication remains the
 * admin identity provider and supplies ID tokens for Supabase Third-Party
 * Auth. Firestore is not used by the browser application.
 *
 * Requires the Supabase JS client library (loaded via a classic
 * <script> tag from a CDN — see the "Next step" note below — matching
 * this app's existing no-bundler, global-script convention rather than
 * ES modules, exactly like js/firebase-config.js does for Firebase).
 *
 * The values below are this project's public URL and anon (publishable)
 * key — safe to ship in client-side code by design, the same way
 * FIREBASE_CONFIG's apiKey already is. All real authorization happens
 * server-side: RLS policies plus each RPC's own require_commissioner()
 * check, never anything client-side.
 *
 * Load order: Firebase app/auth SDK and firebase-config.js initialize
 * Firebase Authentication; then the Supabase JS SDK and this file create
 * SupabaseClient; SupabaseSync and data.js load after this module.
 */

const SUPABASE_URL = "https://hsazfgivpxmdueyxmjpp.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhzYXpmZ2l2cHhtZHVleXhtanBwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyMjA5MDQsImV4cCI6MjEwMzc5NjkwNH0.ysDhn-uzcFKQKLN_6XOkIn0tGoU0mIEs2slO45AdAO4";

// `supabase` here refers to the global the CDN script above attaches
// (window.supabase from @supabase/supabase-js) — NOT the client instance
// itself. We immediately shadow that name with our own instance below,
// mirroring how firebase-config.js's `firebase.initializeApp(...)` call
// works against the `firebase` global.
//
// Auth bridge: this project keeps Firebase Auth as its only
// authentication system (Supabase Auth is not used). Supabase is
// configured for Firebase Third-Party Auth, so PostgREST/RPCs need the
// current Firebase user's ID token on every request to know who is
// calling — the anon key alone is unauthenticated. The `accessToken`
// option below supplies that token on demand for every request this
// client makes; it must return `null` (not throw) when nobody is
// signed in, so reads that don't require auth keep working.
const SupabaseClient = (() => {
  if (typeof window === "undefined" || !window.supabase) {
    // The CDN script tag may not have loaded —
    // fail loudly rather than silently exporting `null` and letting a
    // much-later, confusing error surface instead.
    console.error(
      "[SupabaseClient] window.supabase is not defined — the Supabase JS " +
        "SDK <script> tag must load before supabase-config.js."
    );
    return null;
  }
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    accessToken: async () => {
      const user =
        typeof firebase !== "undefined" && firebase.auth
          ? firebase.auth().currentUser
          : null;
      if (!user) return null;
      return await user.getIdToken(false);
    },
  });
})();
