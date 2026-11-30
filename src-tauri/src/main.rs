// This is the very first code that runs when you launch the app.
// All it does is hand off to `run()` in lib.rs, where the real setup lives.
// (Tauri splits it this way so the same code can also be built for mobile.)

// Prevents an extra black console window from opening on Windows in release builds. DO NOT REMOVE!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    rustic_radio_lib::run()
}
