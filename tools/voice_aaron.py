"""
Aaron's spoken lines (placeholder TTS, edge-tts). Run from the repo root:
  python tools/voice_aaron.py
Only what Aaron says out loud is voiced (to David on the phone, to Ellis on the radio, to Noah in the room); his
thoughts and what he notices stay silent text. Each file is src/assets/voice/aaron_NN.mp3, wired by hand in
src/chapters/ch01/data.ts (voice: AARON_NN).

Voice: en-US-AndrewNeural (swapped with David's on 2026-12-14), low (-8Hz), a little slow (-8%), quiet (-66%: peaks near -14 dBFS, under David and Noah).
SAY is what the voice is given when the subtitle's words alone come out flat: same words, with the pauses that
carry the feeling.
"""
import asyncio

import edge_tts

LINES = {
    'aaron_01': "What've you got?",
    'aaron_02': 'Coincidence.',
    'aaron_03': "Then it's nothing. Anything else?",
    'aaron_04': "I'll check it. I'll call you back.",
    'aaron_05': "Then it's nothing. Thanks, David.",
    'aaron_06': "I'm here. Going in.",
    'aaron_07': 'Copy.',
    'aaron_08': 'Will do.',
    'aaron_09': 'Just once?',
    'aaron_10': 'Thanks, Ellis.',
    'aaron_11': 'Noah? When did you get here?',
    'aaron_12': '…Yeah. All right.',
}
SAY = {
    'aaron_02': 'Coincidence...',
    'aaron_03': "Then it's nothing... Anything else?",
    'aaron_11': 'Noah...? When did you... get here?',
    'aaron_12': '... Yeah. ... All right.',
}


async def main() -> None:
    for name, text in LINES.items():
        said = SAY.get(name, text).replace('…', '... ')
        await edge_tts.Communicate(said, 'en-US-AndrewNeural', rate='-8%', pitch='-8Hz', volume='-66%').save(f'src/assets/voice/{name}.mp3')
        print(name)


asyncio.run(main())
