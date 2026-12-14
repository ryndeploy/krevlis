"""
David Lowell's phone lines (placeholder TTS, edge-tts). Run from the repo root:
  python tools/voice_david.py
Files: src/assets/voice/david_NN.mp3, wired in src/chapters/ch01/data.ts (voice: DAVID_NN); the game puts them
through the phone band (systems/audio.ts voiceClip).

Voice: en-US-EricNeural, a little slow (-10%) and low (-3Hz): a forensic pathologist at five in the morning, calm and
steady, weight in the even pace rather than in pauses. Tried and dropped on 2026-12-14: Andrew (fine, given to Aaron),
Guy (high and flat), Roger (grave but jumpy: wide pitch swings, and the '...' pauses broke the rhythm). The words are
the subtitle's, plain punctuation only. Quiet (VOLUME: about -28 LUFS like the other voices, peaks near -10 dBFS).
"""
import asyncio

import edge_tts

VOLUME = '-50%'

LINES = {
    'david_01': "Aaron, it's me. Got your photos.",
    'david_02': 'The scar. Left eyebrow, the length, the angle. Same place as yours.',
    'david_03': "I ran the records, just in case. No blood relation. On paper, you're strangers.",
    'david_04': "They said there's a recorder in the bedroom. Check that too.",
}


async def main() -> None:
    for name, text in LINES.items():
        await edge_tts.Communicate(text, 'en-US-EricNeural', rate='-10%', pitch='-3Hz', volume=VOLUME).save(f'src/assets/voice/{name}.mp3')
        print(name)


asyncio.run(main())
