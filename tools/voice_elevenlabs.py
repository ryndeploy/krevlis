"""
All voiced lines of CH.01 (ElevenLabs, eleven_v3, paid Starter plan: commercial use allowed). Run from the repo root.

  python tools/voice_elevenlabs.py generate <raw_dir>   # needs ELEVENLABS_API_KEY; writes <raw_dir>/<name>.mp3
  python tools/voice_elevenlabs.py process  <raw_dir>   # levels <raw_dir>/<name>.mp3 into src/assets/voice/<name>.mp3

The 2026-12-14 files were generated through the ElevenLabs MCP (same voices, model and prompts as below), then
leveled with `process`. Only lines made on a paid plan may ship: free-plan takes have no commercial licence.

Voices were picked by ear from A/B samples against the old edge-tts placeholders (which had the right tone but no
feeling): the tags in brackets carry the feeling and are not spoken. The words after the tags are the subtitle's,
unchanged (src/chapters/ch01/data.ts, `voice:` lines).

Loudness: each person keeps the level the mix was tuned on (systems/audio.ts voice groups): integrated LUFS per
person below, so a line is never louder than the edge-tts one it replaces. Peaks land well under -6 dBFS.
"""
import json, os, re, subprocess, sys, urllib.request
from pathlib import Path

MODEL = 'eleven_v3'
VOICES = {  # voice_id from the ElevenLabs voice library
    'david': ('DT7zBOa8kCzTWHNN60AC', 'Stray - Deep and Grounded'),  # phone; low, steady, ~90 Hz
    'aaron': ('f14l8F7DkFcg4k5lUY2f', 'Chad - Horror Narrator'),  # low, worn, a little rasp
    'noah': ('p4obTiHKLtDPScKL6P2f', 'Cole - Calm, conversational'),  # flat, close, ~100 Hz
    'ellis': ('c1uwEpPUcC16tq1udqxk', 'Harper Lawson'),  # radio; woman, matter-of-fact, ~200 Hz
}
LUFS = {'david': -27.0, 'aaron': -29.0, 'noah': -26.5, 'ellis': -25.7}

LINES = {
    'david_01': "[calm] Aaron, it's me. Got your photos.",
    'david_02': '[serious] The scar. Left eyebrow, the length, the angle… [hesitant] same place as yours.',
    'david_03': "[calm] I ran the records just in case. [reassuring] No blood relation. On paper you're strangers.",
    'david_04': "[matter of fact] They said there's a recorder in the bedroom. [serious] Check that too.",
    'aaron_01': "[tired] What've you got?",
    'aaron_02': '[flatly] [tired] Coincidence.',
    'aaron_03': "[dismissive] Then it's nothing. [tired] Anything else?",
    'aaron_04': "[tired] I'll check it. I'll call you back.",
    'aaron_05': "[quietly] Then it's nothing. [tired] Thanks, David.",
    'aaron_06': "[tired] I'm here. Going in.",
    'aaron_07': '[flatly] Copy.',
    'aaron_08': '[tired] Will do.',
    'aaron_09': '[cautiously] Just once?',
    'aaron_10': '[tired] Thanks, Ellis.',
    'aaron_11': '[surprised] [hesitant] Noah? When did you get here?',
    'aaron_12': '[exhausted] [hesitant] …Yeah. All right.',
    'noah_01': '[calmly] Aaron.',
    'noah_02': "[calmly] That's enough for tonight.",
    'noah_03': "[calmly] That tape isn't your voice. [softly] It only sounds like it.",
    'noah_04': "[firmly] It's been edited. [softly] Send it off. Go home.",
    'ellis_01': "[casually] Miller, you here? It's 307. Inside the tape.",
    'ellis_02': '[matter of fact] The chain was on from the inside, so we cut it. That is all we touched.',
    'ellis_03': "[matter of fact] I'm taking witnesses downstairs. Call me when you're done.",
    'ellis_04': '[matter of fact] Miller, 306 downstairs. [curious] The old lady heard a door upstairs shut once, around four.',
    'ellis_05': '[matter of fact] One bang. No footsteps. I will post the rest in the group chat.',
}
OUT = Path('src/assets/voice')


def generate(raw: Path) -> None:
    key = os.environ['ELEVENLABS_API_KEY']
    raw.mkdir(parents=True, exist_ok=True)
    for name, text in LINES.items():
        voice = VOICES[name.split('_')[0]][0]
        req = urllib.request.Request(
            f'https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128',
            data=json.dumps({'text': text, 'model_id': MODEL}).encode(),
            headers={'xi-api-key': key, 'Content-Type': 'application/json'})
        (raw / f'{name}.mp3').write_bytes(urllib.request.urlopen(req).read())
        print(name)


def loudness(path: Path) -> tuple[float, float]:
    err = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                         capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', err)[-1]), float(re.findall(r'Peak:\s+(-?[\d.inf]+) dBFS', err)[-1])


def process(raw: Path) -> None:
    for name in LINES:
        src = raw / f'{name}.mp3'
        lufs, _ = loudness(src)
        gain = LUFS[name.split('_')[0]] - lufs
        dst = OUT / f'{name}.mp3'
        # ElevenLabs takes often stop right on the last word: 10-15 ms fades so the cut never clicks, then 0.3 s of
        # silence so the game's voiceSpan (systems/audio.ts) finds where the voice really ends.
        fx = f'volume={gain:.2f}dB,afade=t=in:d=0.01,areverse,afade=t=in:d=0.015,areverse,apad=pad_dur=0.3'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-af', fx,
                        '-ac', '1', '-ar', '44100', '-b:a', '96k', str(dst)], check=True)
        print(name, '%.1f LUFS -> %.1f LUFS, peak %.1f dBFS' % (lufs, *loudness(dst)))


if __name__ == '__main__':
    {'generate': generate, 'process': process}[sys.argv[1]](Path(sys.argv[2]))
