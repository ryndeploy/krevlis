"""
Ellis Morgan's radio lines (placeholder TTS, edge-tts). Run from the repo root:
  python tools/voice_ellis.py
Files: src/assets/voice/ellis_NN.mp3, wired in src/chapters/ch01/data.ts (voice: ELLIS_NN). The game puts them through
a light radio band (systems/audio.ts voiceClip, kind 'radio'): the words must stay clear, the radio is in the edges.

Voice: en-US-GuyNeural, a touch brisk (+4%): younger and brighter than David (Roger), so the two never sound alike
(Eric, first used, sat at David's pitch and was mistaken for him). Clear, matter-of-fact, a detective on a handset.
Quiet (about -28 LUFS like the other voices, peaks near -10 dBFS, never full scale). The words are the subtitle's.
"""
import asyncio

import edge_tts

LINES = {
    'ellis_01': "Miller, you here? It's 307. Inside the tape.",
    'ellis_02': 'The chain was on from the inside, so we cut it. That is all we touched.',
    'ellis_03': "I'm taking witnesses downstairs. Call me when you're done.",
    'ellis_04': 'Miller, 306 downstairs. The old lady heard a door upstairs shut once, around four.',
    'ellis_05': 'One bang. No footsteps. I will post the rest in the group chat.',
}


async def main() -> None:
    for name, text in LINES.items():
        await edge_tts.Communicate(text, 'en-US-GuyNeural', rate='+4%', pitch='+0Hz', volume='-50%').save(f'src/assets/voice/{name}.mp3')
        print(name)


asyncio.run(main())
