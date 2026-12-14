"""
David Lowell's phone lines (placeholder TTS, edge-tts). Run from the repo root:
  python tools/voice_david.py
Files: src/assets/voice/david_NN.mp3, wired in src/chapters/ch01/data.ts (voice: DAVID_NN); the game puts them
through the phone band (systems/audio.ts voiceClip).

Voice: en-US-GuyNeural (swapped with Aaron's on 2026-12-14), a little slow (-8%) and low (-3Hz), quiet (-62%: Guy runs hotter than Andrew;
peaks near -10 dBFS, never full scale).
"""
import asyncio

import edge_tts

LINES = {
    'david_01': "Aaron, it's me. Got your photos.",
    'david_02': 'The scar. Left eyebrow, the length, the angle... same place as yours.',
    'david_03': "I ran the records, just in case. No blood relation. On paper, you're strangers.",
    'david_04': "They said there's a recorder in the bedroom. Check that too.",
}


async def main() -> None:
    for name, text in LINES.items():
        await edge_tts.Communicate(text, 'en-US-GuyNeural', rate='-8%', pitch='-3Hz', volume='-62%').save(f'src/assets/voice/{name}.mp3')
        print(name)


asyncio.run(main())
