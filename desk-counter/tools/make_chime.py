"""Generates the default sale chime: a short two-note bell "ding-ding".

    python make_chime.py [output.wav]

Original sound, made from sine waves, so there are no licensing questions.
Format matches what the firmware plays: 16 kHz, mono, 16-bit PCM WAV.

To change the sound, edit NOTES: (start time s, frequency Hz, loudness, decay s).
Small speakers reproduce roughly 600-4000 Hz well, so stay in that range.
"""

import math
import struct
import sys
import wave

SAMPLE_RATE = 16_000
DURATION_S = 1.2
PEAK = 0.7  # of full scale; leaves headroom so nothing clips

# A rising major sixth (C6 then A6) sounds friendly and "positive".
NOTES = [
    (0.00, 1046.5, 1.0, 0.28),
    (0.13, 1760.0, 0.9, 0.38),
]
# Bell-like overtones: (frequency multiple, relative loudness, decay multiple).
PARTIALS = [(1.0, 1.0, 1.0), (2.0, 0.35, 0.6), (3.0, 0.12, 0.4)]
ATTACK_S = 0.004  # a few ms of fade-in avoids a click
FADE_OUT_S = 0.08


def sample_at(t):
    value = 0.0
    for start, freq, loud, decay in NOTES:
        dt = t - start
        if dt < 0:
            continue
        attack = min(1.0, dt / ATTACK_S)
        for mult, rel, decay_mult in PARTIALS:
            value += (loud * rel * attack * math.exp(-dt / (decay * decay_mult))
                      * math.sin(2 * math.pi * freq * mult * dt))
    fade = min(1.0, (DURATION_S - t) / FADE_OUT_S)
    return value * max(fade, 0.0)


def main(path):
    count = int(SAMPLE_RATE * DURATION_S)
    raw = [sample_at(i / SAMPLE_RATE) for i in range(count)]
    scale = PEAK / max(abs(v) for v in raw)
    frames = b"".join(struct.pack("<h", round(v * scale * 32767)) for v in raw)
    with wave.open(path, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(SAMPLE_RATE)
        out.writeframes(frames)
    print(f"Wrote {path}: {count / SAMPLE_RATE:.2f} s, {SAMPLE_RATE} Hz mono 16-bit, {len(frames) + 44} bytes")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "chime.wav")
