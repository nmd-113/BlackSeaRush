"""Render the five original Black Sea Rush tracks. Requires NumPy and FFmpeg.

usage: python soundtrack.py path/to/ffmpeg app/assets/music
All notes and synthesized instruments originate in this file. No samples are used.
"""
import math
import subprocess
import sys
import wave
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np


RATE = 32000
TRACKS = [
    ("01-breakwater", 146, 50, "breakbeat", [0, -4, 3, -2],
     [(0, 0), (3, 7), (6, 10), (9, 12), (11, 10), (14, 7)]),
    ("02-container-current", 174, 48, "dnb", [0, 3, -2, -5],
     [(0, 12), (2, 15), (5, 19), (7, 17), (10, 15), (13, 10), (15, 7)]),
    ("03-bluff-road", 125, 45, "synthwave", [0, -5, 3, -2],
     [(0, 12), (4, 10), (7, 7), (9, 5), (12, 3)]),
    ("04-terminal-velocity", 156, 47, "rock", [0, -2, -5, 3],
     [(0, 0), (2, 0), (4, 7), (7, 10), (8, 12), (11, 10), (14, 7)]),
    ("05-where-the-road-turns", 136, 49, "club", [0, 3, -5, -2],
     [(0, 12), (3, 14), (6, 15), (8, 19), (12, 14), (14, 10)]),
]


def samples(seconds):
    return np.arange(max(1, round(seconds*RATE)), dtype=np.float32)/RATE


def hz(midi):
    return 440*2**((midi-69)/12)


def tone(note, length, instrument):
    t = samples(length)
    if instrument == "bass":
        phase = 2*np.pi*hz(note)*t
        envelope = (1-np.exp(-118*t))*np.exp(-2.2*t)
        sound = (.70*np.sin(phase)+.19*np.sin(2*phase)+.10*np.sin(3*phase)
                 +.07*np.sin(4*phase)*np.exp(-8*t))
    elif instrument == "rock":
        phase = 2*np.pi*hz(note)*t
        envelope = (1-np.exp(-138*t))*np.exp(-2.8*t)
        sound = .52*np.tanh(2.6*(np.sin(phase)+.46*np.sin(2.004*phase)+.19*np.sin(3*phase)))
        sound += .16*np.sin(1.997*phase)
    elif instrument == "pad":
        phase = 2*np.pi*hz(note)*t
        envelope = (1-np.exp(-7*t))*(.84+.16*np.sin(2*np.pi*1.42*t))
        sound = .65*np.sin(phase)+.15*np.sin(1.006*phase)+.20*np.sin(2*phase)
    else:
        phase = 2*np.pi*hz(note)*(t+.0002*np.sin(t*21))
        envelope = (1-np.exp(-67*t))*np.exp(-2.8*t)
        sound = .55*np.sin(phase+.44*np.exp(-4*t)*np.sin(2*phase)) + .29*np.sin(2.004*phase)
    release = np.minimum(1, (length-t)*45)
    return np.asarray(sound*envelope*release, dtype=np.float32)


def kit(seed):
    rng = np.random.default_rng(seed)
    kick_time = samples(.40)
    kick = np.sin(2*np.pi*(46*kick_time+5.9*(1-np.exp(-19*kick_time))))
    kick *= np.exp(-13*kick_time)*np.minimum(1,kick_time*900)
    snare_time = samples(.28)
    noise = rng.normal(0,.37,len(snare_time))
    snare = (.66*noise+.34*np.sin(2*np.pi*178*snare_time)*np.exp(-20*snare_time))*np.exp(-15*snare_time)
    hats = []
    for decay,length in ((57,.115),(16,.27)):
        t = samples(length)
        noise = rng.normal(0,.35,len(t))
        hats.append((noise-np.roll(noise,1))*.42*np.exp(-decay*t))
    return kick, snare, *hats


