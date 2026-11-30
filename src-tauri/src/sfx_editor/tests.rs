// =====================================================================
//  tests.rs — automatic checks for the SFX Editor's file saving
// =====================================================================
//
// Run with:   cargo test    (inside the src-tauri folder)
//
// Most important: the editor must never overwrite your original sound.

use super::files;
use std::fs;

/// The smallest thing that passes our "is this a WAV?" check: RIFF + 40 zero bytes.
fn fake_wav() -> Vec<u8> {
    let mut bytes = b"RIFF".to_vec();
    bytes.extend([0u8; 40]);
    bytes
}

#[test]
fn an_edit_is_saved_as_a_new_wav_file() {
    let dir = tempfile::tempdir().unwrap();
    let original = dir.path().join("boom.wav");
    fs::write(&original, b"the original sound").unwrap();
    let edited = dir.path().join("boom (reverb).wav");

    files::save_wav(&edited, &fake_wav(), Some(&original)).unwrap();

    assert_eq!(fs::read(&edited).unwrap(), fake_wav());
    assert_eq!(fs::read(&original).unwrap(), b"the original sound"); // untouched
}

#[test]
fn the_original_file_can_never_be_overwritten() {
    let dir = tempfile::tempdir().unwrap();
    let original = dir.path().join("boom.wav");
    fs::write(&original, b"the original sound").unwrap();

    // Same path, and the same file written a different way.
    let sneaky = dir.path().join(".").join("boom.wav");
    for target in [&original, &sneaky] {
        let result = files::save_wav(target, &fake_wav(), Some(&original));
        assert!(result.is_err(), "should refuse {target:?}");
    }
    assert_eq!(fs::read(&original).unwrap(), b"the original sound");
}

#[test]
fn only_real_wav_files_are_written() {
    let dir = tempfile::tempdir().unwrap();
    // Wrong extension.
    assert!(files::save_wav(&dir.path().join("song.mp3"), &fake_wav(), None).is_err());
    // Right extension, but the bytes aren't a WAV.
    assert!(files::save_wav(&dir.path().join("x.wav"), b"hello", None).is_err());
    assert!(!dir.path().join("x.wav").exists());
    // Upper-case extension is fine.
    assert!(files::save_wav(&dir.path().join("LOUD.WAV"), &fake_wav(), None).is_ok());
}

#[test]
fn only_audio_files_can_be_opened() {
    let dir = tempfile::tempdir().unwrap();
    let text = dir.path().join("notes.txt");
    fs::write(&text, b"hi").unwrap();
    assert!(files::read_audio(&text).is_err());

    let wav = dir.path().join("a.wav");
    fs::write(&wav, fake_wav()).unwrap();
    assert_eq!(files::read_audio(&wav).unwrap(), fake_wav());
}

#[test]
fn file_paths_survive_the_trip_through_a_header() {
    // What JavaScript's encodeURIComponent("C:\\Sons\\Été 1.wav") produces.
    let encoded = "C%3A%5CSons%5C%C3%89t%C3%A9%201.wav";
    assert_eq!(files::percent_decode(encoded).unwrap(), "C:\\Sons\\Été 1.wav");
    assert_eq!(files::percent_decode("plain.wav").unwrap(), "plain.wav");
    assert!(files::percent_decode("broken%2").is_err());
    assert!(files::percent_decode("bad%ZZ").is_err());
}

/// Makes a real (silent) WAV file `seconds` long: 8000 samples a second,
/// one channel, 1 byte per sample, so it stays small even when long.
fn silent_wav(seconds: u32) -> Vec<u8> {
    let data_len = 8000 * seconds;
    let mut b = Vec::new();
    b.extend(b"RIFF");
    b.extend((36 + data_len).to_le_bytes());
    b.extend(b"WAVEfmt ");
    b.extend(16u32.to_le_bytes()); // size of the "fmt " part
    b.extend(1u16.to_le_bytes()); // 1 = plain PCM samples
    b.extend(1u16.to_le_bytes()); // channels
    b.extend(8000u32.to_le_bytes()); // samples per second
    b.extend(8000u32.to_le_bytes()); // bytes per second
    b.extend(1u16.to_le_bytes()); // bytes per sample frame
    b.extend(8u16.to_le_bytes()); // bits per sample
    b.extend(b"data");
    b.extend(data_len.to_le_bytes());
    b.extend(std::iter::repeat_n(128u8, data_len as usize)); // 128 = silence for 8-bit
    b
}

#[test]
fn short_sounds_open_but_very_long_ones_are_refused() {
    let dir = tempfile::tempdir().unwrap();
    let short = dir.path().join("short.wav");
    fs::write(&short, silent_wav(5)).unwrap();
    assert!(files::read_audio(&short).is_ok());

    // 11 minutes: over the limit, so it's refused before loading.
    let long = dir.path().join("long.wav");
    fs::write(&long, silent_wav(11 * 60)).unwrap();
    let err = files::read_audio(&long).unwrap_err();
    assert!(err.contains("too long"), "{err}");
}
