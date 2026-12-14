"""
David Lowell's phone lines (placeholder TTS, edge-tts). Run from the repo root:
  python tools/voice_david.py
Files: src/assets/voice/david_NN.mp3, wired in src/chapters/ch01/data.ts (voice: DAVID_NN); the game puts them
through the phone band (systems/audio.ts voiceClip).

Voice: en-US-RogerNeural (2026-12-14: Guy came out flat and high), a little slow (-6%), low (-2Hz): a grave, older
voice that still moves. Pauses (...) carry the weight; the words are the subtitle's. Quiet (VOLUME: about -28 LUFS
like the other voices, peaks near -10 dBFS, never full scale).
"""
import asyncio

import edge_tts

VOLUME = '-50%'

LINES = {
    'david_01': "Aaron... It's me. Got your photos.",
    'david_02': 'The scar... Left eyebrow. The length, the angle... same place as yours.',
    'david_03': "I ran the records. Just in case... No blood relation. On paper, you're strangers.",
    'david_04': "They said there's a recorder in the bedroom... Check that too.",
}


async def main() -> None:
    for name, text in LINES.items():
        await edge_tts.Communicate(text, 'en-US-RogerNeural', rate='-6%', pitch='-2Hz', volume=VOLUME).save(f'src/assets/voice/{name}.mp3')
        print(name)


asyncio.run(main())
