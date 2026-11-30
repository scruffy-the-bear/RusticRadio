// =====================================================================
//  player.svelte.ts — the ONE audio player the whole app shares
// =====================================================================
//
// Music and Radio hand this player a list of things to play.
// The player bar at the bottom of the window shows its state and controls it.
// Because there's a single player, switching pages never stops the music.
//
// Under the hood it's an HTML <audio> element: the browser's built-in
// player, which already handles MP3, FLAC, WAV, OGG, M4A and so on.
//
// ---- Equalizer ----
// The <audio> element's sound is routed through an AudioEngine
// (src/lib/equalizer/audioEngine.ts), the chain of EQ and effects.
// The Equalizer page calls player.setEffects(settings) to change it.
//
// Browsers only let you put sound from ANOTHER website through effects if
// that website says it's allowed (a "CORS" header). Local files and
// iHeartRadio streams allow it. If some other station doesn't, it would
// play as silence, so for that case there's a second, plain <audio>
// element that skips the effects: the station plays, just without EQ.
// `effectsActive` tells the Equalizer page which one is in use.
//
// Sound effects (items with `noEffects: true`) always use the plain
// element too, so the Equalizer never changes how they sound.
//
// Usage from anywhere:
//     import { player } from "$lib/player/player.svelte";
//     player.playQueue(items, 0);
//     player.toggle();

import { AudioEngine } from "$lib/equalizer/audioEngine";
import type { EqSettings } from "$lib/equalizer/eqSettings";

/** Anything the player can play. Music tracks and radio stations both get turned into this. */
export interface PlayerItem {
  id: string; // unique, so the UI can tell which row is playing
  title: string;
  subtitle?: string; // artist, station name ...
  url: string; // where the audio comes from
  live?: boolean; // true for radio: no seeking, no "next", and resuming jumps back to live
  artworkUrl?: string | null; // a picture to show next to the title (album cover, station logo)
  /**
   * true = play it exactly as recorded, skipping the Equalizer.
   * Sound effects use this, so you hear the real file you'd drop into a video.
   */
  noEffects?: boolean;
  /**
   * true = part of a playlist you listen through (music), so Shuffle and
   * Loop apply. Sound effects and radio leave it off.
   */
  playlist?: boolean;
  /** If set, the player bar shows a ♥ for this item (music). */
  favorite?: FavoriteControl;
}

/** Two small functions the library hands over, so the player bar's ♥ can work. */
export interface FavoriteControl {
  isOn(): boolean; // is it a favorite right now?
  toggle(): void; // add to / remove from favorites
}

/** The Loop button's three settings. */
export type LoopMode = "off" | "all" | "one";

/** A mixed-up copy of a list (the original isn't changed). */
function shuffled<T>(list: T[]): T[] {
  const copy = [...list];
  // The "Fisher–Yates" shuffle: walk backwards, swapping each item with a
  // random one at or before it. Every order is equally likely.
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]]; // swap the two
  }
  return copy;
}

class Player {
  // ---- Reactive state (the player bar reads these) ----
  // `$state.raw` = Svelte watches the list as a whole, not inside each item.
  // So we always REPLACE the list (never push/splice into it), and items
  // stay the exact same objects, which Shuffle needs to find them again.
  queue = $state.raw<PlayerItem[]>([]); // the list being played through
  index = $state(-1); // position in the queue (-1 = nothing)
  playing = $state(false);
  currentTime = $state(0); // seconds into the current item
  duration = $state(0); // length of the current item in seconds
  volume = $state(0.8); // 0 = silent, 1 = full
  buffering = $state(false); // true while waiting for sound to arrive (e.g. connecting to a station)
  error = $state<string | null>(null); // set when the current item couldn't be played
  /** false while something plays through the plain element (a sound effect, or a station that blocks effects). */
  effectsActive = $state(true);

  // ---- Shuffle & Loop (music only) ----
  /** Play the queue in a random order. */
  shuffle = $state(false);
  /** "all" = start the list again at the end, "one" = repeat the current song. */
  loop = $state<LoopMode>("off");
  /**
   * While shuffled: the queue in its real order, so switching Shuffle off
   * can put it back. Null when not shuffled.
   */
  private unshuffled: PlayerItem[] | null = null;

  /** The element routed through the effects. Created the first time it's needed. */
  private fxAudio: HTMLAudioElement | null = null;
  /** The fallback element without effects (see the top of this file). */
  private plainAudio: HTMLAudioElement | null = null;
  /** Whichever of the two is in use right now. */
  private audio: HTMLAudioElement | null = null;
  /** Did we already retry the current item on the plain element? */
  private triedPlain = false;

  /** The effects chain. Null until something first plays. */
  engine = $state<AudioEngine | null>(null);
  /** The latest settings from the Equalizer, kept for when the engine is created. */
  private effects: EqSettings | null = null;