def render(track, target):
    name,bpm,root,style,chords,motif = track
    step = 60/bpm/4
    bars = 56
    rng = np.random.default_rng(root*157)
    mix = np.zeros((round((bars*16*step+1)*RATE),2),dtype=np.float32)
    kick,snare,closed,opened = kit(root)
    library = {}

    def add(position,data,level,pan=0):
        begin = round(position*RATE)
        block = mix[begin:begin+len(data)]
        if not len(block):
            return
        block[:,0] += data[:len(block)]*(level*math.sqrt(.5-.5*pan))
        block[:,1] += data[:len(block)]*(level*math.sqrt(.5+.5*pan))

    def play(position,note,length,instrument,level,pan=0):
        key = (note,round(length,4),instrument)
        if key not in library:
            library[key] = tone(note,length,instrument)
        add(position,library[key],level,pan)

    patterns = {
        "breakbeat": ([0,3,7,10,14],[4,12],[0,2,6,9,10,13,14]),
        "dnb": ([0,6,10,11],[4,12],[0,2,5,6,8,10,13,14,15]),
        "synthwave": ([0,4,8,12],[4,12],[2,6,10,14]),
        "rock": ([0,3,7,8,11],[4,12],[0,2,4,6,8,10,12,14]),
        "club": ([0,4,8,12],[4,12],[2,3,6,10,11,14]),
    }
    kicks, snares, hats = patterns[style]
    for bar in range(bars):
        base = bar*16*step
        chord = root+chords[(bar//2)%len(chords)]
        minor = 3 if (bar//2)%4 in (0,2) else 4
        breakdown = 24<=bar<28
        outro = bar>=52
        opening = bar<4
        intensity = .64 if opening else .42 if breakdown else .65 if outro else 1
        if not breakdown and bar>0:
            for hit in kicks if not opening else (0,8):
                add(base+hit*step,kick,.65*intensity)
            for hit in snares:
                add(base+hit*step,snare,.57*intensity,float(rng.uniform(-.11,.11)))
            if bar%8==7:
                for hit in (13,14,15):
                    add(base+hit*step,snare,.24*intensity)
        for hit in hats:
            now = base+(hit+(.065 if hit%2 else 0))*step
            add(now,opened if hit in (6,14) else closed,
                float(rng.uniform(.14,.28))*intensity,-.32 if hit%4==2 else .25)
        if not breakdown:
            bass_steps = (0,3,6,8,11,14) if style in ("rock","breakbeat") else (0,2,4,6,8,10,12,14)
            for i,hit in enumerate(bass_steps):
                note = chord-12+(12 if i==3 else 7 if i==5 and bar%2 else 0)
                play(base+hit*step,note,step*(1.9 if i%2==0 else 1.65),"bass",.33*intensity)
                if style=="rock" or (style=="breakbeat" and 36<=bar<48):
                    for j,offset in enumerate((0,7)):
                        play(base+hit*step,note+12+offset,step*1.72,"rock",.15*intensity,-.46+j*.91)
        if bar%2==0:
            for i,note in enumerate((chord,chord+minor,chord+7,chord+14)):
                play(base,note,step*30,"pad",.042 if not breakdown else .069,(i-1.5)*.49)
        if 4<=bar<52:
            for i,(hit,interval) in enumerate(motif):
                if (bar<12 or breakdown) and i%2:
                    continue
                level=.11 if breakdown else .15 if 12<=bar<36 else .18
                note = chord+interval+(12 if style=="rock" else 0)
                if bar%8 in (6,7) and i>=len(motif)//2:
                    note+=7
                at = base+hit*step
                duration=step*(1.75 if style in ("dnb","rock") else 2.85)
                play(at,note,duration,"lead",level,-.12)
                play(at+step*3,note,duration,"lead",level*.21,.65)
                play(at+step*6,note,duration,"lead",level*.09,-.65)
        if style in ("synthwave","club") and 8<=bar<48 and not breakdown:
            for hit in range(1,16,2):
                note=chord+12+(0,minor,7,12)[((hit-1)//2+bar)%4]
                play(base+hit*step,note,step*1.31,"lead",.069,.38-((hit-1)//2)%2*.76)
    fade = min(round(.25*RATE),len(mix))
    mix[:fade] *= np.linspace(0,1,fade)[:,None]
    fade = min(round(1.55*RATE),len(mix))
    mix[-fade:] *= np.linspace(1,0,fade)[:,None]
    mix = np.tanh(mix*1.14).astype(np.float32)
    with wave.open(str(target),"wb") as file:
        file.setparams((2,2,RATE,len(mix),"NONE","not compressed"))
        file.writeframes(np.round(mix*32766).astype("<i2").tobytes())


def main():
    ffmpeg, output = sys.argv[1:]
    output = Path(output)
    output.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(prefix="bsr-music-") as scratch:
        for track in TRACKS:
            target=Path(scratch)/f"{track[0]}.wav"
            render(track,target)
            subprocess.run([ffmpeg,"-v","error","-y","-i",str(target),
                            "-af","loudnorm=I=-17:TP=-2.0:LRA=8",
                            "-ar","44100","-ac","2","-c:a","libmp3lame","-b:a","112k",
                            str(output/f"{track[0]}.mp3")],check=True)
            print(f"Rendered {track[0]}",flush=True)


if __name__=="__main__":
    main()
