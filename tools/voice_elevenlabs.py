"""
All voiced lines of CH.01 (ElevenLabs, eleven_v3, paid Starter plan: commercial use allowed). Run from the repo root.

  python tools/voice_elevenlabs.py generate <raw_dir>   # needs ELEVENLABS_API_KEY; writes <raw_dir>/<name>.mp3
  python tools/voice_elevenlabs.py process  <raw_dir>   # levels <raw_dir>/<name>.mp3 into src/assets/voice/<name>.mp3
  python tools/voice_elevenlabs.py tape     <raw_dir>   # <raw_dir>/tape_01.mp3 -> src/assets/voice/tape_01.mp3 (needs numpy)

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
# The cassette on the bedside table (E-09): Aaron's voice, played off a cheap portable recorder. The take is clean;
# `tape` gives it the recorder (band, wow and flutter, a driven preamp) and the crackle, baked into the file so it
# sounds the same in the opening and in the flat. The bed under it (clunks, hiss) stays in systems/audio.ts.
TAPE = {'tape_01': ('aaron', "[nervous] [quietly] …I didn't see anyone that day. [pause] [flatly] No one.")}
TAPE_LUFS = -29.0
OUT = Path('src/assets/voice')


def generate(raw: Path) -> None:
    key = os.environ['ELEVENLABS_API_KEY']
    raw.mkdir(parents=True, exist_ok=True)
    for name, text in [*LINES.items(), *((n, txt) for n, (_, txt) in TAPE.items())]:
        voice = VOICES[TAPE[name][0] if name in TAPE else name.split('_')[0]][0]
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


def tape(raw: Path, seed: int = 14) -> None:
    import numpy as np
    sr = 44100
    for name in TAPE:
        src, dst = raw / f'{name}.mp3', OUT / f'{name}.mp3'
        # the recorder: a small mono speaker band, slow wow and fast flutter, a preamp driven into soft clipping
        fx = ('highpass=f=280,lowpass=f=3600,vibrato=f=0.7:d=0.12,vibrato=f=6.5:d=0.05,'
              'volume=8dB,asoftclip=type=tanh,lowpass=f=4200')
        pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(src), '-af', fx, '-ac', '1', '-ar', str(sr),
                              '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        d = np.frombuffer(pcm, np.float32).copy()
        rng = np.random.default_rng(seed)
        pk = float(np.abs(d).max())
        on = np.where(np.abs(d) > pk * 0.03)[0]
        a, b = int(on[0]), int(on[-1])  # first and last word
        # the longest quiet stretch between them: the pause before "No one."
        env = np.convolve(np.abs(d), np.ones(441) / 441, 'same')
        quiet = env[a:b] < pk * 0.02
        runs, start = [], None
        for i, q in enumerate(quiet):
            if q and start is None:
                start = i
            elif not q and start is not None:
                runs.append((start, i)); start = None
        g0, g1 = max(runs, key=lambda r: r[1] - r[0]) if runs else (0, 0)
        g0, g1 = a + g0, a + g1

        def burst(at: int, n: int, level: float) -> None:  # 지지직: band-limited static that crackles as it goes
            n = min(n, len(d) - at)
            noise = rng.standard_normal(n)
            noise = np.convolve(noise, [1, -0.6], 'same')  # thinner, like oxide noise
            crackle = (rng.random(n) < 0.02) * rng.uniform(2, 5, n)
            shape = np.sin(np.linspace(0, np.pi, n)) ** 0.5 * (0.5 + 0.5 * rng.random(n).cumsum() % 1)
            d[at:at + n] += (noise * 0.25 + crackle * np.sign(rng.standard_normal(n))) * shape * pk * level

        # sparse pops all through the speech, ~9 a second, 1-3 ms each
        for at in rng.integers(a, b, int((b - a) / sr * 9)):
            n = int(rng.integers(40, 130))
            n = min(n, len(d) - at)
            d[at:at + n] += rng.uniform(-1, 1) * pk * rng.uniform(0.08, 0.3) * np.exp(-np.arange(n) / (n / 4))
        # static: once in the pause, once under the first sentence, once just before the end
        if g1 - g0 > sr // 2:
            burst(g0 + (g1 - g0) // 3, int(sr * 0.32), 0.22)
        burst(a + int((g0 - a) * 0.55), int(sr * 0.14), 0.16)
        burst(max(a, b - int(sr * 0.45)), int(sr * 0.12), 0.14)
        # two dropouts, the tape lifting off the head for a moment (-10 dB, 50-80 ms, soft edges)
        for at in rng.integers(a, b, 2):
            n = int(rng.integers(int(sr * 0.05), int(sr * 0.08)))
            n = min(n, len(d) - at)
            d[at:at + n] *= 1 - 0.68 * np.sin(np.linspace(0, np.pi, n))
        tmp = raw / f'{name}.fx.wav'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', str(tmp)],
                       input=d.astype(np.float32).tobytes(), check=True)
        lufs, _ = loudness(tmp)
        fx = (f'volume={TAPE_LUFS - lufs:.2f}dB,afade=t=in:d=0.01,areverse,afade=t=in:d=0.015,areverse,'
              'apad=pad_dur=0.3')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(tmp), '-af', fx, '-ac', '1', '-ar', '44100',
                        '-b:a', '96k', str(dst)], check=True)
        tmp.unlink()
        print(name, '%.1f LUFS -> %.1f LUFS, peak %.1f dBFS, pause %.2f-%.2f s' % (lufs, *loudness(dst), g0 / sr, g1 / sr))


if __name__ == '__main__':
    {'generate': generate, 'process': process, 'tape': tape}[sys.argv[1]](Path(sys.argv[2]))