  /** What's playing now, or null. */
  get current(): PlayerItem | null {
    return this.queue[this.index] ?? null;
  }

  /** Do Shuffle and Loop apply right now? (Only for music.) */
  get playlistMode(): boolean {
    return !!this.current?.playlist;
  }

  /** Make an <audio> element and listen to what it reports. */
  private makeAudio(withEffects: boolean): HTMLAudioElement {
    const audio = new Audio();
    if (withEffects) {
      // Ask websites for permission to process their sound (see the top of this file).
      audio.crossOrigin = "anonymous";
      audio.volume = 1; // the engine does the volume instead
    } else {
      audio.volume = this.volume;
    }

    // The audio element tells us when things change; we copy that into our state.
    // `if (audio !== this.audio) return` ignores the element that isn't in use.
    const on = (event: string, handler: () => void) =>
      audio.addEventListener(event, () => {
        if (audio === this.audio) handler();
      });
    on("play", () => {
      this.playing = true;
      // Only the effects element wakes the effects (e.g. the crackle sound).
      if (withEffects) this.engine?.setPlaying(true);
    });
    // "waiting" = ran out of sound, loading more. "playing" = sound is coming out.
    on("waiting", () => (this.buffering = true));
    on("playing", () => (this.buffering = false));
    on("pause", () => {
      this.playing = false;
      this.engine?.setPlaying(false);
    });
    on("timeupdate", () => (this.currentTime = audio.currentTime));
    on("durationchange", () => {
      // Live streams report an infinite length; treat that as "unknown".
      this.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    });
    on("ended", () => this.finished());
    on("error", () => {
      // An empty src (after stop()) also fires "error"; that's not a real problem.
      if (!audio.getAttribute("src")) return;
      // A station that won't allow effects: try again on the plain element.
      if (withEffects && this.current?.live && !this.triedPlain) return this.retryWithoutEffects();
      console.error("Couldn't play:", this.current?.url, audio.error);
      this.playing = false;
      this.buffering = false;
      this.error = this.current?.live
        ? "Couldn't play this station. It may be offline right now."
        : "Couldn't play this file.";
    });
    return audio;
  }

  /** The effects element, plus the engine on first use. */
  private getFxAudio(): HTMLAudioElement {
    if (!this.fxAudio) {
      this.fxAudio = this.makeAudio(true);
      try {
        const engine = new AudioEngine(this.fxAudio);
        engine.setVolume(this.volume);
        if (this.effects) engine.apply(this.effects);
        this.engine = engine;
      } catch (e) {
        // Very unlikely, but if Web Audio isn't available the music still plays.
        console.warn("Effects unavailable:", e);
        this.fxAudio.volume = this.volume;
      }
    }
    return this.fxAudio;
  }

  /** Point `this.audio` at one element, silencing and emptying the other. */
  private use(audio: HTMLAudioElement): HTMLAudioElement {
    // Leaving the effects element: quiet the crackle effect now. (Its own
    // "pause" event would be ignored, because it's no longer `this.audio`.)
    if (audio !== this.fxAudio) this.engine?.setPlaying(false);
    for (const other of [this.fxAudio, this.plainAudio]) {
      if (other && other !== audio && other.getAttribute("src")) {
        other.pause();
        other.removeAttribute("src");
        other.load(); // drop the old stream
      }
    }
    this.audio = audio;
    return audio;
  }

  private retryWithoutEffects(): void {
    const item = this.current;
    if (!item) return;
    this.triedPlain = true;
    this.plainAudio ??= this.makeAudio(false); // ??= means "create it if it doesn't exist yet"
    const audio = this.use(this.plainAudio);
    this.effectsActive = false;
    audio.src = item.url;
    audio.play().catch(() => {});
  }

  // ---- Controls ----

  /** Replace the queue with `items` and start playing at `startIndex`. */
  playQueue(items: PlayerItem[], startIndex: number): void {
    const first = items[startIndex];
    if (this.shuffle && first?.playlist) {
      // Shuffle is on: the song you picked plays first, the rest in a random order.
      this.unshuffled = [...items]; // our own copy, since we may add to it later
      this.queue = [first, ...shuffled(items.filter((_, i) => i !== startIndex))];
      this.playAt(0);
    } else {
      this.unshuffled = null;
      this.queue = items;
      this.playAt(startIndex);
    }
  }

  /** Put items right after the current one, so they play next. */
  playNext(items: PlayerItem[]): void {
    if (!this.current) return this.playQueue(items, 0); // nothing playing: just start
    // Also note them in the real order, so un-shuffling keeps them after this song.
    if (this.unshuffled) {
      const at = this.unshuffled.indexOf(this.current);
      this.unshuffled.splice(at + 1, 0, ...items); // splice = insert into the list at a position
    }
    // A new list: everything up to this song, then the new items, then the rest.
    this.queue = [...this.queue.slice(0, this.index + 1), ...items, ...this.queue.slice(this.index + 1)];
  }

