"""Generates the sale chime from scratch (original sounds, no licensing questions).

    python make_chime.py                 # writes every preset to ../firmware/assets/chimes/
    python make_chime.py cash out.wav    # writes one preset to a file

Format matches what the firmware plays: 16 kHz, mono, 16-bit PCM WAV.

Each preset is a list of events: bell-like tones and short noise clicks.
Small speakers reproduce roughly 600-4000 Hz well, so the tones stay there.
"""

import math
import os
import random
import struct
import sys
import wave

SAMPLE_RATE = 16_000
NYQUIST_SAFE_HZ = 7_000  # overtones above this would alias at 16 kHz, so skip them
PEAK = 0.75  # of full scale; leaves headroom so nothing clips
ATTACK_S = 0.003  # a few ms of fade-in avoids clicks at note starts
FADE_OUT_S = 0.06

# Overtone recipes: (frequency multiple, relative loudness, decay multiple).
BELL = [(1.0, 1.0, 1.0), (2.0, 0.40, 0.6), (3.01, 0.15, 0.4), (4.2, 0.08, 0.3)]
METAL = [(1.0, 1.0, 1.0), (2.756, 0.55, 0.7), (5.404, 0.25, 0.45)]  # inharmonic, "ching"
RETRO = [(1.0, 1.0, 1.0), (3.0, 0.30, 0.8), (5.0, 0.15, 0.6)]  # odd harmonics, game-like
SHIMMER_DETUNE = 0.0025  # a second, slightly sharp copy of each overtone makes it shimmer

C6, E6, G6, A6, B6, C7 = 1046.5, 1318.5, 1568.0, 1760.0, 1975.5, 2093.0


def tone(start, freq, amp=1.0, decay=0.3, partials=BELL):
    return ("tone", start, freq, amp, decay, partials)


def click(start, amp=0.5, decay=0.012):
    return ("noise", start, amp, decay)


PRESETS = {
    # The first version: two bell notes, a rising sixth.
    "ding": (1.2, [tone(0.00, C6, 1.0, 0.28), tone(0.13, A6, 0.9, 0.38)]),
    # Quick rising arpeggio (C-E-G-C), bright and celebratory.
    "sparkle": (1.3, [
        tone(0.00, C6, 0.8, 0.22), tone(0.07, E6, 0.8, 0.22),
        tone(0.14, G6, 0.85, 0.30), tone(0.21, C7, 0.9, 0.55),
    ]),
    # Short two-note "coin" blip with a retro, game-like tone.
    "coin": (0.7, [tone(0.00, E6, 0.9, 0.06, RETRO), tone(0.07, B6, 1.0, 0.30, RETRO)]),
    # Cash register: drawer clicks ("ka-") then a metallic ring ("-ching").
    "cash": (1.1, [
        click(0.00, 0.3), click(0.045, 0.2),
        tone(0.09, 1200.0, 0.9, 0.45, METAL), tone(0.12, 1800.0, 0.7, 0.40, METAL),
    ]),
}


def render(duration, events, seed=7):
    rng = random.Random(seed)  # fixed seed: the same file every time
    count = int(SAMPLE_RATE * duration)
    out = [0.0] * count
    for event in events:
        if event[0] == "tone":
            _, start, freq, amp, decay, partials = event
            for mult, rel, decay_mult in partials:
                f = freq * mult
                if f * (1 + SHIMMER_DETUNE) >= NYQUIST_SAFE_HZ:
                    continue
                tau = decay * decay_mult
                for i in range(int(start * SAMPLE_RATE), count):
                    dt = i / SAMPLE_RATE - start
                    env = amp * rel * min(1.0, dt / ATTACK_S) * math.exp(-dt / tau)
                    if dt > ATTACK_S and env < 1e-5:  # faded out: stop early
                        break
                    phase = 2 * math.pi * f * dt
                    out[i] += env * (math.sin(phase) + 0.6 * math.sin(phase * (1 + SHIMMER_DETUNE)))
        else:  # noise click, high-passed so it sounds like a click, not a hiss
            _, start, amp, decay = event
            prev_in = prev_out = 0.0
            for i in range(int(start * SAMPLE_RATE), count):
                dt = i / SAMPLE_RATE - start
                env = amp * math.exp(-dt / decay)
                if env < 1e-5:
                    break
                x = rng.uniform(-1.0, 1.0)
                prev_out = 0.85 * (prev_out + x - prev_in)
                prev_in = x
                out[i] += env * prev_out
    for i in range(count):  # fade out the tail so it never ends with a click
        out[i] *= max(0.0, min(1.0, (duration - i / SAMPLE_RATE) / FADE_OUT_S))
    scale = PEAK / max(abs(v) for v in out)
    return [v * scale for v in out]


def write_wav(path, samples):
    frames = b"".join(struct.pack("<h", round(v * 32767)) for v in samples)
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SAMPLE_RATE)
        f.writeframes(frames)
    print(f"Wrote {path}: {len(samples) / SAMPLE_RATE:.2f} s, {len(frames) + 44} bytes")


def main(args):
    if len(args) == 2:
        name, path = args
        duration, events = PRESETS[name]
        write_wav(path, render(duration, events))
        return
    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "firmware", "assets", "chimes")
    os.makedirs(folder, exist_ok=True)
    for name, (duration, events) in PRESETS.items():
        write_wav(os.path.join(folder, f"{name}.wav"), render(duration, events))


if __name__ == "__main__":
    main(sys.argv[1:])
