"""Ultron's spoken voice: a voice engine on the laptop's processor, then the published Ultron effect.

Engines (both run on the CPU, no graphics card needed):
- Pocket TTS (Kyutai; MIT code, CC-BY-4.0 weights; https://github.com/kyutai-labs/pocket-tts), about twice as
  fast as real time on two cores. It speaks with a stock voice, or with a voice copied from a recording in the
  voices folder. Copying needs Kyutai's voice-copying weights, unlocked by accepting their terms on Hugging Face
  (only copy a voice you have permission to use). Each copy is saved next to its recording as a .safetensors
  file, and from then on it works without the sign-in.
- Kokoro-82M (Apache-2.0) through kokoro-onnx (MIT): stock voices only. Used when Pocket TTS is not installed.
Nothing here is trained on, or copied from, a real person without their consent. The "designed" voice was made
from a written description with Qwen3-TTS VoiceDesign (Apache-2.0); see voices/README.txt.

Effect: the Film Learnin' "Ultron Voice Effect" recipe for Adobe Audition
(https://www.youtube.com/watch?v=lzo9VtK8sWY), three copies of the same voice:
  1. clean, raised 2 to 3 dB
  2. a robot layer, lowered 5.5 dB
  3. pitched down 2 semitones (splicing 47, overlapping 20%) with a bass boost, lowered 5.5 dB
then mixed down with one more bass boost. The "big" version first lowers the whole voice 1.5 semitones, then
trims breathy top end and adds a little dark room, so the voice sounds deeper and larger.

The recipe's robot layer is Audition's "Robot" flanger preset, whose values Adobe does
not publish, so the robot layer is FFmpeg's documented metallic robot echo instead
(https://ffmpeg.org/ffmpeg-filters.html#aecho, aecho=0.8:0.88:6:0.4). It matches
FFmpeg's own output to within one 16-bit step (checked when this was written).

numpy only. The engines are imported only when a voice is first used.
"""
import importlib.util
import io
import sys
import threading
import wave
from pathlib import Path

import numpy as np

MODEL_FILE = "kokoro-v1.0.onnx"
VOICES_FILE = "voices-v1.0.bin"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
MODEL_SHA256 = {
    MODEL_FILE: "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5",
    VOICES_FILE: "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
}

# Stock Kokoro voices blended by weight. 1 is the clearest, 4 the deepest.
PRESETS = {
    "1": {"am_michael": 1.0},
    "2": {"am_michael": 0.6, "am_onyx": 0.4},
    "3": {"am_michael": 0.4, "am_onyx": 0.6},
    "4": {"am_onyx": 1.0},
}
DEFAULT_PRESET = "3"
KOKORO_LABELS = {"1": "Kokoro 1, clearest", "2": "Kokoro 2", "3": "Kokoro 3", "4": "Kokoro 4, deepest"}

# Pocket TTS voices, best first: id -> (label, recording name in the voices folder or None, big effect, depth).
# The stock voice is Kyutai's catalogue voice "paul": the VCTK corpus, speaker p259 (CC-BY-4.0). It already
# speaks at about 110 Hz, the pitch Jan chose for Ultron, so it needs no extra depth.
POCKET_STOCK = "paul"
POCKET_VOICES = {
    "actor": ("Voice actor", "actor", False, 0.0),
    "designed": ("Ultron", "designed", True, -1.0),   # lands on the 112 Hz Jan chose for voice G
    "stock": ("Backup voice", None, True, 0.0),
}
NEEDS_SIGN_IN = "Copying this voice needs the free Hugging Face sign-in in START-HERE Part 9"


def _installed(name):
    """True when the module can be imported, without importing it."""
    if name in sys.modules:
        return sys.modules[name] is not None
    try:
        return importlib.util.find_spec(name) is not None
    except (ImportError, ValueError):
        return False


class VoiceError(Exception):
    """A voice that cannot be used right now, with a message fit to show the owner."""


def db(gain_db):
    return 10 ** (gain_db / 20)


def robot_echo(x, sr, in_gain=0.8, out_gain=0.88, delay_ms=6.0, decay=0.4):
    """FFmpeg's aecho with one echo: out = (in * in_gain + in[n - delay] * decay) * out_gain."""
    d = int(round(sr * delay_ms / 1000))
    y = x * in_gain
    if 0 < d < len(x):
        y[d:] += x[:-d] * decay
    return y * out_gain


