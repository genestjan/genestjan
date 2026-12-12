ULTRON'S VOICES
===============

designed.safetensors
  Ultron's own voice ("Ultron" in the phone's Settings). Nobody recorded it:
  it is not a copy of any real person's voice.
  1. A voice was designed from a written description only, with Qwen3-TTS
     VoiceDesign (Qwen3-TTS-12Hz-1.7B-VoiceDesign, Apache-2.0). The
     description, word for word:
       "A powerful, commanding, deep male voice, warm and full-bodied, steady
       and strong, as if the speaker owns the room. Clear American diction.
       He speaks slowly with long dramatic pauses and takes a quiet breath
       before each important sentence, amused and dryly sarcastic, faintly
       menacing. No whisper and no breathiness."
     Jan picked it from the samples as "voice G".
  2. That sample was copied into Pocket TTS by Kyutai (MIT code, CC-BY-4.0
     model, https://github.com/kyutai-labs/pocket-tts) and saved here as a
     voice state. Saved like this, it works without Kyutai's voice-copying
     model, so the laptop needs no Hugging Face sign-in for it.
  Ultron lowers it by 1 semitone and adds the Ultron effect, which lands
  on the pitch Jan chose (about 112 Hz).

actor.wav and actor.safetensors (not included, never uploaded)
  Only with a voice actor's written permission: see VOICE-ACTOR-BRIEF.txt
  and START-HERE.txt Part 9. Both files stay on the laptop.

Never put a real person's voice here without their consent. Kyutai's terms
forbid it, and so does the law in many places.
