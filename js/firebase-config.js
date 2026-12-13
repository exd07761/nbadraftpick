/**
 * firebase-config.js
 *
 * Firebase project configuration and SDK initialization.
 *
 * MUST load before js/admin/auth-boundary.js and js/supabase-config.js.
 * Firebase Auth remains the identity provider; Firestore is retired.
 *
 * IMPORTANT: this file is loaded as a plain classic <script> tag (see
 * admin.html / index.html), NOT <script type="module">. Do not paste in
 * Firebase Console's default "Add Firebase to your app" snippet as-is —
 * that snippet uses `import { initializeApp } from "firebase/app"`, which
 * only works inside an ES module and throws
 * "Cannot use import statement outside a module" here, which breaks
 * everything that loads after it (this file loads first).
 */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAje3Y0MexcCT9kjjQtmmIa7a8U4yJkcSQ",
  authDomain: "nbadraftpick.firebaseapp.com",
  projectId: "nbadraftpick",
  storageBucket: "nbadraftpick.firebasestorage.app",
  messagingSenderId: "270292612223",
  appId: "1:270292612223:web:70deed385ab467b50afb4a",
};

firebase.initializeApp(FIREBASE_CONFIG);
