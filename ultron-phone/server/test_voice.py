"""Tests for ultron_voice.py. Needs numpy; the real-voice test also needs kokoro-onnx
and the model files in server/models (setup.ps1 installs both)."""
import io
import os
import sys
import tempfile
import types
import unittest
import wave
from pathlib import Path

try:
    import numpy as np
    import ultron_voice as uv
except ImportError:  # pragma: no cover
    np = uv = None

HERE = Path(__file__).resolve().parent
SR = 24000


def tone(freq, seconds=2.0, amp=0.5):
    t = np.arange(int(SR * seconds)) / SR
    return amp * np.sin(2 * np.pi * freq * t)


def peak_freq(x):
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
    return np.fft.rfftfreq(len(x), 1 / SR)[np.argmax(spec)]


MISSING = object()


def restore_modules(saved):
    for k, v in saved.items():
        if v is MISSING:
            sys.modules.pop(k, None)
        else:
            sys.modules[k] = v


def read_wav(b):
    with wave.open(io.BytesIO(b)) as w:
        return w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32767


@unittest.skipIf(np is None, "numpy is not installed")
class EffectTest(unittest.TestCase):
    def test_pitch_shift_two_semitones_down_same_length(self):
        for f in (100, 150, 200):
            x = tone(f)
            y = uv.pitch_shift(x, SR, -2.0)
            self.assertEqual(len(y), len(x))
            self.assertAlmostEqual(peak_freq(y), f * 2 ** (-2 / 12), delta=1.0)
            mid = y[SR // 2: -SR // 2]
            self.assertAlmostEqual(np.sqrt(np.mean(mid ** 2)), np.sqrt(np.mean(x ** 2)), delta=0.03)
            # no clicks: the steepest step is no steeper than the shifted sine itself
            ideal = 2 * np.pi * f * 2 ** (-2 / 12) / SR * 0.5
            self.assertLess(np.max(np.abs(np.diff(mid))), ideal * 1.2)

    def test_robot_echo_is_ffmpeg_aecho(self):
        x = np.zeros(1000)
        x[0] = 1.0
        y = uv.robot_echo(x.copy(), SR)
        d = int(round(SR * 0.006))
        self.assertAlmostEqual(y[0], 0.8 * 0.88)
        self.assertAlmostEqual(y[d], 0.4 * 0.88)
        self.assertEqual(np.count_nonzero(y), 2)

    def test_bass_peak_shape(self):
        def gain(f):
            x = tone(f, 1.0, 0.1)
            y = uv.bass_peak(x, SR)
            return 20 * np.log10(np.sqrt(np.mean(y[2000:-2000] ** 2)) / np.sqrt(np.mean(x[2000:-2000] ** 2)))
        self.assertAlmostEqual(gain(120), 6.0, delta=0.3)
        self.assertLess(abs(gain(1000)), 0.1)

    def test_effect_level_and_length(self):
        x = tone(110, 1.5) * np.linspace(0, 1, int(SR * 1.5))
        y = uv.ultron_effect(x, SR)
        self.assertEqual(len(y), len(x))
        self.assertAlmostEqual(np.max(np.abs(y)), 10 ** (-1 / 20), places=6)
        self.assertFalse(np.isnan(y).any())
        self.assertEqual(len(uv.ultron_effect(np.zeros(0), SR)), 0)
        self.assertFalse(np.isnan(uv.ultron_effect(np.zeros(100), SR)).any())

    def test_big_effect_deeper_same_length_level(self):
        x = tone(200, 1.0)
        y = uv.ultron_effect(x, SR, big=True)
        self.assertEqual(len(y), len(x))
        self.assertAlmostEqual(np.max(np.abs(y)), 10 ** (-1 / 20), places=6)
        self.assertAlmostEqual(peak_freq(y[SR // 10:]), 200 * 2 ** (-1.5 / 12), delta=2.0)  # 1.5 semitones lower

    def test_shelf_cuts_breathy_top_only(self):
        def gain(f):
            x = tone(f, 0.5)
            return 20 * np.log10(np.std(uv.shelf(x, SR, -4.0, 5000.0)) / np.std(x))
        self.assertAlmostEqual(gain(500), 0.0, delta=0.1)
        self.assertAlmostEqual(gain(10000), -4.0, delta=0.4)

    def test_room_is_short_early_reflections(self):
        x = np.zeros(SR // 2)
        x[0] = 1.0
        y = uv.room(x, SR)
        self.assertLess(np.max(np.abs(y[:int(0.010 * SR)])), 1e-3)   # nothing before the first reflection
        self.assertGreater(np.max(np.abs(y[int(0.010 * SR):int(0.06 * SR)])), 0.05)
        self.assertLess(np.max(np.abs(y[int(0.09 * SR):])), 1e-2)    # no long tail, so no echo

    def test_wav_bytes(self):
        sr, a = read_wav(uv.wav_bytes(np.array([0.0, 0.5, -2.0]), SR))
        self.assertEqual(sr, SR)
        self.assertEqual(len(a), 3)
        self.assertAlmostEqual(a[2], -1.0, places=3)  # clipped, not wrapped

    def test_clean_text(self):
        self.assertEqual(uv.clean_text("**Done.** See https://x.y/z for `it`."), "Done. See a link for it .")


@unittest.skipIf(np is None, "numpy is not installed")
class VoiceWithFakeKokoroTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        calls = self.calls

        class FakeKokoro:
            def __init__(self, model, voices):
                calls.append(("load", Path(model).name, Path(voices).name))

            def get_voice_style(self, name):
                return np.full((2, 2), {"am_michael": 1.0, "am_onyx": 10.0}[name])

            def create(self, text, voice, speed, lang):
                calls.append(("create", text, voice.copy(), speed, lang))
                return tone(120, 0.5).astype(np.float32), SR

        self.mod = types.ModuleType("kokoro_onnx")
        self.mod.Kokoro = FakeKokoro
        self.saved = {k: sys.modules.get(k, MISSING) for k in ("kokoro_onnx", "pocket_tts")}
        sys.modules["kokoro_onnx"] = self.mod
        sys.modules["pocket_tts"] = None  # Pocket TTS not installed

    def tearDown(self):
        restore_modules(self.saved)

    def test_blend_speed_lang_and_single_load(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            v = uv.Voice(d)
            self.assertFalse(v.available())  # no model files yet
            for f in (uv.MODEL_FILE, uv.VOICES_FILE):
                (Path(d) / f).write_bytes(b"x")
            self.assertTrue(v.available())
            sr, a = read_wav(v.speak("Hello **Jan**", "3", 0.9))
            v.speak("Again", "4", 0.9)
        self.assertEqual(sr, SR)
        self.assertAlmostEqual(np.max(np.abs(a)), 10 ** (-1 / 20), places=3)
        loads = [c for c in self.calls if c[0] == "load"]
        self.assertEqual(loads, [("load", uv.MODEL_FILE, uv.VOICES_FILE)])  # loaded once
        create = [c for c in self.calls if c[0] == "create"]
        self.assertEqual(create[0][1], "Hello Jan")
        self.assertAlmostEqual(create[0][2][0, 0], 0.4 * 1.0 + 0.6 * 10.0)  # preset 3 = 40% michael, 60% onyx
        self.assertEqual((create[0][3], create[0][4]), (0.9, "en-us"))
        self.assertAlmostEqual(create[1][2][0, 0], 10.0)  # preset 4 = onyx


@unittest.skipUnless(np is not None and (HERE / "models" / "kokoro-v1.0.onnx").exists(), "Ultron voice not installed")
@unittest.skipIf(np is None, "numpy is not installed")
class VoiceWithFakePocketTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.cloning = True
        calls, test = self.calls, self

        class FakeAudio:
            def __init__(self, a):
                self.a = a

            def numpy(self):
                return self.a.astype(np.float32)

        class FakeModel:
            sample_rate = SR

            def __init__(self):
                self.has_voice_cloning = test.cloning

            def get_state_for_audio_prompt(self, src):
                calls.append(("state", Path(str(src)).name))
                if str(src).endswith(".wav") and not self.has_voice_cloning:
                    raise ValueError("We could not download the weights for the model with voice cloning")
                return {"src": Path(str(src)).name}

            def generate_audio(self, state, text):
                calls.append(("speak", state["src"], text))
                return FakeAudio(tone(110, 0.5))

        class TTSModel:
            @staticmethod
            def load_model():
                calls.append(("load",))
                return FakeModel()

        def export_model_state(state, dest):
            calls.append(("save", Path(dest).name))
            Path(dest).write_bytes(b"state")

        mod = types.ModuleType("pocket_tts")
        mod.TTSModel, mod.export_model_state = TTSModel, export_model_state
        self.saved = {k: sys.modules.get(k, MISSING) for k in ("kokoro_onnx", "pocket_tts")}
        sys.modules["pocket_tts"] = mod
        sys.modules["kokoro_onnx"] = None  # Kokoro not installed
        self.tmp = tempfile.TemporaryDirectory()
        self.voices = Path(self.tmp.name) / "voices"
        self.voices.mkdir()

    def tearDown(self):
        restore_modules(self.saved)
        self.tmp.cleanup()

    def voice(self):
        return uv.Voice(Path(self.tmp.name) / "models", self.voices)

    def test_stock_voice_needs_no_sign_in(self):
        self.cloning = False
        v = self.voice()
        self.assertTrue(v.available())
        self.assertEqual([vid for vid, _ in v.choices()], ["stock"])
        sr, a = read_wav(v.speak("Hello **Jan**"))
        self.assertEqual(sr, SR)
        self.assertEqual(len(a), int(SR * 0.5))
        self.assertAlmostEqual(np.max(np.abs(a)), 10 ** (-1 / 20), places=3)
        self.assertIn(("state", "paul"), self.calls)
        self.assertIn(("speak", "paul", "Hello Jan"), self.calls)

    def test_copying_needs_sign_in_but_a_saved_copy_does_not(self):
        self.cloning = False
        (self.voices / "designed.wav").write_bytes(b"RIFF")
        v = self.voice()
        self.assertEqual(v.best(), "designed")              # not known yet whether copying is unlocked
        with self.assertRaises(uv.VoiceError) as cm:
            v.speak("Hello", "designed")
        self.assertIn("Hugging Face", str(cm.exception))
        self.assertEqual([vid for vid, _ in v.choices()], ["stock"])   # now known: not offered
        saved = self.voices / "designed.safetensors"
        saved.write_bytes(b"state")
        os.utime(saved, (os.path.getmtime(self.voices / "designed.wav") + 1,) * 2)
        self.assertEqual(v.best(), "designed")
        v.speak("Hello", "designed")
        self.assertIn(("speak", "designed.safetensors", "Hello"), self.calls)

    def test_a_recording_is_copied_once_and_saved(self):
        (self.voices / "actor.wav").write_bytes(b"RIFF")
        v = self.voice()
        self.assertEqual(v.best(), "actor")                 # a voice actor beats the designed and stock voices
        v.speak("One", "actor")
        v.speak("Two", "actor")
        self.assertEqual([c for c in self.calls if c[0] == "state"], [("state", "actor.wav")])
        self.assertEqual([c for c in self.calls if c[0] in ("load", "save")], [("load",), ("save", "actor.safetensors")])
        os.utime(self.voices / "actor.safetensors", (os.path.getmtime(self.voices / "actor.wav") + 1,) * 2)
        self.voice().speak("Three", "actor")                # after a restart the saved copy is used
        self.assertEqual([c for c in self.calls if c[0] == "state"][-1], ("state", "actor.safetensors"))

    def test_nothing_installed(self):
        sys.modules["pocket_tts"] = None
        v = self.voice()
        self.assertFalse(v.available())
        self.assertEqual(v.choices(), [])


class RealVoiceTest(unittest.TestCase):
    def test_real_voice(self):
        try:
            import kokoro_onnx  # noqa: F401
        except ImportError:
            self.skipTest("kokoro-onnx is not installed")
        v = uv.Voice(HERE / "models")
        sr, a = read_wav(v.speak("Good evening. Ultron is online.", "3", 0.9))
        self.assertEqual(sr, 24000)
        self.assertGreater(len(a) / sr, 1.0)
        self.assertAlmostEqual(np.max(np.abs(a)), 10 ** (-1 / 20), places=2)

    def test_real_pocket_voice(self):
        if not uv._installed("pocket_tts"):
            self.skipTest("Pocket TTS is not installed")
        v = uv.Voice(HERE / "models", HERE / "voices")
        sr, a = read_wav(v.speak("Good evening. Ultron is online.", "stock"))
        self.assertEqual(sr, 24000)
        self.assertGreater(len(a) / sr, 1.0)
        self.assertAlmostEqual(np.max(np.abs(a)), 10 ** (-1 / 20), places=2)

    def test_shipped_ultron_voice(self):
        # voices/designed.safetensors ships with Ultron and is the voice every laptop starts with.
        self.assertTrue((HERE / "voices" / "designed.safetensors").is_file())
        if not uv._installed("pocket_tts"):
            self.skipTest("Pocket TTS is not installed")
        v = uv.Voice(HERE / "models", HERE / "voices")
        self.assertEqual(v.best(), "designed")
        sr, a = read_wav(v.speak("Good evening. Ultron is online."))
        self.assertEqual(sr, 24000)
        self.assertGreater(len(a) / sr, 1.0)
        self.assertAlmostEqual(np.max(np.abs(a)), 10 ** (-1 / 20), places=2)


if __name__ == "__main__":
    unittest.main()
