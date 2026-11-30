// This is the "home" route ("/"), what loads when the app first opens.
// There's no separate home page; we just send you straight to Music.
import { redirect } from "@sveltejs/kit";

export function load() {
  redirect(307, "/music");
}
