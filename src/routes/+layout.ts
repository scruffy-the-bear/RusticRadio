// Settings for every page in the app.
//
// Normally SvelteKit can build pages on a web server ("SSR", server-side rendering).
// A Tauri app has no server; everything runs inside the app window.
// So we switch SSR off and SvelteKit runs as a plain single-page app.
// More info: https://v2.tauri.app/start/frontend/sveltekit/
export const ssr = false;