def _wsola(y, out_len, size, overlap, tol):
    """Waveform-similarity overlap-add (Verhelst and Roelands, 1993).

    Rebuilds y at out_len samples from chunks of `size` samples crossfaded over
    `overlap` samples. Each chunk may start up to `tol` samples early or late so that
    the splice lines up with the waveform, which avoids clicks and phase jumps."""
    hop = size - overlap
    win = np.ones(size)
    fade = (np.arange(overlap) + 0.5) / overlap
    win[:overlap] = fade
    win[-overlap:] = fade[::-1]
    pad = np.concatenate([np.zeros(tol), y, np.zeros(size + 2 * tol + hop)])
    out = np.zeros(out_len + size)
    ratio = (len(y) - size) / max(1, out_len - size)
    prev = None
    for k, o in enumerate(range(0, out_len, hop)):
        nominal = int(round(k * hop * ratio)) + tol
        if prev is None:
            best = nominal
        else:
            target = pad[prev + hop: prev + hop + overlap]  # how the last chunk would carry on
            lo = max(0, nominal - tol)
            region = pad[lo: nominal + tol + overlap]
            corr = np.correlate(region, target, "valid")
            energy = np.sqrt(np.convolve(region ** 2, np.ones(overlap), "valid")) + 1e-9
            best = lo + int(np.argmax(corr / energy))
        out[o:o + size] += pad[best:best + size] * win
        prev = best
    return out[:out_len]


def pitch_shift(x, sr, semitones=-2.0, splice_hz=47.0, overlap=0.20):
    """Pitch shifter like Audition's Pitch Shifter (Precision High, Splicing Frequency
    47, Overlapping 20%): resample to the new pitch, then splice back to the original
    length in waveform-aligned chunks of 1/splice_hz seconds."""
    n = len(x)
    if n < 4:
        return x.copy()
    r = 2 ** (semitones / 12)
    stretched = np.interp(np.arange(int(n / r)) * r, np.arange(n), x)
    size = int(round(sr / splice_hz))
    ov = max(8, int(round(size * overlap)))
    return _wsola(stretched, n, size, ov, tol=int(sr / 70))


def bass_peak(x, sr, gain_db=6.0, centre_hz=120.0, width_oct=0.6):
    """FFT filter with one broad peak in the bass (+6 dB at 120 Hz, nothing above 500 Hz)."""
    n = len(x)
    if n < 2:
        return x.copy()
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / sr)
    g = np.zeros_like(f)
    nz = f > 0
    g[nz] = gain_db * np.exp(-0.5 * (np.log2(f[nz] / centre_hz) / width_oct) ** 2)
    return np.fft.irfft(spec * db(g), n)


def shelf(x, sr, gain_db, corner_hz):
    """High shelf in the FFT domain: frequencies above corner_hz are raised or cut by gain_db.
    Cutting the top end takes the breathy, whispery hiss out of a voice."""
    n = len(x)
    if n == 0:
        return x
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / sr)
    w = 1.0 / (1.0 + np.exp(-(np.log2(np.maximum(f, 1.0)) - np.log2(corner_hz)) * 4.0))
    X *= 10 ** (gain_db * w / 20.0)
    return np.fft.irfft(X, n)


ROOM_TAPS = ((0.011, -3.0), (0.017, -5.0), (0.023, -6.0), (0.031, -8.0), (0.041, -10.0), (0.053, -12.0))


def room(x, sr):
    """Dark early reflections only (no long reverb tail): makes a voice sound large without echo."""
    y = np.zeros_like(x)
    for t, g in ROOM_TAPS:
        d = int(t * sr)
        if 0 < d < len(x):
            y[d:] += x[:-d] * db(g)
    return shelf(y, sr, -12.0, 2500.0)


def ultron_effect(x, sr, big=False, depth=None):
    """The recipe above. Returns float audio peaking at -1 dBFS.
    depth moves the whole voice by that many semitones first (negative is deeper and larger);
    it defaults to -1.5 for big and 0 otherwise. big=True also trims breathy top end and adds a
    little dark room, for a fuller, bigger Ultron."""
    x = np.asarray(x, dtype=np.float64)
    if len(x) == 0:
        return x
    if depth is None:
        depth = -1.5 if big else 0.0
    depth = float(min(3.0, max(-4.0, depth)))
    if abs(depth) > 0.05:
        x = pitch_shift(x, sr, depth)
    clean = x * db(2.5)
    robot = robot_echo(x.copy(), sr) * db(-5.5)
    low = bass_peak(pitch_shift(x, sr, -2.0), sr) * db(-5.5)
    mix = bass_peak(clean + robot + low, sr)
    if big:
        mix = shelf(mix, sr, -4.0, 5000.0)
        mix = mix + room(mix, sr) * db(-12.0)
    peak = np.max(np.abs(mix))
    return mix * (db(-1.0) / peak) if peak > 0 else mix


def wav_bytes(x, sr):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sr))
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return buf.getvalue()