  /** Put items at the end of the queue. */
  addToQueue(items: PlayerItem[]): void {
    if (!this.current) return this.playQueue(items, 0);
    this.unshuffled?.push(...items);
    this.queue = [...this.queue, ...items];
  }

  /** The Shuffle button. */
  toggleShuffle(): void {
    this.shuffle = !this.shuffle;
    const current = this.current;
    if (!current?.playlist) return; // nothing to mix up right now; applies to the next playlist
    if (this.shuffle) {
      // Keep the song that's playing, put it first, and mix up all the others.
      this.unshuffled = [...this.queue];
      this.queue = [current, ...shuffled(this.queue.filter((_, i) => i !== this.index))];
      this.index = 0;
    } else if (this.unshuffled) {
      // Back to the real order, carrying on from the song that's playing.
      this.queue = this.unshuffled;
      this.index = Math.max(0, this.queue.indexOf(current));
      this.unshuffled = null;
    }
  }

  /** The Loop button: off → all → one → off. */
  cycleLoop(): void {
    this.loop = this.loop === "off" ? "all" : this.loop === "all" ? "one" : "off";
  }

  /** A song reached its end by itself (not a click on Next). */
  private finished(): void {
    if (this.playlistMode && this.loop === "one" && this.audio) {
      // Repeat this song: back to the start and play again.
      this.audio.currentTime = 0;
      this.audio.play().catch(() => {});
      return;
    }
    this.next();
  }

  /** Jump to a position in the queue and play it. */
  playAt(index: number): void {
    const item = this.queue[index];
    if (!item) return;
    this.index = index;
    this.currentTime = 0;
    this.duration = 0;
    this.error = null;
    this.buffering = true;
    this.triedPlain = false;
    let audio: HTMLAudioElement;
    if (item.noEffects) {
      // Sound effects: straight to the speakers, no Equalizer.
      this.plainAudio ??= this.makeAudio(false);
      audio = this.use(this.plainAudio);
      this.effectsActive = false;
    } else {
      audio = this.use(this.getFxAudio());
      this.effectsActive = true;
      this.engine?.resume();
    }
    audio.src = item.url;
    // play() can fail (e.g. unreadable file). The "error" listener reports it.
    audio.play().catch(() => {});
  }

  /** Play if paused, pause if playing. */
  toggle(): void {
    if (!this.current || !this.audio) return;
    const audio = this.audio;
    if (!audio.paused) return audio.pause();
    // A live stream that was paused would carry on from where it stopped,
    // minutes behind. Reconnecting starts it again at "now".
    if (this.current.live || this.error) return this.playAt(this.index);
    this.engine?.resume();
    audio.play().catch(() => {});
  }

  /** Stop completely: let go of the item (and close the connection, for radio). */
  stop(): void {
    for (const audio of [this.fxAudio, this.plainAudio]) {
      if (!audio) continue;
      audio.pause();
      audio.removeAttribute("src");
      audio.load(); // makes the browser actually drop the old stream
    }
    this.queue = [];
    this.unshuffled = null;
    this.index = -1;
    this.playing = false;
    this.buffering = false;
    this.error = null;
    this.currentTime = 0;
    this.duration = 0;
    this.effectsActive = true;
  }

  /** Go to the next item. At the end of the queue, stop (or start over, with Loop on). */
  next(): void {
    if (this.index + 1 < this.queue.length) return this.playAt(this.index + 1);
    if (this.playlistMode && this.loop !== "off" && this.queue.length > 0) {
      // Loop: back to the first song. When shuffled, mix the list up again
      // so the next round is in a new order.
      if (this.shuffle) this.queue = shuffled(this.queue);
      return this.playAt(0);
    }
    this.audio?.pause();
  }

  /** Like most players: restart the song if you're more than 3s in, otherwise go back one. */
  previous(): void {
    if (this.currentTime > 3 || this.index === 0) this.seek(0);
    else this.playAt(this.index - 1);
  }

  /** Jump to a time (seconds) in the current item. */
  seek(seconds: number): void {
    if (this.audio) this.audio.currentTime = seconds;
    this.currentTime = seconds;
  }

  setVolume(value: number): void {
    this.volume = value;
    this.engine?.setVolume(value);
    if (this.plainAudio) this.plainAudio.volume = value;
    // Without an engine (Web Audio failed), the effects element does its own volume.
    if (this.fxAudio && !this.engine) this.fxAudio.volume = value;
  }

  /** Called by the Equalizer whenever a knob or preset changes. */
  setEffects(settings: EqSettings): void {
    this.effects = settings;
    this.engine?.apply(settings);
  }
}

// One shared player for the whole app.
export const player = new Player();

/** Turns 125 (seconds) into "2:05". Handy for any page that shows times. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
