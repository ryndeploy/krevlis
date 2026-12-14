"""
Aaron's voice lines (placeholder TTS, edge-tts). Run from the repo root:
  python tools/voice_aaron.py
Add a line to T when Aaron gets a new line; file names come from the English text (same rule as voiceSlug in
src/game/voices.ts). Lines he says out loud go in SPOKEN; the rest are thoughts, made quieter still.
"""
import asyncio, json, re, edge_tts
T=["…Not a single light on.","…The air is cold. The windows are shut.","For a second it was my face.","No. I'm tired. It's the light.","Coincidence.","…That sounds like me.","No. I never said that. Someone cut this together.","…Something in the bathroom.","Noah? When did you get here?","Noah's right. It's edited. I'll look again tomorrow.","…Who is that meant for?","2021. Five years ago.","4:12. When the call came.","He called us. And never got a word out.","Only the middle face. Whoever did this knew who it was.","He had company.","Chained from inside. Then nobody left.","Only below the knee.","Locked. Quiet inside.","Locked. A television murmurs very faintly behind it.","Locked. Three days of newspapers on the mat.","I'm not done with the scene yet.","Latched from inside. Three floors up, nothing to stand on outside.","Old condensation drying on the glass. Only me in it.","Off, not even the standby light. No dust on the screen — it was on until recently.","The light inside stays off. Still cool, though. Milk, eggs, half a cake. A birthday?","The clock is dark. The buttons do nothing.","The main breaker is down. The rest are up, and nothing in the flat has power.\nNot touching it until forensics are done.","Blood brushed low on the tiles. The drag marks on the floor reach the wall here.","A few round drops in front of the counter, fallen straight down. They do not join the drag marks in the living room.","Not slept in. The blanket is folded with corners.","Dry. A few drops near the drain.","Click. The ceiling light stays dark.","The switch flops over. The bedroom stays dark.","Click. The bathroom bulb is dead too.","A faint hum, for a moment, then nothing. No light.","…No power. The whole flat."]
def slug(t): return re.sub(r'^_|_$','',re.sub(r'[^a-z0-9]+','_',t.lower()))[:48]
SPOKEN={'Coincidence.','Noah? When did you get here?'}
# thoughts are not said out loud: about 6 dB under the lines Aaron speaks
def VOL(t): return '-66%' if t in SPOKEN else '-84%'
# how a line is said, where the subtitle text alone would come out flat (same words, more feeling)
SAY={'Noah? When did you get here?':'Noah...? When did you... get here?'}
def speak(t):
    if t in SAY: return SAY[t]
    t=t.replace('…','... ').replace('\n',' ').replace(' — ','. ').strip()
    t=t.replace('2021.','Twenty twenty-one.').replace('4:12.','Four twelve.')
    return t
async def main():
    for t in T:
        await edge_tts.Communicate(speak(t),'en-US-GuyNeural',rate='-8%',pitch='-14Hz',volume=VOL(t)).save(f'src/assets/voice/aaron/{slug(t)}.mp3')
asyncio.run(main()); print(len(T))