def clean_text(text):
    """Make text safe to read aloud: no markdown symbols, no bare links."""
    import re
    t = re.sub(r"https?://\S+", "a link", text)
    t = re.sub(r"[*_`#>|~]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


class Voice:
    """Loads the engines once, on first use or from preload(), then speaks with the effect."""

    def __init__(self, models_dir, voices_dir=None):
        self.models_dir = Path(models_dir)
        self.voices_dir = Path(voices_dir) if voices_dir else self.models_dir.parent / "voices"
        self._kokoro = None
        self._pocket = None
        self._cloning = None      # unknown until Pocket TTS has loaded
        self._states = {}
        self._load_error = None
        self._lock = threading.Lock()

    # -- what is installed
    def files_present(self):
        return all((self.models_dir / f).is_file() for f in (MODEL_FILE, VOICES_FILE))

    def kokoro_ok(self):
        return self.files_present() and _installed("kokoro_onnx")

    @staticmethod
    def pocket_ok():
        return _installed("pocket_tts")

    def available(self):
        return self.kokoro_ok() or self.pocket_ok()

    def recording(self, name):
        """The saved copy (.safetensors) when it is up to date, else the recording (.wav), else None."""
        wav = self.voices_dir / (name + ".wav")
        saved = self.voices_dir / (name + ".safetensors")
        if saved.is_file() and (not wav.is_file() or saved.stat().st_mtime >= wav.stat().st_mtime):
            return saved
        return wav if wav.is_file() else None

    def choices(self):
        """[(id, label)] of the voices that can speak now, best first."""
        out = []
        if self.pocket_ok():
            for vid, (label, rec, _big, _depth) in POCKET_VOICES.items():
                if rec is None:
                    out.append((vid, label))
                    continue
                src = self.recording(rec)
                if src is not None and (src.suffix == ".safetensors" or self._cloning is not False):
                    out.append((vid, label))
        if self.kokoro_ok():
            out += list(KOKORO_LABELS.items())
        return out

    def best(self):
        ids = [vid for vid, _ in self.choices()]
        return ids[0] if ids else DEFAULT_PRESET

    # -- engines
    def _load(self):
        if self._kokoro is None:
            from kokoro_onnx import Kokoro
            self._kokoro = Kokoro(str(self.models_dir / MODEL_FILE), str(self.models_dir / VOICES_FILE))
        return self._kokoro

    def _load_pocket(self):
        if self._pocket is None:
            from pocket_tts import TTSModel
            self._pocket = TTSModel.load_model()
            self._cloning = bool(getattr(self._pocket, "has_voice_cloning", False))
        return self._pocket

    def _pocket_state(self, vid):
        if vid in self._states:
            return self._states[vid]
        m = self._load_pocket()
        label, rec, _big, _depth = POCKET_VOICES[vid]
        if rec is None:
            state = m.get_state_for_audio_prompt(POCKET_STOCK)
        else:
            src = self.recording(rec)
            if src is None:
                raise VoiceError("The %s recording is not in the voices folder" % label)
            if src.suffix == ".wav" and not self._cloning:
                raise VoiceError(NEEDS_SIGN_IN)
            state = m.get_state_for_audio_prompt(str(src))
            if src.suffix == ".wav":
                try:  # save the copy so it loads fast, and without the sign-in, next time
                    from pocket_tts import export_model_state
                    export_model_state(state, src.with_suffix(".safetensors"))
                except Exception:
                    pass
        self._states[vid] = state
        return state

    def preload(self):
        """Load the engines and the best voice now, so the first reply is quick."""
        with self._lock:
            try:
                if self.pocket_ok():
                    self._load_pocket()
                    best = self.best()
                    if best in POCKET_VOICES:
                        self._pocket_state(best)
                elif self.kokoro_ok():
                    self._load()
                return True
            except Exception as e:  # reported on the first request
                self._load_error = e
                return False

    def speak(self, text, preset=None, speed=0.9, effect=True, pitch=0.0):
        """Returns WAV bytes. Raises VoiceError for a voice that cannot be used, or the engine's own error.
        pitch: semitones added to the voice's own depth (the owner's "a bit higher" or "a bit lower")."""
        vid = str(preset) if preset else self.best()
        text = clean_text(text) or "..."
        if vid in POCKET_VOICES:
            if not self.pocket_ok():
                raise VoiceError("The Pocket TTS voice engine is not installed")
            with self._lock:
                m = self._load_pocket()
                state = self._pocket_state(vid)
                audio = m.generate_audio(state, text)
                sr = m.sample_rate
            audio = audio.numpy() if hasattr(audio, "numpy") else audio
            big, depth = POCKET_VOICES[vid][2], POCKET_VOICES[vid][3]
        else:
            mix = PRESETS.get(vid, PRESETS[DEFAULT_PRESET])
            with self._lock:
                k = self._load()
                style = sum(w * k.get_voice_style(name) for name, w in mix.items())
                audio, sr = k.create(text, voice=style, speed=float(speed), lang="en-us")
            big, depth = False, 0.0
        audio = np.asarray(audio, dtype=np.float64).reshape(-1)
        if effect:
            audio = ultron_effect(audio, sr, big=big, depth=depth + float(pitch or 0.0))
        else:
            peak = np.max(np.abs(audio)) if len(audio) else 0
            audio = audio * (db(-1.0) / peak) if peak > 0 else audio
        return wav_bytes(audio, sr)
