"""
All voiced lines of CH.01 (ElevenLabs, eleven_v3, paid Starter plan: commercial use allowed). Run from the repo root.

  python tools/voice_elevenlabs.py generate <raw_dir>   # needs ELEVENLABS_API_KEY; writes <raw_dir>/<name>.mp3
  python tools/voice_elevenlabs.py process  <raw_dir> [name ...]   # levels <raw_dir>/<name>.mp3 into src/assets/voice/<name>.mp3 (names: only those)
  python tools/voice_elevenlabs.py tape     <raw_dir>   # <raw_dir>/tape_01.mp3 -> src/assets/voice/tape_01.mp3 (needs numpy)
  python tools/voice_elevenlabs.py memo     <raw_dir>   # Nathan's voice memos: <raw_dir>/nathan_0N.mp3 -> src/assets/voice/ (numpy)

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
    # the victim, Nathan Cole: an American man in his early 40s, everyday tone. A tenor (~140 Hz) so he is never
    # mistaken for Noah (~103 Hz), David (~95 Hz) or Aaron (~67 Hz); picked over Chris (~101 Hz) on 2026-12-16
    'nathan': ('cjVigY5qzO86Huf0OWal', 'Eric - Smooth, Trustworthy'),
    # CH.01 longer version and CH.02 (2026-12-16). Picked by the median pitch of each voice's library preview, so no
    # new voice sits on an old one: Aaron ~67-89 Hz, David ~82-95, Noah ~103-116, Nathan ~141, Ellis ~193-225.
    # the guard: warm with a rasp. His preview read ~129 Hz but the real takes came out 97-123 Hz, on top of Noah, so
    # a +3.4 semitone lift made him sound jittery (user, 2026-12-16), so he keeps his own ~97-123 Hz, slowed 7% and
    # behind the glass; he never shares a scene with Noah
    'guard': ('IDnQ7bZayM4vuzVVjGRe', 'Christian - Calm Conversational Agent'),
    # the lobby guard since 2026-12-28 (a small old man, 룡 picked him out of three). Christian ('guard') is kept for
    # someone else: his files stay in src/assets/voice, unused by CHAPTER 01
    'booth': ('bRlp5mUWs01wX4H4oW4X', 'Frank Sullivan - Warm & Authentic'),
    'sergeant': ('cymHWdiF8WjUCg6vvFxx', 'Vane - Rugged and gravelly'),  # ~99 Hz but gravel, never Noah's smooth flat
    'helena': ('xlicDQTKpL4FQEp0IehJ', 'Autumn - Velvet Authority'),  # alto ~139 Hz, far under Ellis
    'maya': ('Gm4V1CcdBcNIc6ixcwHO', 'Clara - mid-to-late twenties'),  # 룡 2026-12-20 (was Elaris J0KADMibqki6Kui5EyUc, too young; maya_01/02)
    'dispatch': ('nT0iFgnNRhAZul92NzCs', 'Ben - Calm, Professional'),  # ~144 Hz, only ever on the radio
    'dennis': ('ddInHvnsYt4CIfy3fYLV', 'Jason'),  # the mill's night guard, warm and worn, ~119 Hz; picked by 룡 out of four, 2026-12-25
}
VOICES |= {  # on the phone, 2026-12-28, each picked by 룡 out of three
    'mother': ('5u41aNhyCU6hXOcjPPv0', 'Carol - Relatable, Real, Likeable Grandma'),  # Nathan's mother
    'chloe': ('cgSgspJ2msm6clMCkdW9', 'Jessica - Playful, Bright, Warm'),  # Aaron's sister
}
VOICES |= {  # the WEST TENEMENTS, each picked by 룡 out of three, 2027-01-02
    'peggy': ('InPfT8SCsBWmxrEUIkkQ', 'Ann Hawes'),  # 306; 74, husky and dry
    'walt': ('kSSJYNGo5Kev6qgwVloV', 'Mike'),  # the super; 56, short with people
}
LUFS = {'david': -27.0, 'aaron': -29.0, 'noah': -26.5, 'ellis': -25.7, 'nathan': -27.0,
        'guard': -27.0, 'booth': -27.0, 'sergeant': -26.5, 'helena': -26.0, 'maya': -26.5, 'dispatch': -25.7, 'dennis': -26.5,
        'mother': -27.0, 'chloe': -27.0, 'peggy': -26.5, 'walt': -26.5}
# Crying under her breath sits below her words; leveled like speech, one gasp jumped to -6 dBFS.
QUIETER = {'mother_06': 4.0, 'mother_09': 4.0}
HELD = {'mother', 'chloe'} | {f'aaron_{i}' for i in (*range(35, 44), 68, 81, 82, 105)} | {'maya_17'}  # peaks held at -10 dBFS
# Baked into the file before leveling. The guard talks through the booth's glass window: the top and bottom gone, a
# boxy middle and a very short slap off the glass.
ROOM_FX = {'guard': 'atempo=0.93,highpass=f=170,lowpass=f=2600,equalizer=f=950:t=q:w=1.2:g=4,aecho=0.85:0.5:7:0.22',
           'booth': 'highpass=f=150,lowpass=f=3000,equalizer=f=950:t=q:w=1.2:g=3,aecho=0.85:0.5:7:0.22'}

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
    # leaving the flat (the longer version, data.ts RADIO.report, 2026-12-16): Ellis calls first, then the report
    'ellis_06': "[casually] Miller. How's it up there? [concerned] You okay?",
    'aaron_13': "[tired] Yeah. I'm done up here.",
    'aaron_14': "[tired] I'll put it together and send you the rest of the records.",
    'ellis_07': "[matter of fact] I'm talking with David right now. Send it over, I'll pass it on.",
    # CH.01 longer version, the lobby (src/chapters/ch01/approachData.ts APPROACH_LINES)
    'booth_01': "[polite] [tired] You're all set. Your signature, please.",
    'booth_07': '[polite] [tired] Detective. Can I see your ID?',
    'booth_02': "[matter of fact] 307's on three. Only unit twelve and Detective Ellis have been up, and they came back down.",
    'booth_03': "[polite] With a witness. She'll radio you when you're up.",
    'booth_04': '[firmly] [polite] Detective — the log first.',
    'guard_01': "[polite] [tired] You're all set. Your signature, please.",  # 2026-12-22: after the ID check
    'guard_07': '[polite] [tired] Detective. Can I see your ID?',
    'guard_02': "[matter of fact] 307's on three. Only unit twelve and Detective Ellis have been up, and they came back down.",
    'aaron_15': "[tired] Where's Ellis?",
    'guard_03': "[polite] With a witness. She'll radio you when you're up.",
    'aaron_16': '[tired] Thanks.',  # also the station desk (LINES2.sergeant)
    'guard_04': '[firmly] [polite] Detective — the log first.',
    # CH.02 ACT 01 (src/chapters/ch02/data.ts LINES2); the silent '……' lines stay unvoiced
    'guard_05': '[polite] Detective. Need your out-time on the log.',
    'aaron_17': '[tired] Five-oh-six.',
    'guard_06': '[matter of fact] Thank you. Nobody goes up until CSU.',
    'ellis_08': '[casually] Miller. You were up there a while.',
    'aaron_18': "[tired] His place is dark. Main breaker's down.",
    'ellis_09': "[matter of fact] Super's on his way. Patrol holds the door till CSU gets here.",
    'ellis_10': '[concerned] You okay? You look like you saw something.',
    'aaron_19': "[tired] [flatly] Long night. That's all.",
    'ellis_11': "[casually] Yeah. Get in, I'll drive.",
    'aaron_20': '[quietly] The victim has a scar. Left eyebrow. Same as mine.',
    'ellis_12': '[hesitant] …Same side?',
    'aaron_21': '[quietly] Same side.',
    'ellis_13': '[serious] Then we let David tell us what it means. Get in.',
    'ellis_14': "[softly] …Okay. Car's open.",
    'dispatch_01': '[matter of fact] …Unit twelve, hold at West Tenements. CSU ETA oh-six-hundred.',
    'dispatch_02': '[flatly] …Copy. Twelve holding.',
    'ellis_15': '[curious] Dispatch says you sent a tape to the lab.',
    'aaron_22': "[tired] A voice. Could be anyone's.",
    'ellis_16': '[matter of fact] Maya will tell us whose.',
    'aaron_23': '[quietly] [hesitant] It sounds like me.',
    'ellis_17': '[serious] Then we get it checked first. By the book.',
    'aaron_24': "[tired] Haven't really listened to it.",
    'ellis_18': '[softly] Okay.',
    'aaron_25': '[tired] He called our desk at four-ten. Zero seconds.',
    'ellis_19': "[matter of fact] I'll pull the desk log.",
    'ellis_20': '[matter of fact] Ward wants a write-up before the briefing.',
    'aaron_26': "[tired] She'll have it.",
    'ellis_21': "[casually] Go on in. I'll grab coffee.",
    'sergeant_01': "[gruff] Miller. Ward's already in.",
    'sergeant_02': '[gruff] [warm, respectful] Detective Aaron Miller. Keep up the good work.',  # CH.02 front desk, 2026-12-24, take 2 of 2
    'helena_01': '[firmly] Nathan Cole, forty-one. Locked from inside, chain on. Talk to me.',
    'aaron_27': '[tired] [matter of fact] Blunt force, back of the head. A sentence on the wall. A tape.',
    'helena_02': '[matter of fact] Filed as a homicide. Good.',
    'helena_03': '[measured] Filed as an unattended death. We leave it there for now.',
    'helena_04': "[measured] Undetermined. For now, that's honest.",
    'helena_05': '[firmly] What we know, and what we only think we know. Separately.',
    'maya_01': '[confident] Tape and phone are mine. Give me the day.',
    'maya_02': "[matter of fact] Tape's mine. CSU brings me the rest.",
    'helena_06': '[firmly] Maya, the tape goes first.',
    'ellis_22': '[quietly] David should look at the scar again.',
    'helena_07': "[dryly] Your chain's filed under personal effects. We'll sort it at review.",
    'helena_08': "[dryly] A few things are in the wrong boxes. We'll sort it at review.",
    'helena_09': '[firmly] Ellis, the building and the super. Miller, his job, his life. Not a word to the press.',
    'helena_10': '[thoughtfully, under her breath] Hmm...',  # before the misfile line, asked for by 룡 2026-12-20, take 1
    'maya_03': '[confident, matter of fact] Tape and phone are mine. Give me the day.',  # new voice Elisabeth (vuw8rJElcMQRFPMdcL7R), 2026-12-20, take 1
    'maya_04': "[matter of fact] Tape's mine. CSU brings me the rest.",  # same
    'helena_11': '[measured, unhurried, letting each assignment land] Ellis... the building and the super. Miller... his job, his life. [firmly] Not a word to the press.',  # 2026-12-20 take 1, replaces helena_09 in ACT 01
    'maya_05': '[dry, a little tired, matter of fact] Tape and phone are mine. Give me the day.',  # Clara (Gm4V1CcdBcNIc6ixcwHO), 2026-12-20, approved by 룡
    'maya_06': "[dry, a little tired, matter of fact] Tape's mine. CSU brings me the rest.",  # same
    'aaron_28': '[tired] Got it.',
    'aaron_34': '[tired] Yeah, of course.',  # CH.01 lobby: handing the guard his ID (2026-12-22)
    'aaron_29': '[tired] Sure.',  # CH.01 lobby: answering the guard before he signs
    # CHAPTER 02 ACT 01 new script (src/chapters/ch02/act01/data.ts, 2026-12-19): take 1 of 2 via the
    # ElevenLabs MCP; approved by 룡 in the game, 2026-12-19
    'aaron_30': "[tired] Whole floor's dark. Breaker's down.",
    'ellis_23': '[concerned] You sounded off on the radio. You okay?',
    'aaron_31': "[quietly] Same side. [tired] David checked. We're not related.",
    'ellis_24': '[softly] …Okay. Get in.',
    'ellis_25': '[matter of fact] CSU logged a tape recorder from the room.',
    'aaron_32': "[tired] Just a voice. Could be anyone's.",
    'aaron_33': '[quietly] [hesitant] For a second it sounded like me.',
    'ellis_26': '[matter of fact] What you sent me is with David. Ward wants the full write-up before the briefing.',
    # CHAPTER 02 ACT 03, Dennis Holt (src/chapters/ch02/act03/data.ts, 2026-12-25): one take each via the ElevenLabs MCP
    'dennis_01': "[tired] [polite] Visitors start at eight. [surprised] Oh. A badge. [quietly] That's different.",
    'dennis_02': "[quietly] Homicide. [worried] [hesitant] …Tell me he's just hurt.",
    'dennis_03': "[stunned] [quietly] …I'm going to sit down with this coffee. That's not a standing-up kind of thing.",
    'dennis_04': "[softly] Three years. [sad, remembering] Sometimes we'd get breakfast at Ruby's after. He only ever ordered the eggs.",
    'dennis_05': "[tired] Roster's on the wall. Lockers are in the break building, across the yard. [apologetic] I can't leave the booth.",
    'dennis_06': "[tired] That was Ray's night. Ray Delgado. His kid had a fever, so Nathan took it.",
    'dennis_07': "[tired] Next Tuesday off. Don't know why. [softly] He hardly ever asked for anything, so nobody made a thing of it.",
    'dennis_08': "[matter of fact] Home. He's off today. [softly] With the kid, I'd guess.",
    'dennis_09': "[hesitant] Well, I was. [evasive, forced lightness] Mill's still here, isn't it?",
    'dennis_10': "[surprised] [quietly] …Days? [hurt] He never said a word to me.",
    'dennis_11': "[evasive] [tired] Four in the morning with frozen fingers, I can't read my own.",
    'dennis_12': "[tense] Detective. [quietly, holding it together] I found out this morning my friend is dead.",
    'dennis_13': "[tense] [nervous] It's what the roster says. [firmly] That's all I've got.",
    'dennis_14': "[softly] …Yeah. [sad] He was a good guy. [quietly] Write that part down.",
    'dennis_15': "[tired] Break building's across the yard. Lights should be on.",
    'dennis_16': "[coldly] [tired] Roster's on the wall, Detective.",
    'dennis_17': "[softly] [tired] Drive safe. Everybody's half asleep this time of day.",
    # The two phone calls (src/chapters/ch01/motherCall.ts, src/chapters/ch02/act03/data.ts), 2026-12-28: one take each
    # via the ElevenLabs MCP. mother_06 and 08-10 are only crying.
    'mother_01': '[warm, hopeful] Hello? …Nathan, is that you?',
    'mother_02': '[confused] The police. [worried] …Has something happened to my boy?',
    'mother_03': '[quietly, bracing] Just tell me.',
    'mother_04': '[stunned, voice breaking] …He said he was coming tonight.',
    'mother_05': "[trembling] I've already… [voice breaking] put the stew on…",
    'mother_06': '[holding back a sob] [shaky breath] …mm… [swallows a sob]',
    'mother_07': '[crying, voice breaking] …For my birthday.',
    'mother_08': '[sobbing loudly] …oh… [crying out loud] …ohh… [sobbing]',
    'mother_09': '[crying quietly] …mm… [sobbing] [shaky breath] [crying quietly]',
    'mother_10': '[crying] …oh… [sobbing] [long shaky breath] [crying softly] …mm… [sobbing softly]',
    'chloe_01': '[cheerful, teasing] Aaron! You were up all night again.',
    'chloe_02': '[fondly] Your voice gives you away. [casually] Dad says come for dinner this week.',
    'chloe_03': "[delighted] For real? [playful] I'm telling Dad. No take-backs!",
    'chloe_04': "[mock sulking] Fine. [playful] Then I'm packing a lunch and storming your office.",
    'chloe_05': '[concerned] …Aaron? [softly, worried] Is something wrong?',
    'chloe_06': '[puzzled, laughs softly] Where did that come from? [warmly] Okay. You eat something too.',
    'aaron_35': "[quietly] [serious] This is Detective Aaron Miller, Gravehill Police. [hesitant] You're Nathan's mother.",
    'aaron_36': "[quietly] An officer is on the way to you. [softly] I didn't want you to hear this alone.",
    'aaron_37': "[quietly] [somber] Nathan was found dead early this morning. [softly] I'm sorry.",
    'aaron_38': "[softly] [hesitant] He'd bought a cake. [quietly] It's still in its box.",
    'aaron_39': "[quietly] [serious] I'll find out who did this.",
    'aaron_40': '[tired] [softly] …How did you know?',
    'aaron_41': "[tired] [warmly] I'll come.",
    'aaron_42': "[tired] [apologetic] I don't think I can this week.",
    'aaron_43': '[quietly] Chloe. [serious] …Lock your door when you get home.',
    # CHAPTER 02 ACT 02-06, every line of theirs that had none (2027-01-01): one take each via the ElevenLabs MCP.
    # ellis_47 replaces ellis_04 (306 is on the same floor as 307, not downstairs)
    'aaron_44': '[tired] How long?',
    'aaron_45': "[quietly] I think it's a list.",
    'aaron_46': '[tired] Anything under the nails?',
    'aaron_47': "[tired] Yes, ma'am.",
    'aaron_48': "[tired] [matter of fact] Aaron Miller, Homicide. I'm here about Nathan Cole.",
    'aaron_49': "[quietly] [somber] He was found dead early this morning. I'm sorry.",
    'aaron_50': '[quietly] Did you work together long?',
    'aaron_51': '[matter of fact] I need to see his shifts and his locker.',
    'aaron_52': '[quietly] [surprised] Noah. How did you get out here?',
    'aaron_53': "[tired] [flatly] I'm working.",
    'aaron_54': '[tired] [quietly] So how do I ask him?',
    'aaron_55': '[matter of fact] The roster has Nathan down for the night of the 13th.',
    'aaron_56': '[quietly] And what did Nathan want in return?',
    'aaron_57': "[matter of fact] Where's Ray now?",
    'aaron_58': '[calmly] [serious] But Nathan was home last night. So who was on here?',
    'aaron_59': '[matter of fact] There were shift change requests in his locker. He wanted days.',
    'aaron_60': '[calmly] Some lines in the log are in a different hand.',
    'aaron_61': "[firmly] That's not an answer. Who was in Nathan's place?",
    'aaron_62': "[tired] [softly] Let's leave it there. If anything comes back to you, call me.",
    'aaron_63': "[tired] [polite] Police, ma'am. Detective Aaron Miller.",
    'aaron_64': '[matter of fact] You heard a door shut around four.',
    'aaron_65': '[quietly] And after that?',
    'aaron_66': '[quietly] What was Nathan Cole like?',
    'aaron_67': '[calmly] Did anyone come to see him?',
    'aaron_68': '[softly] [serious] I need to know why he died.',
    'aaron_69': '[quietly] Did you see a face?',
    'aaron_70': '[tired] Aaron Miller. Tell me too.',
    'aaron_71': '[matter of fact] I hear you have keys to every unit.',
    'aaron_72': '[matter of fact] Is this room always open?',
    'aaron_73': '[flatly] Show me the breaker cabinet.',
    'aaron_74': '[matter of fact] The whole third floor was dark this morning.',
    'aaron_75': '[flatly] So it was down.',
    'aaron_76': '[calmly] [serious] Did it trip, or did somebody pull it?',
    'aaron_77': "[flatly] [firmly] I'm asking you, Mister Cooper.",
    'aaron_78': '[matter of fact] That camera. Does it record?',
    'aaron_79': '[softly] Would you look at a picture for me?',
    'aaron_80': '[softly] Would you look at the face?',
    'aaron_81': "[quietly] We don't know either.",
    'aaron_82': '[quietly] Do you know the other two?',
    'aaron_83': "[softly] That's all right.",
    'aaron_84': '[quietly] Was Nathan living in 307 back then?',
    'aaron_85': '[quietly] [curious] Then what was he doing in that yard?',
    'aaron_86': '[quietly] Had you known Nathan long?',
    'aaron_87': '[tired] Go ahead.',
    'aaron_88': '[quietly] And the tape?',
    'aaron_89': "[quietly] There's a photo in his album. His own face, scratched out.",
    'aaron_90': '[tired] Anything odd in his photos?',
    'aaron_91': '[quietly] Can you bring the face back?',
    'aaron_92': '[quietly] I saw it. Who cut the bottom off?',
    'aaron_93': '[quietly] [surprised] Himself?',
    'aaron_94': '[thoughtfully] Would the file still exist?',
    'aaron_95': "[quietly] I know. It's still Nathan's.",
    'aaron_96': '[tired] Thanks. Where are you?',
    'aaron_97': "[matter of fact] You can't hook it from out here.",
    'aaron_98': "[thoughtfully] That's for taking it off. Putting it on is different. Somebody has to lift it into the hole.",
    'aaron_99': '[quietly] Yeah. Whoever did it.',
    'aaron_100': '[softly] I just need you to listen. Twice.',
    'aaron_101': '[calmly] Ellis. Shut it.',
    'aaron_102': '[softly] One more.',
    # numbers and Mister spelled out where the voice misread them (aaron_77, aaron_103)
    'aaron_103': '[quietly] That was three-oh-seven.',
    'aaron_104': "[softly] We don't know that. Only that they sound the same.",
    'aaron_105': "[quietly] [softly] I'm glad you didn't.",
    'aaron_106': '[quietly] Ellis. When patrol first came in, did they check the whole flat?',
    'aaron_107': '[quietly] [serious] Behind the doors?',
    'ellis_27': '[casually] Black, no sugar. You look like you need it.',
    'ellis_28': '[matter of fact] Desk log. Four-ten, one call from his number. Nobody picked up.',
    'ellis_29': "[matter of fact] I'm on the building. The super says he's got keys to every unit.",
    'ellis_30': "[matter of fact] I'll ask him who else has been inside.",
    'ellis_31': "[curious] You think it's him?",
    'ellis_32': '[softly] ...Okay. Drink your coffee.',
    'ellis_33': '[curious] Did you see it? The second one.',
    'ellis_34': '[matter of fact] The landlady says it came that way. Nathan put it in there himself.',
    'ellis_35': "[thoughtfully] Said he'd rather she heard it from him. He just didn't tell her all of it.",
    'ellis_36': "[matter of fact] A seventeen-year-old accident. If it's anywhere, it's in the records room. I'll look when we're back.",
    'ellis_37': "[concerned] But Aaron, this one isn't our case. You know that, right?",
    'ellis_38': "[matter of fact] CSU's finished. You can touch things now.",
    'ellis_39': "[matter of fact] I had patrol buy the same chain. It's in the bag on the doorknob.",
    'ellis_40': "[dryly] Still the landlady. Now there's coffee. Save me.",
    'ellis_41': '[curious] Well?',
    'ellis_42': "[casually] What about string? The internet's full of rubber-band tricks.",
    'ellis_43': '[serious] So it was done from inside.',
    'ellis_44': '[matter of fact] Every room, they said. In case anyone was still alive.',
    'ellis_45': "[hesitant] …I didn't ask. [serious] I will.",
    'ellis_46': "[matter of fact] Let's head back. The records room closes at four.",
    'ellis_47': '[matter of fact] Miller, 306, same floor. [curious] The old lady heard a door upstairs shut once, around four.',
    'maya_07': '[dry, matter of fact] Chain of custody. Sign where it says released by.',
    'maya_08': '[dry, matter of fact] CSU bagged a phone from the room. Sign for that too.',
    'maya_09': '[matter of fact] Phone first. Calls, texts, voice memos. The tape takes longer.',
    'maya_10': '[dry, a little tired] Phone by noon. The tape, give me the day.',
    'maya_11': "[dry, matter of fact] Noon, like I said. The phone's done.",
    'maya_12': '[matter of fact] The four-ten call is real. Zero seconds. Nobody faked it.',
    'maya_13': "[matter of fact] The texts with no caller ID, I've asked the carrier. Not today.",
    'maya_14': "[dryly] I said a day. It's been half of one.",
    'maya_15': '[matter of fact] Saw it. A phone shot of a print. January 30th, two-forty in the morning. Already scratched by then.',
    'maya_16': "[flatly] No. What's gone from the paper is gone.",
    'maya_17': "[thoughtfully] The lines are thin and deep. A pin, or the tip of a knife. [dryly] That's a guess, from a picture of a picture.",
    'david_05': "[calm] Miller. Preliminary, so don't quote me.",
    'david_06': "[calm] [serious] One blow, back of the head. That's what killed him.",
    'david_07': "[calm] Time of death, between three and five. I can't narrow it before the full exam.",
    'david_08': '[calm] Sent off. Ask me tomorrow.',
    'noah_05': "[calmly] You didn't go home.",
    'noah_06': "[calmly] You're up and wandering around, so here I am. [softly] You look awful.",
    'noah_07': "[calmly] I know. Three years, those two. [softly] He won't give up a friend easily.",
    'noah_08': "[softly] Do you have to? He's been up all night too.",
    'helena_12': '[firmly] Miller. His job, his life. Bring me people, not theories.',
    # Peggy and Walt, ACT 04-06 (2027-01-02). 307 and 2021 are spelled out for the voice; the subtitles keep the digits
    'peggy_01': "[dryly] If you're here for the radiator, you're three months late.",
    'peggy_02': "[warmly] One of you came by before dawn. Don't stand there freezing, honey. [grumbling] That super turns the hall heat off to save a dime.",
    'peggy_03': "[matter of fact] Once. Hard. I took it for upstairs. [dryly] The walls here are paper. Half the time I couldn't tell you where a noise comes from.",
    'peggy_04': "[thoughtful] Quiet. That was the odd part. It's never quiet here.",
    'peggy_05': '[softly] A quiet young man. He fixed my radiator once. [dryly] More than that super ever did.',
    'peggy_06': '[remembering] I saw him last evening. Coming up with a white box in both hands.',
    'peggy_07': "[gently] One step at a time, so he wouldn't drop it. [sadly] First time I ever saw that man smile.",
    'peggy_08': "[guarded] I don't talk about other people's doors, honey.",
    'peggy_09': '[hesitant] There was one. Last week or so. Tuesday, maybe Wednesday. It was snowing.',
    'peggy_10': "[uncertain] A back. Just for a second. I couldn't even say tall. [dryly] Everybody's tall through a peephole.",
    'peggy_11': '[matter of fact] Here. I keep it to argue with that super. [firmly] I want it back.',
    'peggy_12': "[impatient] You want the notebook or not? I'm letting the cold in.",
    'peggy_13': '[dryly] Tell that super about my radiator.',
    'peggy_14': "[warmly] You again, honey. Sun's up and this hall's no warmer, is it?",
    'peggy_15': '[muttering] Glasses. [pause] Hold on.',
    'peggy_16': "[matter of fact] That's our yard. [dryly] That drainpipe was leaking even then.",
    'peggy_17': "[fondly] That coat in the middle, that's Nathan. He was still wearing it when he moved in.",
    'peggy_18': '[shaken] [quietly] Who did that to him?',
    'peggy_19': '[disbelieving] And he kept it out? Like that?',
    'peggy_20': "[firmly] Not from this building. That much I'm sure of.",
    'peggy_21': "[uneasy] Take it back. That's not a picture I want to look at long.",
    'peggy_22': "[gently] I'm sorry, honey. I can't say I know what I don't.",
    'peggy_23': '[matter of fact] No. Three-oh-seven was empty that winter. He moved in come spring.',
    'peggy_24': "[thoughtful] Now that you ask, I'd like to know myself.",
    'peggy_25': "[softly] I've got one picture with him in it. I took it for the first snow, not for him.",
    # cut after 'Smiling.' (2027-01-02): she says in ACT 04 that she first saw him smile on the 13th
    'peggy_26': '[fondly] There, in the middle. Smiling.',
    'peggy_27': '[matter of fact] I wrote it on the back. Winter, twenty twenty-one.',
    'peggy_28': '[tired] No more pictures, honey.',
    'peggy_29': '[dryly] That drainpipe still leaks. Go and see.',
    'peggy_30': "[dryly] My ears are fine, honey. It's the eyes that went.",
    'peggy_31': "[certain] There. That's it. I told you, upstairs.",
    'peggy_32': '[certain] Same thing. Upstairs again.',
    'peggy_33': '[shaken] [quietly] Right across from me?',
    'peggy_34': "[regretful] I didn't go to the peephole that night. I thought it was upstairs.",
    'peggy_35': "[quietly] [firmly] I'm locking up twice tonight.",
    'walt_01': '[annoyed] I already told the other one.',
    'walt_02': "[flatly] Paid on time. Didn't make noise. [dismissive] That's it.",
    'walt_03': "[defensive] I'm the super. A key won't open a chain.",
    'walt_04': '[flatly] Nothing to steal. [grumbling] I asked the landlord for a lock.',
    'walt_05': "[curtly] It's on now. I put it back up.",
    'walt_06': "[defensive] It's an old building. They trip.",
    'walt_07': "[hesitant] Three years I've been asking the landlord to rewire. [irritated] Ask the landlord.",
    'walt_08': "[firmly] The key's on the wall. The door's open. Anybody can come down here. [curtly] That's your answer.",
    'walt_09': "[reluctantly] The recorder's in my room. It's the landlord's. Get their say-so first.",
    'walt_10': '[dismissive] Anything else, ask the landlord.',
}
# Nathan's voice memos on his phone (phoneData.ts recordings, played by the phone's recorder app through the phone's
# speaker). The only places his voice is heard; no new words, the transcript's own. Each file is the whole memo at
# its listed length (12 / 21 / 40 s, the 0:40 is on evidence E-12): the take, placed in the room it was recorded in.
MEMOS = {
    'nathan_01': ("[casual] Order flowers before Mom's birthday. [thoughtful] Hydrangeas.", 12.0, 'day'),
    'nathan_02': ("[tired] [flatly] Camera three's off again. Oh-three twenty-eight. Reboot does nothing. [sighs] "
                  'Report it in the morning.', 21.0, 'booth'),
    'nathan_03': ("[shaky] [whispering] …He came in smiling. Didn't even wipe his feet. [breathing heavily] I locked "
                  'the door. [desperate] I locked it.', 40.0, 'night'),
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
    for name, text in [*LINES.items(), *((n, txt) for n, (_, txt) in TAPE.items()), *((n, m[0]) for n, m in MEMOS.items())]:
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


def process(raw: Path, *names: str) -> None:
    for name in names or LINES:
        src = raw / f'{name}.mp3'
        who = name.split('_')[0]
        if who in ROOM_FX:  # the room first, then level what is actually heard
            fxsrc = raw / f'{name}.room.wav'
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-af', ROOM_FX[who], str(fxsrc)], check=True)
            src = fxsrc
        lufs, _ = loudness(src)
        gain = LUFS[who] - QUIETER.get(name, 0) - lufs
        dst = OUT / f'{name}.mp3'
        # ElevenLabs takes often stop right on the last word: 10-15 ms fades so the cut never clicks, then 0.3 s of
        # silence so the game's voiceSpan (systems/audio.ts) finds where the voice really ends.
        fx = f'volume={gain:.2f}dB,afade=t=in:d=0.01,areverse,afade=t=in:d=0.015,areverse,apad=pad_dur=0.3'
        if who in ROOM_FX:  # the room's midrange lift makes plosives jump: hold them at -6 dBFS like the rest
            fx = fx.replace(',afade', ',alimiter=limit=0.5:level=false:attack=1:release=50,afade', 1)
        if who in HELD or name in HELD:
            fx = fx.replace(',afade', ',alimiter=limit=0.316:level=false:attack=2:release=60,afade', 1)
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


def memo(raw: Path, seed: int = 307) -> None:
    """A phone's voice memo: a small mic (no deep lows, soft top) and the room it was made in, baked into the file.
    day: a quiet flat at noon. booth: the guard booth at 3 am, mains hum and a fan. night: his flat at midnight; after
    the words the phone keeps recording in his hand and pocket, and the last seconds are lost in noise (E-12)."""
    import numpy as np
    sr = 44100
    rng = np.random.default_rng(seed)

    def pcm(path: Path, fx: str) -> 'np.ndarray':
        out = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-af', fx, '-ac', '1', '-ar', str(sr),
                              '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        return np.frombuffer(out, np.float32).copy()

    def lowpass(x: 'np.ndarray', k: int) -> 'np.ndarray':  # a cheap moving-average smoother
        return np.convolve(x, np.ones(k) / k, 'same')

    def db(v: float) -> float:
        return 10 ** (v / 20)

    def handling(d: 'np.ndarray', at: float, level: float) -> None:  # a thumb on the case: a soft low knock
        n = int(sr * 0.09)
        i = int(at * sr)
        n = min(n, len(d) - i)
        t = np.arange(n) / sr
        d[i:i + n] += level * np.sin(2 * np.pi * 95 * t) * np.exp(-t * 45) + lowpass(rng.standard_normal(n), 6) * level * 0.3 * np.exp(-t * 60)

    for name, (_, length, room) in MEMOS.items():
        voice = pcm(raw / f'{name}.mp3', 'highpass=f=140,lowpass=f=7500')  # the phone's mic
        tmp = raw / f'{name}.v.wav'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', str(tmp)],
                       input=voice.astype(np.float32).tobytes(), check=True)
        lufs, _ = loudness(tmp)
        tmp.unlink()
        voice *= db(LUFS['nathan'] - lufs)
        n = int(length * sr)
        d = np.zeros(n, np.float32)
        t = np.arange(n) / sr
        if room == 'day':
            at = 1.1
            d += lowpass(rng.standard_normal(n), 24) * db(-50)  # a quiet room, a little traffic through the window
        elif room == 'booth':
            at = 2.2
            hum = sum(np.sin(2 * np.pi * f * t + rng.random() * 6) * a for f, a in ((60, 1), (120, 0.5), (180, 0.3), (300, 0.12)))
            d += hum * db(-47) + lowpass(rng.standard_normal(n), 10) * db(-48)  # mains hum and the booth's fan
        else:
            at = 3.0
            d += lowpass(rng.standard_normal(n), 30) * db(-56)  # a still room at night
        i = int(at * sr)
        d[i:i + len(voice)] += voice[:n - i]
        handling(d, 0.12, db(-30))
        if room == 'night':
            end = at + len(voice) / sr
            # the phone in his hand, then a pocket: muffled rubbing that comes and goes
            k = end + 1.2
            while k < length - 7:
                m = int(sr * rng.uniform(0.4, 1.6))
                j = int(k * sr)
                m = min(m, n - j)
                env = np.sin(np.linspace(0, np.pi, m)) ** 2
                d[j:j + m] += lowpass(rng.standard_normal(m), 40) * env * db(rng.uniform(-40, -33))
                k += m / sr + rng.uniform(0.8, 4.5)
            # the last seconds: the mic chafing and the signal breaking up into noise, nothing in it can be made out
            j = int((length - 6.5) * sr)
            m = n - j
            ramp = np.minimum(1, np.linspace(0, 2.2, m))
            crackle = (rng.random(m) < 0.03) * rng.uniform(-1, 1, m)
            d[j:] += (lowpass(rng.standard_normal(m), 3) * db(-34) + lowpass(rng.standard_normal(m), 50) * db(-30)
                      + crackle * db(-26)) * ramp
        else:
            handling(d, length - 0.35, db(-32))
        fade = int(sr * 0.02)
        d[:fade] *= np.linspace(0, 1, fade)
        d[-fade:] *= np.linspace(1, 0, fade)
        dst = OUT / f'{name}.mp3'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-',
                        '-b:a', '96k', str(dst)], input=d.astype(np.float32).tobytes(), check=True)
        print(name, room, '%.1f s, voice at %.1f s, %.1f LUFS, peak %.1f dBFS' % (length, at, *loudness(dst)))


if __name__ == '__main__':
    {'generate': generate, 'process': process, 'tape': tape, 'memo': memo}[sys.argv[1]](Path(sys.argv[2]), *sys.argv[3:])
