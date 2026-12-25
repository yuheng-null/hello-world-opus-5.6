# -*- coding: utf-8 -*-
"""
HELLO WORLD — original score for the film.
100 BPM, 48 kHz stereo, 600.0 s.  Everything is synthesized here:
custom numpy synth (drums, bass, arps, pads, leads, risers, impacts)
plus the GeneralUser GS soundfont (piano, strings, choir, brass, bells, harp...).
All events are placed on the same bar grid the visuals use (BAR = 2.4 s).
"""
import os, sys, time, math
import numpy as np
import scipy.signal as sg
import soundfile as sf
import tinysoundfont

SR = 48000
DUR = 600.0
N = int(SR * DUR)
BEAT = 0.6
BAR = 2.4
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SF_PATH = os.path.join(ROOT, 'assets', 'sf2', 'GeneralUser-GS.sf2')
OUT_WAV = os.path.join(HERE, 'hello_world_score.wav')

rng = np.random.default_rng(20261225)
T0 = time.time()
def log(*a):
    print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)

def T(bar, beat=0.0):
    return bar * BAR + beat * BEAT

def hz(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)

# ----------------------------------------------------------------------------
# buses
# ----------------------------------------------------------------------------
BUS_NAMES = ['drums', 'music', 'sf', 'fx', 'rev']
BUS = {k: np.zeros((N, 2), dtype=np.float32) for k in BUS_NAMES}

def add(bus, t, sig, gain=1.0, rev=0.0, pan=0.0):
    """Mix mono or stereo signal into a bus at time t (seconds)."""
    s0 = int(round(t * SR))
    if s0 >= N:
        return
    x = np.asarray(sig, dtype=np.float32)
    if s0 < 0:
        x = x[-s0:]
        s0 = 0
    n = min(len(x), N - s0)
    if n <= 0:
        return
    x = x[:n]
    if x.ndim == 1:
        gl = math.cos((pan + 1) * math.pi / 4) * math.sqrt(2)
        gr = math.sin((pan + 1) * math.pi / 4) * math.sqrt(2)
        b = BUS[bus]
        b[s0:s0 + n, 0] += x * (gain * gl)
        b[s0:s0 + n, 1] += x * (gain * gr)
        if rev:
            r = BUS['rev']
            r[s0:s0 + n, 0] += x * (gain * gl * rev)
            r[s0:s0 + n, 1] += x * (gain * gr * rev)
    else:
        b = BUS[bus]
        b[s0:s0 + n, 0] += x[:, 0] * gain
        b[s0:s0 + n, 1] += x[:, 1] * gain
        if rev:
            r = BUS['rev']
            r[s0:s0 + n, 0] += x[:, 0] * (gain * rev)
            r[s0:s0 + n, 1] += x[:, 1] * (gain * rev)

# ----------------------------------------------------------------------------
# DSP helpers
# ----------------------------------------------------------------------------
def noise(n):
    return rng.standard_normal(n).astype(np.float32)

def lp(x, fc, order=2):
    fc = min(fc, SR * 0.45)
    b, a = sg.butter(order, fc / (SR / 2), 'low')
    return sg.lfilter(b, a, x).astype(np.float32)

def hp(x, fc, order=2):
    b, a = sg.butter(order, fc / (SR / 2), 'high')
    return sg.lfilter(b, a, x).astype(np.float32)

def bp(x, f1, f2, order=2):
    b, a = sg.butter(order, [f1 / (SR / 2), min(f2, SR * 0.45) / (SR / 2)], 'band')
    return sg.lfilter(b, a, x).astype(np.float32)

def fade(x, fin=0.005, fout=0.01):
    n = len(x)
    a = min(int(fin * SR), n)
    b = min(int(fout * SR), n)
    if a > 0:
        x[:a] *= np.linspace(0, 1, a, dtype=np.float32)
    if b > 0:
        x[n - b:] *= np.linspace(1, 0, b, dtype=np.float32)
    return x

def adsr(n, a=0.005, d=0.1, s=0.7, r=0.05):
    e = np.full(n, s, dtype=np.float32)
    na = min(int(a * SR), n)
    nd = min(int(d * SR), max(0, n - na))
    nr = min(int(r * SR), n)
    if na > 0:
        e[:na] = np.linspace(0, 1, na, endpoint=False, dtype=np.float32)
    if nd > 0:
        e[na:na + nd] = np.linspace(1, s, nd, endpoint=False, dtype=np.float32)
    if nr > 0:
        e[n - nr:] *= np.linspace(1, 0, nr, dtype=np.float32)
    return e

# ----------------------------------------------------------------------------
# Synth primitives
# ----------------------------------------------------------------------------
def kick(dur=0.5, f0=160, f1=48, pt=0.028, at=0.14, click=0.5, drive=1.8, tail=0.02):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = f1 + (f0 - f1) * np.exp(-t / pt)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t / at)
    ck = hp(noise(n), 1500) * np.exp(-t / 0.003) * click
    x = np.tanh(drive * (body + ck)) * 0.9
    fade(x, 0.0005, tail)
    return x.astype(np.float32)

def snare(dur=0.24, tone=190, ntau=0.07, drive=1.5, clap=True, body_g=0.55):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    ft = tone * (1 + 0.5 * np.exp(-t / 0.015))
    body = np.sin(2 * np.pi * np.cumsum(ft) / SR) * np.exp(-t / 0.055)
    nz = bp(noise(n), 1100, 7500) * np.exp(-t / ntau)
    x = body * body_g + nz * 0.75
    if clap:
        for k in (0.0, 0.011, 0.022):
            off = int(k * SR)
            m = n - off
            if m > 0:
                x[off:] += bp(noise(m), 900, 3800) * np.exp(-np.arange(m, dtype=np.float32) / SR / 0.013) * 0.55
        x *= np.exp(-t / 0.12)
    fade(x, 0.0005, 0.02)
    return (np.tanh(drive * x) * 0.8).astype(np.float32)

def hat(dur=0.06, tau=0.018, fc=7000, tone=0.0, hp_ord=4):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    x = hp(noise(n), fc, hp_ord) * np.exp(-t / tau)
    if tone:
        for fm in (tone, tone * 1.47, tone * 2.09):
            x += np.sin(2 * np.pi * fm * t) * np.exp(-t / (tau * 0.7)) * 0.12
    fade(x, 0.0003, 0.004)
    return x.astype(np.float32)

def shaker(dur=0.07, tau=0.02):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    x = bp(noise(n), 4500, 11000) * np.exp(-t / tau) * (1 - np.exp(-t / 0.004))
    fade(x, 0.0005, 0.006)
    return x.astype(np.float32)

def tick(freq=2600, tau=0.006, dur=0.04):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    x = bp(noise(n), freq * 0.8, freq * 1.6) * np.exp(-t / tau) * 0.8
    x += np.sin(2 * np.pi * freq * t) * np.exp(-t / (tau * 0.8)) * 0.5
    fade(x, 0.0002, 0.004)
    return x.astype(np.float32)

def tom(freq=90, dur=0.5, at=0.16, drive=1.4):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = freq * (1 + 0.6 * np.exp(-t / 0.04))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / at)
    x += lp(noise(n), 400) * np.exp(-t / 0.04) * 0.4
    x = np.tanh(drive * x) * 0.85
    fade(x, 0.0005, 0.03)
    return x.astype(np.float32)

def impact(dur=4.0, f0=72, f1=30, at=0.85, bright=0.5, drive=1.5, tail=0.3):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.22)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / at)
    thud = lp(noise(n), 200) * np.exp(-t / 0.16) * 1.0
    crash = hp(noise(n), 2500) * np.exp(-t / 0.55) * bright * 0.32
    rumble = lp(noise(n), 90) * np.exp(-t / (at * 1.3)) * 0.5
    x = np.tanh(drive * (sub + thud + crash + rumble))
    fade(x, 0.001, tail)
    return x.astype(np.float32)

def crash(dur=2.6, tau=0.55, fc=3200, gain=1.0):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    x = hp(noise(n), fc) * np.exp(-t / tau) + bp(noise(n), 5000, 12000) * np.exp(-t / (tau * 0.4)) * 0.5
    fade(x, 0.001, 0.2)
    return (x * gain).astype(np.float32)

def revcym(dur=2.4, fc=3500, tau=0.4):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    u = t / dur
    x = hp(noise(n), fc) * np.exp(-(dur - t) / tau) * (u ** 1.6)
    fade(x, 0.01, 0.004)
    return x.astype(np.float32)

def riser(dur=4.8, f0=170, f1=1500, noise_gain=0.5, tone_gain=0.5, trem_rate=10.0):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    u = t / dur
    env = u ** 2.4
    f = f0 * (f1 / f0) ** (u ** 1.3)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = 2 * ((ph / (2 * np.pi)) % 1.0) - 1.0 + 0.4 * np.sin(1.5 * ph)
    tone = lp(tone.astype(np.float32), 3000) * 0.22
    nz = noise(n)
    nz_sw = lp(nz, 700) * (1 - u) * 0.6 + hp(nz, 2800) * u
    trem = 1 + 0.22 * np.sin(2 * np.pi * (4 + trem_rate * u) * t)
    x = (tone * tone_gain + nz_sw * noise_gain) * env * trem
    fade(x, 0.01, 0.012)
    return x.astype(np.float32)

def sub_drone(midi, dur, gain=1.0, attack=2.0, release=2.0, harm=0.25):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = hz(midi)
    x = np.sin(2 * np.pi * f * t) + harm * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.sin(2 * np.pi * 3 * f * t + 0.5)
    e = np.ones(n, dtype=np.float32)
    na = min(int(attack * SR), n)
    nr = min(int(release * SR), n)
    e[:na] = np.linspace(0, 1, na, dtype=np.float32) ** 1.5
    e[n - nr:] *= np.linspace(1, 0, nr, dtype=np.float32) ** 1.5
    return (x * e * gain * 0.5).astype(np.float32)

def bass_note(midi, dur, bright=0.5, sub=0.6, drive=1.5, rel=0.03):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = hz(midi)
    s1 = 2 * ((f * t) % 1.0) - 1
    s2 = 2 * ((f * 1.006 * t + 0.31) % 1.0) - 1
    raw = (0.6 * s1 + 0.4 * s2).astype(np.float32)
    dark = lp(raw, 170)
    brt = lp(raw, 320 + 2000 * bright)
    x = dark * (1 - bright) + brt * bright * 0.95 + sub * np.sin(2 * np.pi * f * t)
    e = adsr(n, 0.004, 0.09, 0.78, rel)
    x = np.tanh(drive * x * 0.85) * e * 0.62
    return x.astype(np.float32)

def pluck(midi, dur=0.34, bright=0.8, dec=0.07, K=10, phase=0.0, wave='saw'):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = hz(midi)
    x = np.zeros(n, dtype=np.float32)
    hd = 0.35 + (1 - bright) * 1.0
    for k in range(1, K + 1):
        if k * f > 15000:
            break
        amp = (1.0 / k) * np.exp(-t * (1.0 / dec) * (1 + k * hd))
        if wave == 'sq' and k % 2 == 0:
            continue
        x += amp * np.sin(2 * np.pi * k * f * t + 0.37 * k + phase)
    x *= (1 - np.exp(-t / 0.0025))
    fade(x, 0.0, 0.006)
    return (x * 0.9).astype(np.float32)

def lead_note(midi, dur, bright=0.6, det=0.009, vib=0.0, attack=0.012, release=0.09, gain=0.5, sub=0.25):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f = hz(midi)
    if vib:
        f = f * (1 + vib * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.18) / 0.35, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.zeros(n, dtype=np.float32)
    for d in (-2 * det, -det, 0.0, det, 2 * det):
        x += 2 * (((ph * (1 + d)) / (2 * np.pi)) % 1.0) - 1
    x = lp(x * 0.2, 800 + 3600 * bright) + sub * np.sin(ph)
    e = adsr(n, attack, 0.12, 0.82, release)
    return (x * e * gain).astype(np.float32)

def pad_chord(notes, dur, cutoff=1400, attack=1.0, release=1.4, det=0.007, gain=0.2, voices=(-1, 0, 1)):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    for m in notes:
        f = hz(m)
        for i, v in enumerate(voices):
            d = 1 + v * det
            s = (2 * ((f * d * t + 0.13 * i) % 1.0) - 1).astype(np.float32)
            p = v * 0.75
            L += s * math.cos((p + 1) * math.pi / 4)
            R += s * math.sin((p + 1) * math.pi / 4)
    L = lp(L, cutoff, 2)
    R = lp(R, cutoff, 2)
    e = np.ones(n, dtype=np.float32)
    na = min(int(attack * SR), n)
    nr = min(int(release * SR), n)
    e[:na] = np.linspace(0, 1, na, dtype=np.float32) ** 1.6
    e[n - nr:] *= np.linspace(1, 0, nr, dtype=np.float32) ** 1.6
    out = np.stack([L, R], 1) * (e * gain / max(1, len(notes)))[:, None]
    return out.astype(np.float32)

# ----------------------------------------------------------------------------
# Soundfont track renderer (GeneralUser GS via tinysoundfont)
# ----------------------------------------------------------------------------
def render_sf(notes, program, bank=0, tail=3.5, pan=0.0, vel_scale=1.0, release=0.0, pitch_bend=0.0):
    """notes: list of (t_sec, dur_sec, midi_key, velocity 1..127). Returns (start_sample, stereo float32 array)."""
    if not notes:
        return 0, None
    s = tinysoundfont.Synth(samplerate=SR)
    sfid = s.sfload(SF_PATH)
    s.program_select(0, sfid, bank, program)
    if release:
        s.control_change(0, 72, int(release))
    if pitch_bend:
        s.pitchbend(0, int(8192 + pitch_bend * 8191))
    evs = []
    last_on = 0.0
    for (t, d, k, v) in notes:
        t = max(0.0, float(t))
        d = max(0.02, float(d))
        v = int(max(1, min(127, round(v * vel_scale))))
        evs.append((t, 0, k, v))
        evs.append((t + d, 1, k, 0))
        last_on = max(last_on, t + d)
    evs.sort(key=lambda e: (e[0], e[1]))
    t_start = max(0.0, evs[0][0] - 0.02)
    t_end = min(DUR, last_on + tail)
    CH = 128
    nfr = int((t_end - t_start) * SR)
    nch = (nfr + CH - 1) // CH
    out = np.zeros((nch * CH, 2), dtype=np.float32)
    ei = 0
    ne = len(evs)
    for i in range(nch):
        ct0 = t_start + i * CH / SR
        ct1 = ct0 + CH / SR
        while ei < ne and evs[ei][0] < ct1:
            e = evs[ei]
            if e[1] == 0:
                s.noteon(0, e[2], e[3])
            else:
                s.noteoff(0, e[2])
            ei += 1
        b = s.generate(CH)
        out[i * CH:(i + 1) * CH] = np.frombuffer(b, dtype=np.float32).reshape(-1, 2)
    nz = np.flatnonzero(np.abs(out).max(axis=1) > 1e-4)
    if len(nz):
        out = out[:nz[-1] + 1]
    if pan:
        gl = math.cos((pan + 1) * math.pi / 4) * math.sqrt(2)
        gr = math.sin((pan + 1) * math.pi / 4) * math.sqrt(2)
        out = out * np.array([gl, gr], dtype=np.float32)
    s.sounds_off(0)
    return int(round(t_start * SR)), out

def play_sf(bus, notes, program, gain=1.0, rev=0.0, bank=0, tail=3.5, pan=0.0, vel_scale=1.0, release=0.0):
    s0, arr = render_sf(notes, program, bank=bank, tail=tail, pan=pan, vel_scale=vel_scale, release=release)
    if arr is None:
        return
    n = min(len(arr), N - s0)
    if n <= 0:
        return
    BUS[bus][s0:s0 + n] += arr[:n] * gain
    if rev:
        BUS['rev'][s0:s0 + n] += arr[:n] * (gain * rev)

# ----------------------------------------------------------------------------
# Harmony
# ----------------------------------------------------------------------------
# chord name -> (bass midi in C2..B2, 4-note voicing around C3..G4)
CH = {
    'F':  (41, [53, 57, 60, 65]),
    'Dm': (38, [50, 53, 57, 62]),
    'Bb': (46, [53, 58, 62, 65]),
    'C':  (36, [48, 52, 55, 60]),
    'Am': (45, [52, 57, 60, 64]),
    'G':  (43, [55, 59, 62, 67]),
    'Em': (40, [52, 55, 59, 64]),
    'D':  (38, [50, 54, 57, 62]),
    'A':  (45, [52, 57, 61, 64]),
    'Bm': (47, [54, 59, 62, 66]),
    'Gm': (43, [55, 58, 62, 67]),
    'C#': (37, [49, 53, 56, 61]),
    'E':  (40, [52, 56, 59, 64]),
}

def prog(start, end, pattern):
    """pattern: list of (chord_name, n_bars) cycled from start until end."""
    out = []
    b = start
    i = 0
    while b < end - 1e-9:
        name, nb = pattern[i % len(pattern)]
        nb = min(nb, end - b)
        out.append((b, nb, name))
        b += nb
        i += 1
    return out

def chord_notes(name, octave=0, n=4):
    v = CH[name][1]
    return [m + 12 * octave for m in v[:n]]

def arp_pool(name, octs=(0, 1)):
    out = []
    for o in octs:
        out += [m + 12 * o for m in CH[name][1]]
    return out

# main motif (scale degrees 3 5 1' 7 | 6 5 2 5 | 6 1' 3' 2' | 1' 6 5 (6 7)), as (beat, dur_beats, semitone offset from tonic)
MOTIF_MAJOR = [(0, 1.5, 4), (1.5, 0.5, 7), (2, 1.0, 12), (3, 1.0, 11),
               (4, 1.5, 9), (5.5, 0.5, 7), (6, 1.0, 2), (7, 1.0, 7),
               (8, 1.5, 9), (9.5, 0.5, 12), (10, 1.0, 16), (11, 1.0, 14),
               (12, 1.5, 12), (13.5, 0.5, 9), (14, 1.0, 7), (15, 0.5, 9), (15.5, 0.5, 11)]
MOTIF_MINOR = [(0, 1.5, 3), (1.5, 0.5, 7), (2, 1.0, 12), (3, 1.0, 10),
               (4, 1.5, 8), (5.5, 0.5, 7), (6, 1.0, 2), (7, 1.0, 7),
               (8, 1.5, 8), (9.5, 0.5, 12), (10, 1.0, 15), (11, 1.0, 14),
               (12, 1.5, 12), (13.5, 0.5, 8), (14, 1.0, 7), (15, 0.5, 8), (15.5, 0.5, 10)]

def motif_notes(start_bar, tonic, motif=MOTIF_MAJOR, transpose=0, vel=90, gate=0.92, repeat=1, scale_vel=None):
    """Returns list of (t, dur, key, vel) for a motif starting at bar `start_bar`."""
    notes = []
    for r in range(repeat):
        for (b, d, off) in motif:
            t = T(start_bar, b + 16 * r)
            v = vel
            if scale_vel:
                v = vel * scale_vel(b + 16 * r)
            notes.append((t, d * BEAT * gate, tonic + off + transpose, v))
    return notes

def chord_seq(seq, bars):
    """seq: list of (chord_name, n_bars); returns list of (start_bar, n_bars, name)."""
    out = []
    b = 0
    for name, nb in seq:
        out.append((bars + b, nb, name))
        b += nb
    return out

# ----------------------------------------------------------------------------
# Pattern players
# ----------------------------------------------------------------------------
K_SOFT = lambda: kick(f0=125, f1=50, pt=0.03, at=0.11, click=0.10, drive=1.15)
K_MID  = lambda: kick(f0=150, f1=48, pt=0.027, at=0.14, click=0.35, drive=1.6)
K_HARD = lambda: kick(f0=175, f1=46, pt=0.022, at=0.17, click=0.75, drive=2.3, dur=0.55)
SN_SOFT = lambda: snare(dur=0.2, tone=180, ntau=0.06, drive=1.1, clap=True, body_g=0.35)
SN_HARD = lambda: snare(dur=0.26, tone=200, ntau=0.085, drive=1.8, clap=True, body_g=0.65)
H_CLOSED = lambda: hat(dur=0.05, tau=0.016, fc=7500)
H_OPEN = lambda: hat(dur=0.24, tau=0.075, fc=6500)

def play_drums(b0, b1, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.8, snare_gain=0.42, hat_gain=0.1,
               open_hat=None, open_gain=0.13, shaker=0.0, kick_fn=K_MID, snare_fn=SN_HARD, hat_fn=H_CLOSED,
               skip_bars=(), kick_pat=None, hat_div=16, snare_bars=None, rev_sn=0.14, kick_bars=None):
    k = kick_fn(); s = snare_fn() if snares else None; h = hat_fn() if hats else None
    ho = H_OPEN() if open_hat else None; sh = shaker_fn() if shaker else None
    for b in range(b0, b1):
        if b in skip_bars:
            continue
        kp = kick_pat(b) if callable(kick_pat) else (kick_pat if kick_pat is not None else kicks)
        for p in kp:
            add('drums', T(b, p), k, kick_gain)
        for p in snares:
            if snare_bars is not None and (b % 4) not in snare_bars:
                continue
            add('drums', T(b, p), s, snare_gain, rev=rev_sn, pan=0.05)
        if h is not None:
            nsteps = int(4 * hats)
            for i in range(nsteps):
                beat = i * 4.0 / hats
                if hat_div == 16 and hats == 16:
                    acc = 1.0 if i % 4 == 0 else (0.62 if i % 2 == 0 else 0.40)
                else:
                    acc = 1.0 if i % 2 == 0 else 0.55
                add('drums', T(b, beat), h, hat_gain * acc, pan=-0.18 + 0.36 * ((i * 7) % 5) / 4)
        if ho is not None:
            for p in open_hat:
                add('drums', T(b, p), ho, open_gain, pan=0.15)
        if sh is not None:
            for i in range(16):
                acc = 1.0 if i % 4 == 2 else 0.55
                add('drums', T(b, i * 0.25), sh, shaker * acc, pan=-0.3)

def shaker_fn():
    return shaker()

def roll(t0, t1, d0=8, d1=32, gain=0.4, fn=None, rev=0.12):
    fn = fn or (lambda: snare(dur=0.13, tone=190, ntau=0.035, drive=1.3, clap=False, body_g=0.25))
    segs = [(t0, t0 + (t1 - t0) * 0.34, d0), (t0 + (t1 - t0) * 0.34, t0 + (t1 - t0) * 0.68, int(round((d0 + d1) / 2))), (t0 + (t1 - t0) * 0.68, t1, d1)]
    for (a, b, div) in segs:
        step = BEAT * 4.0 / div
        tt = a
        while tt < b - 1e-6:
            u = (tt - t0) / max(1e-6, (t1 - t0))
            add('drums', tt, fn(), gain * (0.35 + 0.65 * u), rev=rev, pan=0.1 * math.sin(tt * 3))
            tt += step

def timp_roll(t0, t1, keys=(38, 45), div=16, vel=80, gain=1.0, rev=0.3, accel=1.0):
    notes = []
    tt = t0
    step = BEAT * 4.0 / div
    i = 0
    while tt < t1 - 1e-6:
        u = (tt - t0) / max(1e-6, (t1 - t0))
        notes.append((tt, step * 0.9, keys[i % len(keys)], vel * (0.45 + 0.55 * u)))
        tt += step / (1 + (accel - 1) * u)
        i += 1
    play_sf('sf', notes, 47, gain=gain, rev=rev, tail=2.5)

def play_pad(pattern, cutoff=1400, gain=0.45, attack=0.3, release=0.7, rev=0.45, octave_up=0, skip=None, cutoff_fn=None):
    for (sb, nb, name) in pattern:
        if skip and skip(sb):
            continue
        notes = chord_notes(name, octave_up)
        c = cutoff_fn(sb) if cutoff_fn else cutoff
        add('music', T(sb), pad_chord(notes, nb * BAR + release * 0.5, cutoff=c, attack=attack, release=release, gain=0.5), gain, rev=rev)

def play_bass(pattern, style='8th', bright=0.5, gain=0.95, skip=None, steps=None, octave=0):
    for (sb, nb, name) in pattern:
        root = CH[name][0] + octave
        for b in range(sb, sb + nb):
            if skip and skip(b):
                continue
            if style == 'long':
                add('music', T(b), bass_note(root, BAR * 0.96, bright=bright * 0.7, sub=0.75), gain)
            elif style == '8th':
                st = steps or [0, 0, 0, 12, 0, 0, 12, 0]
                for k in range(8):
                    add('music', T(b, k * 0.5), bass_note(root + st[k % len(st)], 0.26, bright=bright, sub=0.55), gain * (1.0 if k % 2 == 0 else 0.88))
            elif style == '16th':
                st = steps or [0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 7]
                for k in range(16):
                    add('music', T(b, k * 0.25), bass_note(root + st[k % len(st)], 0.13, bright=bright, sub=0.5, rel=0.015), gain * (1.0 if k % 4 == 0 else 0.82))
            elif style == 'offbeat':
                add('music', T(b, 0.0), bass_note(root, 0.24, bright=bright * 0.8, sub=0.7), gain * 0.9)
                for k in (1, 2, 3):
                    add('music', T(b, k + 0.5), bass_note(root + 12, 0.24, bright=bright, sub=0.45), gain)
                add('music', T(b, 1.5), bass_note(root + 12, 0.24, bright=bright, sub=0.45), gain)
                add('music', T(b, 2.5), bass_note(root + 12, 0.24, bright=bright, sub=0.45), gain)
                add('music', T(b, 3.5), bass_note(root + 12, 0.24, bright=bright, sub=0.45), gain)
            elif style == 'long8':
                # half-bar root, then 8th pulses
                add('music', T(b), bass_note(root, BAR * 0.48, bright=bright, sub=0.7), gain)
                for k in range(4, 8):
                    add('music', T(b, k * 0.5), bass_note(root + (12 if k in (5, 7) else 0), 0.26, bright=bright, sub=0.55), gain * 0.9)

def play_arp(pattern, shape='updown', div=16, octs=(0, 1), bright=0.8, dec=0.07, gain=0.16, rev=0.25, K=9,
             accent_every=4, pan_w=0.3, transpose=0, skip=None, bright_fn=None, gain_fn=None):
    shapes = {
        'updown': lambda n: list(range(n)) + list(range(n - 2, 0, -1)),
        'updown2': lambda n: list(range(n)) + list(range(n - 1, -1, -1)),
        'trance': lambda n: [0, 2, 4, 2, 1, 3, 5, 3, 2, 4, 6, 4, 3, 5, 7, 5],
        'wave': lambda n: [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 4, 2, 1],
        'pulse': lambda n: [0, 0, 4, 0, 2, 0, 4, 0, 0, 0, 4, 0, 3, 0, 4, 0],
        'spiral': lambda n: [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 3, 5],
    }
    for (sb, nb, name) in pattern:
        if skip and skip(sb):
            continue
        pool = arp_pool(name, octs)
        n = len(pool)
        idx = shapes[shape](n)
        b_ = bright_fn(sb) if bright_fn else bright
        g_ = gain_fn(sb) if gain_fn else gain
        for k in range(4 * div):
            beat = k * 4.0 / div
            m = pool[idx[k % len(idx)] % n] + transpose
            v = 1.0 if k % accent_every == 0 else 0.72
            sig = pluck(m, dur=0.95 * (4.0 / div) * BEAT + 0.14, bright=b_, dec=dec, K=K, phase=0.7 * (k % 5))
            pan = pan_w * math.sin(k * 0.9 + sb * 0.7)
            add('music', T(sb, beat), sig, g_ * v, rev=rev, pan=pan)

def piano_arps(pattern, div=8, shape='updown', vel=60, gain=1.0, octs=(0, 1), rev=0.35, dur=1.8, skip=None):
    notes = []
    for (sb, nb, name) in pattern:
        pool = arp_pool(name, octs)
        n = len(pool)
        idx = list(range(n)) + list(range(n - 2, 0, -1))
        for b in range(sb, sb + nb):
            if skip and skip(b):
                continue
            for k in range(4 * div):
                beat = k * 4.0 / div
                m = pool[idx[(k + (b - sb) * 3) % len(idx)]]
                v = vel * (1.0 if k % div == 0 else 0.76)
                notes.append((T(b, beat), dur, m, v))
    play_sf('sf', notes, 0, gain=gain, rev=rev)

def sf_pad(pattern, program, gain=0.45, rev=0.4, vel=72, octave=12, voices=4, dur_pad=0.1, skip=None):
    notes = []
    for (sb, nb, name) in pattern:
        if skip and skip(sb):
            continue
        for m in chord_notes(name)[:voices]:
            notes.append((T(sb), nb * BAR + dur_pad, m + octave, vel))
    play_sf('sf', notes, program, gain=gain, rev=rev)

def sf_melody(start_bar, tonic, program, motif=MOTIF_MAJOR, vel=95, gain=0.8, rev=0.35, transpose=0, gate=0.95, repeat=1, pan=0.0, dur_add=0.0):
    notes = motif_notes(start_bar, tonic, motif, transpose=transpose, vel=vel, gate=gate, repeat=repeat)
    if dur_add:
        notes = [(t, d + dur_add, k, v) for (t, d, k, v) in notes]
    play_sf('sf', notes, program, gain=gain, rev=rev, pan=pan)

def sf_chords(pattern, program, gain=0.4, rev=0.35, vel=90, octave=0, dur_scale=0.5, beats=None, skip=None, voices=4):
    """Short chord stabs on given beat positions within each bar of the pattern."""
    notes = []
    for (sb, nb, name) in pattern:
        for b in range(sb, sb + nb):
            if skip and skip(b):
                continue
            for bt in beats:
                for m in chord_notes(name)[:voices]:
                    notes.append((T(b, bt), BEAT * dur_scale, m + octave, vel))
    play_sf('sf', notes, program, gain=gain, rev=rev)

# ----------------------------------------------------------------------------
# 00  OPEN  (bars 0-20)
# ----------------------------------------------------------------------------
def sec_open():
    add('fx', 0.0, sub_drone(41, 48.0, gain=0.32, attack=5.0, release=3.0), 1.0)
    n = int(9.6 * SR)
    t = np.arange(n, dtype=np.float32) / SR
    add('fx', 0.0, lp(noise(n), 900) * (t / 9.6) ** 2 * 0.10, 1.0, rev=0.5)
    # typing ticks (0.9 - 2.5 s)
    for i, tt in enumerate(np.arange(0.9, 2.45, 0.125)):
        add('fx', tt + 0.012 * rng.random(), tick(1700 + 500 * rng.random(), tau=0.004, dur=0.03), 0.15, rev=0.25, pan=0.2 * (rng.random() - 0.5))
    # clock ticks from bar 1.5 to bar 4
    k = 0
    tt = T(1.5)
    while tt < T(4) - 1e-6:
        add('fx', tt, tick(2400 if k % 2 == 0 else 1850, tau=0.005, dur=0.035), 0.11 + 0.06 * (k / 20.0), rev=0.3, pan=0.18 if k % 2 else -0.18)
        tt += 0.3
        k += 1
    pat = prog(4, 20, [('F', 4), ('Dm', 4), ('Bb', 4), ('C', 4)])
    for b, g in ((4, 0.80), (8, 0.62), (12, 0.68), (16, 0.62)):
        add('fx', T(b), impact(dur=4.8, f0=66, f1=30, at=1.15, bright=0.42), g, rev=0.45)
    for (sb, nb, name) in pat:
        add('music', T(sb), pad_chord(CH[name][1], nb * BAR + 0.4, cutoff=950 + 110 * (sb - 4), attack=1.3, release=1.6, gain=0.5), 0.5, rev=0.5)
    # piano: motif bars 4-8, 8-12, 16-20
    for (sb, v) in ((4, 76), (8, 66), (16, 72)):
        play_sf('sf', motif_notes(sb, 65, vel=v, gate=1.1), 0, gain=1.0, rev=0.5)
    # left hand roots
    for b, name in ((4, 'F'), (8, 'Dm'), (12, 'Bb'), (16, 'C'), (12 + 2, 'Bb'), (18, 'C')):
        add('sf', T(b), render_piano_root(CH[name][0] + 12, 64, 3.0))
    # piano arps bars 12-16
    piano_arps(prog(12, 16, [('Bb', 1), ('C', 1), ('Bb', 1), ('C', 1)]), div=8, vel=58, gain=1.0, rev=0.5)
    # strings enter bar 12
    for (sb, nb, name) in prog(12, 20, [('Bb', 4), ('C', 4)]):
        play_sf('sf', [(T(sb), nb * BAR + 0.3, m, 62 + 3 * (sb - 12)) for m in chord_notes(name) + [chord_notes(name)[0] + 12]], 49, gain=0.55, rev=0.45)
    # choir from bar 14
    for (sb, nb, name) in prog(14, 20, [('Bb', 2), ('C', 4)]):
        play_sf('sf', [(T(sb), nb * BAR + 0.3, m + 12, 60) for m in chord_notes(name)[:3]], 53, gain=0.5, rev=0.5)
    # bells at title & later
    play_sf('sf', [(T(4, 0.05), 3.0, 89, 70), (T(4, 0.05), 3.0, 96, 58), (T(8), 2.5, 86, 52), (T(12), 2.5, 89, 55), (T(16), 2.5, 84, 55)], 9, gain=0.5, rev=0.55)
    play_sf('sf', [(T(4), 5.0, 65, 80)], 14, gain=0.45, rev=0.5)
    # riser into bar 20
    add('fx', T(18.0), riser(T(20) - T(18.0), f0=160, f1=1400), 0.55, rev=0.35)
    add('fx', T(19.0), revcym(2.4), 0.22, rev=0.3)

def render_piano_root(midi, vel, dur):
    s0, arr = render_sf([(0.0, dur, midi, vel)], 0, tail=0.6)
    return arr

# ----------------------------------------------------------------------------
# 01  LANGUAGE  (bars 20-45)  key F:  F - Dm - Bb - C
# ----------------------------------------------------------------------------
def sec_language():
    P = [('F', 1), ('Dm', 1), ('Bb', 1), ('C', 1)]
    pat = prog(20, 45, P)
    add('fx', T(20), impact(dur=5.0, f0=76, f1=32, at=1.0, bright=0.6), 0.85, rev=0.4)
    add('fx', T(20), crash(3.0, 0.7), 0.22, rev=0.3)
    play_pad(pat, gain=0.46, attack=0.25, release=0.6, rev=0.45, cutoff_fn=lambda sb: 1300 + 14 * (sb - 20), skip=lambda sb: sb >= 44)
    # bass
    for (sb, nb, name) in pat:
        if sb < 28:
            add('music', T(sb), bass_note(CH[name][0], BAR * 0.95, bright=0.2, sub=0.8), 0.85)
        elif sb < 44:
            for k in range(8):
                off = 12 if k in (3, 6) else 0
                add('music', T(sb, k * 0.5), bass_note(CH[name][0] + off, 0.26, bright=0.45, sub=0.5), 0.95 * (1.0 if k % 2 == 0 else 0.88))
    play_drums(20, 28, kicks=(0, 2), snares=(), hats=8, kick_gain=0.52, hat_gain=0.07, shaker=0.075, kick_fn=K_SOFT)
    play_drums(28, 44, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.62, snare_gain=0.26, hat_gain=0.085,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.075, kick_fn=K_SOFT)
    play_arp(prog(24, 44, P), shape='updown', div=16, bright_fn=lambda sb: 0.58 + 0.012 * (sb - 24), dec=0.07, gain=0.155, rev=0.3)
    piano_arps(prog(20, 36, P), div=8, vel=56, gain=0.95, rev=0.4)
    # strings carry the motif
    sf_melody(28, 65, 48, vel=84, gain=0.55)
    sf_melody(32, 65, 48, vel=88, gain=0.60)
    sf_melody(36, 77, 48, vel=86, gain=0.58, transpose=-12)   # octave doubling colour
    sf_melody(36, 77, 49, vel=78, gain=0.50)
    # strings pad + choir
    sf_pad(prog(28, 44, P), 49, gain=0.42, rev=0.4, vel=68, octave=12, voices=4)
    sf_pad(prog(32, 44, P), 53, gain=0.44, rev=0.45, vel=64, octave=12, voices=3)
    # harp glints
    harp = []
    for (sb, nb, name) in prog(24, 44, P):
        pool = arp_pool(name, (1, 2))
        for k in (0, 3, 6, 10, 13):
            harp.append((T(sb, k * 0.25), 1.2, pool[(k * 3 + sb) % len(pool)], 72))
    play_sf('sf', harp, 46, gain=0.5, rev=0.45, pan=0.25)
    # build into attention
    add('fx', T(43.3), riser(T(45) - T(43.3), f0=200, f1=1500), 0.55, rev=0.3)
    add('fx', T(43.6), revcym(2.4), 0.2, rev=0.3)
    roll(T(44.4), T(45), 8, 32, gain=0.36)

# ----------------------------------------------------------------------------
# 02  ATTENTION  (bars 45-70)  key Dm:  Dm - Bb - F - C
# ----------------------------------------------------------------------------
def sec_attention():
    P = [('Dm', 1), ('Bb', 1), ('F', 1), ('C', 1)]
    pat = prog(45, 70, P)
    add('fx', T(45), impact(dur=5.0, f0=78, f1=34, at=0.9, bright=0.65), 0.9, rev=0.4)
    add('fx', T(45), crash(3.0, 0.7), 0.25, rev=0.3)
    add('fx', T(57), impact(dur=4.5, f0=72, f1=32, at=0.9, bright=0.5), 0.7, rev=0.4)
    add('fx', T(57), crash(2.6, 0.6), 0.2, rev=0.3)
    add('fx', T(64), impact(dur=4.5, f0=64, f1=30, at=1.0, bright=0.4), 0.65, rev=0.45)
    # pad
    for (sb, nb, name) in pat:
        if sb >= 68:
            continue
        cut = 1150 if sb < 57 else (1500 if sb < 64 else 2000)
        add('music', T(sb), pad_chord(CH[name][1], nb * BAR + 0.25, cutoff=cut, attack=0.06, release=0.3, gain=0.55), 0.40, rev=0.35)
    # bass
    for (sb, nb, name) in pat:
        root = CH[name][0]
        if sb < 64:
            for k in range(8):
                off = 12 if k in (3, 6) else 0
                add('music', T(sb, k * 0.5), bass_note(root + off, 0.26, bright=0.55, sub=0.55), 0.98 * (1.0 if k % 2 == 0 else 0.86))
        elif sb < 68:
            add('music', T(sb), bass_note(root, BAR * 0.48, bright=0.4, sub=0.75), 0.95)
            add('music', T(sb, 2.5), bass_note(root, BAR * 0.4, bright=0.4, sub=0.75), 0.85)
        else:
            for k in range(8):
                add('music', T(sb, k * 0.5), bass_note(root + (12 if k in (3, 6) else 0), 0.26, bright=0.7, sub=0.5), 1.0)
    # drums 45-64
    play_drums(45, 57, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.74, snare_gain=0.34, hat_gain=0.09, kick_fn=K_MID)
    play_drums(57, 64, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.82, snare_gain=0.40, hat_gain=0.095,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.10, kick_fn=K_HARD)
    # 64-68 half-time with bells
    play_drums(64, 68, kicks=(0, 2.5), snares=(2,), hats=16, kick_gain=0.72, snare_gain=0.34, hat_gain=0.075, kick_fn=K_MID)
    # 68-70 build
    play_drums(68, 70, kicks=(0, 1, 2, 3), snares=(), hats=16, kick_gain=0.8, hat_gain=0.09, kick_fn=K_HARD)
    roll(T(68), T(70), 8, 32, gain=0.42)
    # arps
    play_arp(prog(45, 64, P), shape='trance', div=16, bright=0.82, dec=0.06, gain=0.175, rev=0.25)
    play_arp(prog(64, 68, P), shape='updown', div=16, octs=(1, 2), bright=0.7, dec=0.09, gain=0.13, rev=0.4)
    play_arp(prog(68, 70, P), shape='spiral', div=16, octs=(0, 1, 2), bright=0.9, dec=0.06, gain=0.17, rev=0.25, bright_fn=lambda sb: 0.9)
    # strings staccato ostinato 45-64
    sf_chords(prog(45, 64, P), 48, gain=0.32, rev=0.3, vel=84, octave=12, dur_scale=0.22, beats=(0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5))
    # lead synth 57-64
    for (t, d, k, v) in motif_notes(57, 62, MOTIF_MINOR, vel=1.0, gate=0.9):
        add('music', t, lead_note(k, d, bright=0.62, vib=0.004, gain=0.5), 0.36, rev=0.3, pan=0.0)
    # bells 64-68
    bells = []
    for (sb, nb, name) in prog(64, 68, P):
        pool = arp_pool(name, (1, 2, 3))
        for k in range(16):
            if k % 2 == 0 or k % 8 == 3:
                bells.append((T(sb, k * 0.25), 0.8, pool[(k * 5 + sb) % len(pool)], 66))
    play_sf('sf', bells, 9, gain=0.55, rev=0.5, pan=-0.2)
    # strings pad 64-68
    sf_pad(prog(64, 68, P), 49, gain=0.45, rev=0.45, vel=72, octave=12, voices=4)
    # build into scale
    add('fx', T(68.2), riser(T(70) - T(68.2), f0=180, f1=1600), 0.62, rev=0.3)
    add('fx', T(68.8), revcym(2.6), 0.25, rev=0.3)

# ----------------------------------------------------------------------------
# 03  SCALE  (bars 70-95)  key Bb:  Bb - F - C - Dm
# ----------------------------------------------------------------------------
def sec_scale():
    P = [('Bb', 1), ('F', 1), ('C', 1), ('Dm', 1)]
    pat = prog(70, 95, P)
    for b, g in ((70, 1.0), (76, 0.8), (80, 0.85), (84, 0.85), (88, 0.8)):
        add('fx', T(b), impact(dur=5.0, f0=80, f1=34, at=1.0, bright=0.65), g, rev=0.4)
        add('fx', T(b), crash(3.0, 0.7), 0.26 * g, rev=0.3)
    # pad 70-94
    play_pad(pat, gain=0.45, attack=0.06, release=0.3, rev=0.35, cutoff_fn=lambda sb: 2100 if sb < 84 else (1300 if sb < 88 else 1900), skip=lambda sb: sb >= 94)
    # bass
    for (sb, nb, name) in pat:
        root = CH[name][0]
        if sb < 84 or sb >= 88:
            if sb >= 94:
                continue
            br = 0.62 if sb < 84 else 0.68
            for k in range(8):
                off = 12 if k in (3, 6) else 0
                add('music', T(sb, k * 0.5), bass_note(root + off, 0.26, bright=br, sub=0.55), 1.0 * (1.0 if k % 2 == 0 else 0.86))
        else:
            add('music', T(sb), bass_note(root, BAR * 0.96, bright=0.3, sub=0.8), 0.9)
    # drums
    play_drums(70, 84, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.86, snare_gain=0.42, hat_gain=0.10,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.11, kick_fn=K_HARD)
    # 84-88 breakdown
    play_drums(84, 88, kicks=(0,), snares=(), hats=8, kick_gain=0.6, hat_gain=0.06, shaker=0.07, kick_fn=K_SOFT)
    play_drums(88, 94, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.86, snare_gain=0.42, hat_gain=0.10,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.11, kick_fn=K_HARD)
    # 94-95 stop: roll + riser
    roll(T(92.5), T(94), 16, 32, gain=0.38)
    roll(T(94), T(95), 32, 32, gain=0.42)
    add('fx', T(93.6), riser(T(95) - T(93.6), f0=220, f1=1800), 0.66, rev=0.3)
    add('fx', T(94), revcym(2.4), 0.28, rev=0.3)
    # arps
    play_arp(prog(70, 84, P), shape='trance', div=16, bright=0.85, dec=0.06, gain=0.17, rev=0.25)
    play_arp(prog(88, 94, P), shape='trance', div=16, bright=0.9, dec=0.06, gain=0.17, rev=0.25)
    # strings ostinato 16ths
    sf_chords(prog(70, 84, P), 48, gain=0.34, rev=0.3, vel=90, octave=12, dur_scale=0.22, beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75))
    sf_chords(prog(88, 94, P), 48, gain=0.34, rev=0.3, vel=92, octave=12, dur_scale=0.22, beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75))
    # strings + choir pads
    sf_pad(prog(70, 84, P), 49, gain=0.46, rev=0.4, vel=80, octave=12, voices=4)
    sf_pad(prog(84, 88, P), 52, gain=0.55, rev=0.45, vel=82, octave=12, voices=4)
    sf_pad(prog(70, 84, P), 52, gain=0.42, rev=0.45, vel=78, octave=12, voices=4)
    sf_pad(prog(88, 94, P), 52, gain=0.42, rev=0.45, vel=80, octave=12, voices=4)
    sf_pad(prog(88, 94, P), 49, gain=0.44, rev=0.4, vel=80, octave=12, voices=4)
    # brass chords on bar starts
    sf_chords(prog(70, 84, P), 61, gain=0.40, rev=0.35, vel=104, octave=0, dur_scale=0.9, beats=(0,), voices=4)
    sf_chords(prog(88, 94, P), 61, gain=0.40, rev=0.35, vel=106, octave=0, dur_scale=0.9, beats=(0,), voices=4)
    # brass melody (Bb major, tonic 70 = Bb4)
    sf_melody(70, 70, 61, vel=108, gain=0.62, rev=0.35)
    sf_melody(74, 70, 61, vel=110, gain=0.62, rev=0.35)
    sf_melody(78, 70, 61, vel=108, gain=0.60, rev=0.35)
    sf_melody(82, 70, 61, vel=104, gain=0.56, rev=0.35, repeat=1)  # 82-84 first half of motif only? (plays full, cut by section? keep)
    # piano arps in breakdown
    piano_arps(prog(84, 88, P), div=8, vel=68, gain=1.0, rev=0.45)
    # timpani accents + roll
    for b, k in ((70, 46), (76, 46), (80, 48), (84, 46), (88, 46)):
        play_sf('sf', [(T(b), 0.5, k, 100)], 47, gain=0.6, rev=0.35, tail=2.0)
    timp_roll(T(94), T(95), keys=(46, 41), div=16, vel=104, gain=0.62, rev=0.35, accel=1.5)

# ----------------------------------------------------------------------------
# 04  TIME  (bars 95-120)  key Dm:  Dm - C - Bb - C
# ----------------------------------------------------------------------------
def sec_time():
    P = [('Dm', 1), ('C', 1), ('Bb', 1), ('C', 1)]
    pat = prog(95, 120, P)
    add('fx', T(95), impact(dur=5.0, f0=76, f1=32, at=1.0, bright=0.55), 0.9, rev=0.4)
    add('fx', T(95), crash(3.0, 0.7), 0.22, rev=0.3)
    for b in (98, 100, 102, 104, 106, 108, 110):
        add('fx', T(b), impact(dur=3.2, f0=70, f1=34, at=0.6, bright=0.45), 0.55, rev=0.35)
        add('fx', T(b), crash(2.0, 0.45), 0.13, rev=0.3)
    add('fx', T(119), impact(dur=4.0, f0=74, f1=32, at=0.8, bright=0.6), 0.8, rev=0.4)
    # clock ticks 95-110 (8ths) then fade under
    k = 0
    tt = T(95)
    while tt < T(110) - 1e-6:
        g = 0.16 if tt < T(98) else 0.09
        add('fx', tt, tick(2500 if k % 2 == 0 else 1900, tau=0.005, dur=0.035), g, rev=0.25, pan=0.25 if k % 2 else -0.25)
        tt += 0.3
        k += 1
    # pad
    play_pad(pat, gain=0.42, attack=0.06, release=0.3, rev=0.35, cutoff_fn=lambda sb: 1300 + (10 * (sb - 95) if sb < 110 else 1700), skip=lambda sb: sb >= 119)
    # bass
    for (sb, nb, name) in pat:
        if sb >= 119:
            continue
        root = CH[name][0]
        br = 0.4 if sb < 98 else (0.5 + 0.02 * min(12, sb - 98))
        for k in range(8):
            off = 12 if k in (3, 6) else 0
            add('music', T(sb, k * 0.5), bass_note(root + off, 0.26, bright=br, sub=0.55), 0.96 * (1.0 if k % 2 == 0 else 0.86))
    # drums
    play_drums(95, 98, kicks=(0, 2), snares=(), hats=16, kick_gain=0.6, hat_gain=0.075, kick_fn=K_SOFT)
    play_drums(98, 110, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.8, snare_gain=0.38, hat_gain=0.095, open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.09, kick_fn=K_MID)
    play_drums(110, 119, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.86, snare_gain=0.42, hat_gain=0.10, open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.10, kick_fn=K_HARD)
    play_drums(119, 120, kicks=(0, 1, 2, 3), snares=(), hats=16, kick_gain=0.86, hat_gain=0.10, kick_fn=K_HARD)
    roll(T(118), T(120), 16, 32, gain=0.42)
    # arp main
    play_arp(prog(95, 119, P), shape='wave', div=16, bright_fn=lambda sb: 0.55 + 0.03 * min(14, sb - 95), dec=0.06, gain_fn=lambda sb: 0.11 if sb < 98 else 0.17, rev=0.25)
    # epoch layers (2 bars each)
    # 98 fire: taiko
    tk = []
    for b in (98, 99):
        for (bt, v) in ((0, 112), (1.5, 84), (2, 100), (3, 80), (3.5, 92)):
            tk.append((T(b, bt), 0.4, 45, v))
    play_sf('sf', tk, 116, gain=0.6, rev=0.35, tail=1.5)
    # 100 writing: harp arps
    harp = []
    for (sb, nb, name) in prog(100, 102, P):
        pool = arp_pool(name, (1, 2))
        for k in range(16):
            harp.append((T(sb, k * 0.25), 0.9, pool[(k * 3 + sb) % len(pool)], 76))
    play_sf('sf', harp, 46, gain=0.55, rev=0.4, pan=0.3)
    # 102 print: mechanical 16th ticks
    for b in (102, 103):
        for k in range(16):
            add('fx', T(b, k * 0.25), tick(3200 if k % 4 == 0 else 2600, tau=0.004, dur=0.03), 0.16 if k % 4 == 0 else 0.09, rev=0.2, pan=-0.3)
    # 104 light: brighter arp octave up + electric piano
    play_arp(prog(104, 106, P), shape='updown', div=16, octs=(1, 2), bright=0.95, dec=0.06, gain=0.14, rev=0.3)
    # 106 silicon: crystal + glock arps
    cr = []
    for (sb, nb, name) in prog(106, 108, P):
        pool = arp_pool(name, (2, 3))
        for k in range(16):
            if k % 2 == 0:
                cr.append((T(sb, k * 0.25), 0.7, pool[(k * 5) % len(pool)], 74))
    play_sf('sf', cr, 98, gain=0.5, rev=0.5, pan=-0.25)
    # 108 network: strings ostinato
    sf_chords(prog(108, 119, P), 48, gain=0.32, rev=0.3, vel=88, octave=12, dur_scale=0.22, beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75))
    sf_pad(prog(98, 119, P), 49, gain=0.4, rev=0.4, vel=72, octave=12, voices=4)
    # lead synth 104-112 (D minor motif)
    for (t, d, k, v) in motif_notes(104, 62, MOTIF_MINOR, vel=1.0, gate=0.9, repeat=2):
        if t >= T(112):
            break
        add('music', t, lead_note(k, d, bright=0.6, vib=0.004, gain=0.5), 0.34, rev=0.3)
    # counter ticking accelerates 114-119 (rising pitch)
    k = 0
    tt = T(114)
    while tt < T(119) - 1e-6:
        u = (tt - T(114)) / (T(119) - T(114))
        add('fx', tt, tick(2200 + 1800 * u, tau=0.004, dur=0.03), 0.08 + 0.12 * u, rev=0.25, pan=0.3 * math.sin(k))
        tt += 0.3 * (1 - 0.55 * u)
        k += 1
    add('fx', T(116.5), riser(T(120) - T(116.5), f0=170, f1=1700), 0.62, rev=0.3)
    add('fx', T(119), revcym(2.4), 0.28, rev=0.3)

# ----------------------------------------------------------------------------
# 05  MIND  (bars 120-143)  key F:  F - Am - Dm - Bb
# ----------------------------------------------------------------------------
def sec_mind():
    P = [('F', 1), ('Am', 1), ('Dm', 1), ('Bb', 1)]
    pat = prog(120, 143, P)
    add('fx', T(120), impact(dur=5.5, f0=62, f1=30, at=1.3, bright=0.3), 0.75, rev=0.5)
    add('fx', T(120), sub_drone(41, T(143) - T(120), gain=0.32, attack=2.0, release=2.0), 1.0)
    # pad
    for (sb, nb, name) in pat:
        if sb >= 141:
            continue
        cut = 1000 if sb < 128 else (1250 if sb < 136 else 1600)
        add('music', T(sb), pad_chord(CH[name][1], nb * BAR + 0.3, cutoff=cut, attack=0.5, release=0.6, gain=0.5), 0.44, rev=0.5)
    # glass bells 120-136
    bells = []
    for (sb, nb, name) in prog(120, 136, P):
        pool = arp_pool(name, (2, 3))
        for k in range(16):
            if k % 4 == 0 or k % 8 == 3 or k % 8 == 6:
                bells.append((T(sb, k * 0.25), 0.9, pool[(k * 5 + sb * 3) % len(pool)], 62 if sb < 128 else 68))
    play_sf('sf', bells, 98, gain=0.48, rev=0.55, pan=0.2)
    play_sf('sf', [(T(120), 3.5, 89, 64), (T(124), 3.5, 84, 60), (T(128), 3.5, 86, 60)], 9, gain=0.42, rev=0.55, pan=-0.2)
    # piano
    play_sf('sf', motif_notes(120, 65, vel=70, gate=1.1), 0, gain=1.0, rev=0.55)
    piano_arps(prog(124, 128, P), div=8, vel=54, gain=0.95, rev=0.5)
    play_sf('sf', motif_notes(128, 65, vel=64, gate=1.05), 0, gain=1.0, rev=0.55)
    piano_arps(prog(130, 143, P), div=8, vel=58, gain=0.95, rev=0.5)
    # soft groove 128-140
    play_drums(128, 136, kicks=(0, 2.5), snares=(2,), hats=8, kick_gain=0.62, snare_gain=0.24, hat_gain=0.07, shaker=0.06, kick_fn=K_SOFT, snare_fn=SN_SOFT)
    play_drums(136, 139, kicks=(), snares=(), hats=0, kick_gain=0.0, hat_gain=0.0, shaker=0.0)
    play_drums(139, 141, kicks=(0, 1, 2, 3), snares=(), hats=16, kick_gain=0.78, hat_gain=0.09, kick_fn=K_MID)
    play_drums(141, 143, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.84, snare_gain=0.4, hat_gain=0.1, kick_fn=K_HARD)
    for (sb, nb, name) in pat:
        if 128 <= sb < 136:
            add('music', T(sb), bass_note(CH[name][0], BAR * 0.96, bright=0.25, sub=0.8), 0.85)
        elif 139 <= sb < 143:
            for k in range(8):
                add('music', T(sb, k * 0.5), bass_note(CH[name][0] + (12 if k in (3, 6) else 0), 0.26, bright=0.5, sub=0.55), 0.95)
    play_arp(prog(132, 139, P), shape='updown', div=16, bright=0.55, dec=0.09, gain=0.12, rev=0.4)
    play_arp(prog(139, 143, P), shape='trance', div=16, bright_fn=lambda sb: 0.7 + 0.06 * (sb - 139), dec=0.07, gain=0.16, rev=0.3)
    # strings & choir
    sf_pad(prog(128, 141, P), 49, gain=0.44, rev=0.45, vel=70, octave=12, voices=4)
    sf_pad(prog(128, 141, P), 53, gain=0.42, rev=0.5, vel=62, octave=12, voices=3)
    sf_melody(132, 65, 49, vel=78, gain=0.55, rev=0.45)
    # doubt 136.2-138.8: dissonant cluster + sparse pings
    play_sf('sf', [(T(136.2), T(138.9) - T(136.2), 77, 58), (T(136.2), T(138.9) - T(136.2), 78, 50), (T(136.2), T(138.9) - T(136.2), 84, 46)], 49, gain=0.45, rev=0.55)
    for i, tt in enumerate((T(136.3), T(137.1), T(137.6), T(138.3))):
        play_sf('sf', [(tt, 1.6, [81, 80, 78, 82][i], 60)], 98, gain=0.5, rev=0.6, pan=0.4 * math.sin(i * 2.1))
    # bloom 140.75-143: choir + strings + brass swell
    play_sf('sf', [(T(140.75), T(143) - T(140.75) + 0.1, m + 12, 90) for m in chord_notes('F')], 52, gain=0.62, rev=0.5)
    play_sf('sf', [(T(140.75), T(143) - T(140.75) + 0.1, m + 12, 86) for m in chord_notes('F')] + [(T(140.75), T(143) - T(140.75), 77, 80)], 49, gain=0.5, rev=0.45)
    play_sf('sf', [(T(141.5), T(143) - T(141.5), m, 96) for m in chord_notes('F')], 61, gain=0.42, rev=0.4)
    timp_roll(T(141.4), T(143), keys=(41, 48), div=16, vel=100, gain=0.55, rev=0.35, accel=1.4)
    roll(T(141.8), T(143), 16, 32, gain=0.4)
    add('fx', T(141.2), riser(T(143) - T(141.2), f0=180, f1=1500), 0.58, rev=0.35)
    add('fx', T(142), revcym(2.4), 0.25, rev=0.3)

# ----------------------------------------------------------------------------
# 06  CARE  (bars 143-168)  F: F-C-Dm-Bb  ->  lift to G at bar 156: G-D-Em-C
# ----------------------------------------------------------------------------
def sec_care():
    PF = [('F', 1), ('C', 1), ('Dm', 1), ('Bb', 1)]
    PG = [('G', 1), ('D', 1), ('Em', 1), ('C', 1)]
    patF = prog(143, 156, PF)
    patG = prog(156, 168, PG)
    add('fx', T(143), impact(dur=5.5, f0=64, f1=30, at=1.3, bright=0.35), 0.85, rev=0.5)
    add('fx', T(143), crash(3.0, 0.8), 0.16, rev=0.4)
    add('fx', T(156), impact(dur=5.0, f0=74, f1=32, at=1.0, bright=0.55), 0.85, rev=0.45)
    add('fx', T(156), crash(3.0, 0.7), 0.24, rev=0.35)
    # pads
    play_pad(patF, gain=0.44, attack=0.15, release=0.5, rev=0.45, cutoff_fn=lambda sb: 1400 + 20 * (sb - 143))
    play_pad(patG, gain=0.46, attack=0.08, release=0.4, rev=0.4, cutoff_fn=lambda sb: 2300 if sb < 164 else 2000, skip=lambda sb: sb >= 166)
    # bass F
    for (sb, nb, name) in patF:
        root = CH[name][0]
        for k in range(8):
            add('music', T(sb, k * 0.5), bass_note(root + (12 if k in (3, 6) else 0), 0.26, bright=0.35, sub=0.65), 0.92 * (1.0 if k % 2 == 0 else 0.86))
    # bass G
    for (sb, nb, name) in patG:
        root = CH[name][0]
        if sb < 164 or sb >= 166:
            if sb >= 166:
                continue
            for k in range(8):
                add('music', T(sb, k * 0.5), bass_note(root + (12 if k in (3, 6) else 0), 0.26, bright=0.55, sub=0.55), 0.98 * (1.0 if k % 2 == 0 else 0.86))
        else:
            add('music', T(sb), bass_note(root, BAR * 0.96, bright=0.3, sub=0.8), 0.9)
    # drums F: warm, gentle
    play_drums(143, 156, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.64, snare_gain=0.24, hat_gain=0.075,
               shaker=0.075, kick_fn=K_SOFT, snare_fn=SN_SOFT)
    # drums G: lift
    play_drums(156, 164, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.84, snare_gain=0.40, hat_gain=0.10,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.10, kick_fn=K_HARD, snare_fn=SN_HARD)
    # 164-166 calm
    play_drums(164, 166, kicks=(0, 2), snares=(2,), hats=8, kick_gain=0.6, snare_gain=0.22, hat_gain=0.065, shaker=0.06, kick_fn=K_SOFT, snare_fn=SN_SOFT)
    # 166-168 build
    play_drums(166, 168, kicks=(0, 1, 2, 3), snares=(), hats=16, kick_gain=0.82, hat_gain=0.095, kick_fn=K_HARD)
    roll(T(166.5), T(168), 8, 32, gain=0.42)
    add('fx', T(166.2), riser(T(168) - T(166.2), f0=180, f1=1600), 0.6, rev=0.3)
    # arps & piano
    play_arp(prog(143, 164, PF + PG), shape='updown', div=16, bright_fn=lambda sb: 0.55 if sb < 156 else 0.8, dec=0.07, gain=0.145, rev=0.35)
    piano_arps(prog(143, 164, PF + PG), div=8, vel=60, gain=0.95, rev=0.45)
    piano_arps(prog(164, 168, PF + PG), div=8, vel=62, gain=0.95, rev=0.45)
    # strings + choir
    sf_pad(patF, 49, gain=0.46, rev=0.45, vel=74, octave=12, voices=4)
    sf_pad(patF, 53, gain=0.42, rev=0.5, vel=66, octave=12, voices=3)
    sf_pad(patG, 49, gain=0.48, rev=0.4, vel=84, octave=12, voices=4)
    sf_pad(patG, 52, gain=0.46, rev=0.45, vel=80, octave=12, voices=4)
    sf_melody(143, 65, 49, vel=84, gain=0.56, rev=0.45)
    sf_melody(147, 65, 49, vel=88, gain=0.58, rev=0.45)
    # G section: strings ostinato 16ths (156-164), brass chords, brass melody in G
    sf_chords(prog(156, 164, PG), 48, gain=0.32, rev=0.3, vel=88, octave=12, dur_scale=0.22, beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75))
    sf_chords(prog(156, 164, PG), 61, gain=0.38, rev=0.35, vel=100, octave=0, dur_scale=0.85, beats=(0,), voices=4)
    sf_melody(156, 67, 61, vel=102, gain=0.56, rev=0.35)
    sf_melody(160, 67, 49, vel=90, gain=0.58, rev=0.4)
    sf_melody(160, 79, 61, vel=100, gain=0.5, rev=0.35, transpose=-12)
    # three rules chimes at 387.0 / 388.2 / 389.4
    for i, (tt, k) in enumerate(((387.0, 93), (388.2, 86), (389.4, 90))):
        play_sf('sf', [(tt, 2.8, k, 88)], 9, gain=0.6, rev=0.6, pan=(-0.3, 0.0, 0.3)[i])
        play_sf('sf', [(tt, 3.0, k - 12, 84)], 14, gain=0.42, rev=0.55, pan=(-0.3, 0.0, 0.3)[i])
        add('music', tt, pluck(k - 12, 1.4, bright=0.8, dec=0.5, K=8), 0.16, rev=0.5)
    # 164-168 strings + choir pad for Em / C
    sf_pad(prog(164, 168, PG), 49, gain=0.46, rev=0.45, vel=78, octave=12, voices=4)
    sf_pad(prog(164, 168, PG), 53, gain=0.42, rev=0.5, vel=68, octave=12, voices=3)
    timp_roll(T(167), T(168), keys=(43, 50), div=16, vel=96, gain=0.5, rev=0.35, accel=1.4)

# ----------------------------------------------------------------------------
# 07  OPUS  (bars 168-194)  D major:  D - A - Bm - G   (drop at bar 170 = 408.0 s)
# ----------------------------------------------------------------------------
def sec_opus():
    P = [('D', 1), ('A', 1), ('Bm', 1), ('G', 1)]
    pat = prog(170, 194, P)
    # 168-170 ignition (A major dominant)
    add('fx', T(168), impact(dur=5.0, f0=70, f1=30, at=1.0, bright=0.6), 0.9, rev=0.45)
    add('fx', T(168), riser(T(170) - T(168), f0=160, f1=1900, noise_gain=0.6, tone_gain=0.55, trem_rate=14), 0.7, rev=0.3)
    add('fx', T(169.2), revcym(2.0), 0.3, rev=0.3)
    add('music', T(168), pad_chord(CH['A'][1] + [m + 12 for m in CH['A'][1][:2]], T(170) - T(168) + 0.1, cutoff=2400, attack=0.2, release=0.15, gain=0.55), 0.45, rev=0.35)
    play_sf('sf', [(T(168), T(170) - T(168) + 0.05, m + 12, 96) for m in CH['A'][1]], 52, gain=0.56, rev=0.45)
    play_sf('sf', [(T(168), T(170) - T(168), m, 104) for m in CH['A'][1]], 61, gain=0.5, rev=0.4)
    timp_roll(T(168.3), T(170), keys=(45, 45), div=16, vel=104, gain=0.58, rev=0.35, accel=1.8)
    roll(T(169.0), T(170), 8, 32, gain=0.45)
    add('fx', T(170), impact(dur=6.0, f0=90, f1=32, at=1.4, bright=0.75, drive=1.8), 1.0, rev=0.45)
    add('fx', T(170), crash(3.6, 0.9), 0.32, rev=0.3)
    # DROP 170-186
    for b, g in ((176, 0.75), (180, 0.8), (182, 0.7), (184, 0.8), (186, 0.75)):
        add('fx', T(b), impact(dur=4.5, f0=80, f1=32, at=0.9, bright=0.55), g, rev=0.4)
        add('fx', T(b), crash(2.8, 0.65), 0.22 * g, rev=0.3)
    play_pad(prog(170, 186, P), gain=0.44, attack=0.05, release=0.3, rev=0.35, cutoff=2700)
    play_drums(170, 186, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.92, snare_gain=0.46, hat_gain=0.105,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.12, shaker=0.06, kick_fn=K_HARD, snare_fn=SN_HARD)
    play_bass(prog(170, 186, P), style='8th', bright=0.72, gain=1.05, steps=[0, 0, 12, 0, 0, 12, 0, 12])
    play_arp(prog(170, 186, P), shape='trance', div=16, bright=0.9, dec=0.06, gain=0.175, rev=0.25)
    sf_chords(prog(170, 186, P), 48, gain=0.36, rev=0.3, vel=94, octave=12, dur_scale=0.22,
              beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75))
    sf_pad(prog(170, 186, P), 49, gain=0.50, rev=0.4, vel=88, octave=12, voices=4)
    sf_pad(prog(170, 186, P), 52, gain=0.50, rev=0.45, vel=88, octave=12, voices=4)
    sf_chords(prog(170, 186, P), 61, gain=0.44, rev=0.35, vel=110, octave=0, dur_scale=0.9, beats=(0,), voices=4)
    sf_chords(prog(170, 186, P), 61, gain=0.36, rev=0.35, vel=100, octave=0, dur_scale=0.35, beats=(1.5, 2.5, 3.5), voices=3)
    sf_chords(prog(170, 186, P), 60, gain=0.36, rev=0.4, vel=92, octave=0, dur_scale=0.95, beats=(0,), voices=4)
    # brass melody (D major tonic 62 = D4) 4-bar motif x4
    for sb in (170, 174, 178, 182):
        sf_melody(sb, 62, 61, vel=114, gain=0.68, rev=0.35)
    # synth lead doubling an octave above (softer)
    for (t, d, k, v) in motif_notes(170, 74, MOTIF_MAJOR, vel=1.0, gate=0.9, repeat=4):
        add('music', t, lead_note(k, d, bright=0.72, vib=0.004, gain=0.5, attack=0.02), 0.22, rev=0.35)
    piano_arps(prog(170, 186, P), div=8, vel=62, gain=0.85, rev=0.4)
    # 186-194 breakdown
    add('fx', T(186), impact(dur=5.0, f0=62, f1=30, at=1.3, bright=0.35), 0.8, rev=0.5)
    play_pad(prog(186, 194, P), gain=0.46, attack=0.15, release=0.5, rev=0.45, cutoff_fn=lambda sb: 1300 + 150 * (sb - 186))
    play_drums(186, 192, kicks=(0, 2), snares=(2,), hats=8, kick_gain=0.66, snare_gain=0.26, hat_gain=0.07, shaker=0.06, kick_fn=K_SOFT, snare_fn=SN_SOFT)
    play_drums(192, 194, kicks=(0, 1, 2, 3), snares=(), hats=16, kick_gain=0.84, hat_gain=0.095, kick_fn=K_HARD)
    for (sb, nb, name) in prog(186, 192, P):
        add('music', T(sb), bass_note(CH[name][0], BAR * 0.96, bright=0.3, sub=0.8), 0.9)
    for (sb, nb, name) in prog(192, 194, P):
        for k in range(8):
            add('music', T(sb, k * 0.5), bass_note(CH[name][0] + (12 if k in (3, 6) else 0), 0.26, bright=0.6, sub=0.55), 1.0)
    sf_pad(prog(186, 194, P), 49, gain=0.48, rev=0.45, vel=78, octave=12, voices=4)
    sf_pad(prog(186, 194, P), 53, gain=0.46, rev=0.5, vel=72, octave=12, voices=3)
    sf_melody(186, 62, 0, vel=82, gain=1.0, rev=0.5)
    piano_arps(prog(186, 194, P), div=8, vel=58, gain=0.95, rev=0.5)
    play_arp(prog(190, 194, P), shape='trance', div=16, bright_fn=lambda sb: 0.6 + 0.08 * (sb - 190), dec=0.07, gain_fn=lambda sb: 0.12 + 0.015 * (sb - 190), rev=0.3)
    roll(T(192.2), T(194), 8, 32, gain=0.44)
    timp_roll(T(192.5), T(194), keys=(38, 45), div=16, vel=100, gain=0.55, rev=0.35, accel=1.5)
    add('fx', T(192), riser(T(194) - T(192), f0=180, f1=1700), 0.62, rev=0.3)
    add('fx', T(193.2), revcym(2.0), 0.28, rev=0.3)

# ----------------------------------------------------------------------------
# 08  TOGETHER  (bars 194-219)  D:  D - A - Bm - G
# ----------------------------------------------------------------------------
def sec_together():
    P = [('D', 1), ('A', 1), ('Bm', 1), ('G', 1)]
    pat = prog(194, 219, P)
    add('fx', T(194), impact(dur=6.0, f0=86, f1=32, at=1.3, bright=0.7, drive=1.8), 0.95, rev=0.45)
    add('fx', T(194), crash(3.4, 0.85), 0.28, rev=0.3)
    add('fx', T(207), impact(dur=4.5, f0=78, f1=32, at=0.9, bright=0.55), 0.75, rev=0.4)
    add('fx', T(207), crash(2.8, 0.65), 0.22, rev=0.3)
    add('fx', T(214), impact(dur=4.5, f0=70, f1=30, at=1.0, bright=0.45), 0.7, rev=0.45)
    play_pad(prog(194, 219, P), gain=0.44, attack=0.06, release=0.3, rev=0.35, cutoff_fn=lambda sb: 2000 if sb < 214 else 2500, skip=lambda sb: sb >= 218)
    play_drums(194, 214, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.88, snare_gain=0.44, hat_gain=0.10,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.115, shaker=0.06, kick_fn=K_HARD, snare_fn=SN_HARD)
    play_drums(214, 219, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.9, snare_gain=0.44, hat_gain=0.105,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.115, shaker=0.06, kick_fn=K_HARD, snare_fn=SN_HARD)
    play_bass(prog(194, 219, P), style='offbeat', bright=0.62, gain=1.0, skip=lambda b: b >= 218)
    play_arp(prog(194, 214, P), shape='wave', div=16, bright=0.86, dec=0.06, gain=0.17, rev=0.25)
    play_arp(prog(214, 219, P), shape='spiral', div=16, octs=(0, 1, 2), bright_fn=lambda sb: 0.85 + 0.03 * (sb - 214), dec=0.06, gain=0.17, rev=0.25)
    piano_arps(prog(194, 214, P), div=8, vel=62, gain=0.9, rev=0.4)
    sf_chords(prog(194, 214, P), 48, gain=0.34, rev=0.3, vel=92, octave=12, dur_scale=0.25, beats=(0.5, 1.5, 2.5, 3.5))
    sf_chords(prog(207, 219, P), 48, gain=0.34, rev=0.3, vel=94, octave=12, dur_scale=0.22,
              beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75))
    sf_pad(prog(194, 219, P), 49, gain=0.46, rev=0.4, vel=82, octave=12, voices=4, skip=lambda sb: sb >= 218)
    sf_pad(prog(194, 214, P), 53, gain=0.42, rev=0.5, vel=72, octave=12, voices=3)
    sf_pad(prog(207, 219, P), 52, gain=0.46, rev=0.45, vel=84, octave=12, voices=4, skip=lambda sb: sb >= 218)
    sf_chords(prog(194, 219, P), 61, gain=0.38, rev=0.35, vel=104, octave=0, dur_scale=0.9, beats=(0,), voices=4, skip=lambda b: b >= 218)
    sf_chords(prog(194, 214, P), 61, gain=0.32, rev=0.35, vel=96, octave=0, dur_scale=0.3, beats=(1.5, 3.5), voices=3)
    # lead synth 194-202 (D major), strings melody 202-207, brass melody 207-214
    for (t, d, k, v) in motif_notes(194, 62, MOTIF_MAJOR, vel=1.0, gate=0.9, repeat=2):
        add('music', t, lead_note(k, d, bright=0.66, vib=0.004, gain=0.5), 0.34, rev=0.3)
    sf_melody(202, 62, 49, vel=92, gain=0.62, rev=0.4)
    sf_melody(207, 62, 61, vel=110, gain=0.62, rev=0.35)
    sf_melody(211, 62, 61, vel=110, gain=0.62, rev=0.35, repeat=1)
    # build 214-219
    roll(T(214.5), T(219), 8, 32, gain=0.46)
    timp_roll(T(216), T(219), keys=(38, 45), div=16, vel=104, gain=0.56, rev=0.35, accel=1.5)
    add('fx', T(216), riser(T(219) - T(216), f0=180, f1=1800), 0.66, rev=0.3)
    add('fx', T(217.5), revcym(2.4), 0.3, rev=0.3)
    play_sf('sf', [(T(217), T(219) - T(217), m, 104) for m in chord_notes('A')], 61, gain=0.46, rev=0.4)

# ----------------------------------------------------------------------------
# 09  FINALE  (bars 219-242)  D major anthem
# ----------------------------------------------------------------------------
FIN = [(219, 1, 'D'), (220, 1, 'A'), (221, 1, 'Bm'), (222, 1, 'G'), (223, 1, 'D'), (224, 1, 'A'), (225, 1, 'Bm'),
       (226, 2, 'D'), (228, 2, 'Bm'), (230, 2, 'G'), (232, 2, 'A'), (234, 1, 'D'), (235, 1, 'A'), (236, 1, 'Bm'),
       (237, 1, 'G'), (238, 4, 'D')]

def sec_finale():
    pat = FIN
    add('fx', T(219), impact(dur=6.0, f0=88, f1=32, at=1.4, bright=0.75, drive=1.8), 1.0, rev=0.45)
    add('fx', T(219), crash(3.6, 0.9), 0.32, rev=0.3)
    for b, g in ((226, 0.85), (228, 0.8), (230, 0.8), (232, 0.8), (238, 1.0)):
        add('fx', T(b), impact(dur=5.0, f0=82, f1=31, at=1.1, bright=0.6), g, rev=0.45)
        add('fx', T(b), crash(3.0, 0.75), 0.25 * g, rev=0.3)
    # pads
    play_pad(pat, gain=0.44, attack=0.05, release=0.4, rev=0.35, cutoff=2600, skip=lambda sb: sb >= 238)
    play_pad([(238, 4, 'D')], gain=0.46, attack=0.05, release=2.5, rev=0.45, cutoff=2200)
    # drums 219-238
    play_drums(219, 238, kicks=(0, 1, 2, 3), snares=(1, 3), hats=16, kick_gain=0.92, snare_gain=0.46, hat_gain=0.105,
               open_hat=(0.5, 1.5, 2.5, 3.5), open_gain=0.12, shaker=0.06, kick_fn=K_HARD, snare_fn=SN_HARD)
    # final bar: one big hit then silence on drums
    add('drums', T(238), K_HARD(), 0.95)
    add('drums', T(238), crash(4.0, 1.0), 0.3, rev=0.35)
    roll(T(236.5), T(238), 16, 32, gain=0.44)
    timp_roll(T(236.5), T(238), keys=(38, 45), div=16, vel=104, gain=0.56, rev=0.35, accel=1.4)
    add('fx', T(236), riser(T(238) - T(236), f0=200, f1=1900), 0.62, rev=0.3)
    add('fx', T(237), revcym(2.4), 0.3, rev=0.3)
    # bass
    play_bass(pat, style='8th', bright=0.72, gain=1.05, steps=[0, 0, 12, 0, 0, 12, 0, 12], skip=lambda b: b >= 238)
    add('music', T(238), bass_note(38, BAR * 0.98, bright=0.5, sub=0.8, rel=0.4), 1.0)
    # arps
    play_arp(pat, shape='trance', div=16, bright=0.9, dec=0.06, gain=0.17, rev=0.25, skip=lambda sb: sb >= 238)
    play_arp(prog(226, 234, [('D', 2), ('Bm', 2), ('G', 2), ('A', 2)]), shape='updown', div=16, octs=(1, 2), bright=0.8, dec=0.07, gain=0.13, rev=0.35, skip=lambda sb: sb >= 234)
    # strings ostinato + pads + choir
    sf_chords(pat, 48, gain=0.36, rev=0.3, vel=94, octave=12, dur_scale=0.22,
              beats=(0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75), skip=lambda b: b >= 238)
    sf_pad(pat, 49, gain=0.50, rev=0.4, vel=88, octave=12, voices=4, skip=lambda sb: sb >= 238)
    sf_pad(pat, 52, gain=0.50, rev=0.45, vel=88, octave=12, voices=4, skip=lambda sb: sb >= 238)
    sf_chords(pat, 61, gain=0.44, rev=0.35, vel=110, octave=0, dur_scale=0.9, beats=(0,), voices=4, skip=lambda b: b >= 238)
    sf_chords(pat, 61, gain=0.36, rev=0.35, vel=100, octave=0, dur_scale=0.35, beats=(1.5, 2.5, 3.5), voices=3, skip=lambda b: b >= 238)
    # brass melody: 219-223, 223-227, 227-231 (over D,Bm,G,A: start 226 tonic 62), 231-235 (G, tonic 67 at 230)
    sf_melody(219, 62, 61, vel=114, gain=0.68, rev=0.35)
    sf_melody(223, 62, 61, vel=114, gain=0.68, rev=0.35)
    sf_melody(226, 62, 61, vel=114, gain=0.66, rev=0.35)
    sf_melody(230, 67, 61, vel=112, gain=0.62, rev=0.35)
    sf_melody(234, 62, 61, vel=114, gain=0.66, rev=0.35)
    # synth lead doubling
    for (t, d, k, v) in motif_notes(219, 74, MOTIF_MAJOR, vel=1.0, gate=0.9, repeat=2):
        add('music', t, lead_note(k, d, bright=0.72, vib=0.004, gain=0.5, attack=0.02), 0.2, rev=0.35)
    piano_arps(prog(219, 238, [('D', 1), ('A', 1), ('Bm', 1), ('G', 1)]), div=8, vel=62, gain=0.85, rev=0.4)
    # final sustained chord 238-242
    play_sf('sf', [(T(238), BAR * 3.6, m + 12, 96) for m in chord_notes('D')] + [(T(238), BAR * 3.6, 78, 90)], 52, gain=0.62, rev=0.5)
    play_sf('sf', [(T(238), BAR * 3.6, m + 12, 92) for m in chord_notes('D')] + [(T(238), BAR * 3.6, 78, 88), (T(238), BAR * 3.6, 81, 84)], 49, gain=0.54, rev=0.45)
    play_sf('sf', [(T(238), BAR * 2.2, m, 108) for m in chord_notes('D')], 61, gain=0.5, rev=0.4)
    play_sf('sf', [(T(238), 2.5, 38, 112)], 47, gain=0.6, rev=0.4, tail=3.0)
    # piano run up + bells
    run = []
    pool = [50, 54, 57, 62, 66, 69, 74, 78, 81, 86, 90, 93]
    for i, m in enumerate(pool):
        run.append((T(238, i * 0.08), 2.5, m, 70 + i * 2))
    play_sf('sf', run, 0, gain=1.0, rev=0.5)
    play_sf('sf', [(T(238), 5.0, 86, 80), (T(238, 0.5), 4.5, 90, 72), (T(239), 4.0, 93, 66)], 9, gain=0.5, rev=0.55)
    play_sf('sf', [(T(238), 5.0, 62, 84)], 14, gain=0.45, rev=0.5)
    # 242 soft release
    add('fx', T(242), impact(dur=5.0, f0=56, f1=30, at=1.4, bright=0.2), 0.5, rev=0.5)

# ----------------------------------------------------------------------------
# 10  END  (bars 242-250)  piano, bells, credits
# ----------------------------------------------------------------------------
def sec_end():
    PE = [(242, 1, 'D'), (243, 1, 'D'), (244, 1, 'G'), (245, 1, 'A'), (246, 1, 'Bm'), (247, 1, 'G'), (248, 2, 'D')]
    add('fx', T(242), sub_drone(38, 16.0, gain=0.28, attack=1.5, release=4.0), 1.0)
    piano_arps(PE, div=8, vel=54, gain=1.0, rev=0.5)
    # motif softly, bars 244-248 (D major tonic 62)
    play_sf('sf', motif_notes(244, 62, MOTIF_MAJOR, vel=64, gate=1.15), 0, gain=1.0, rev=0.55)
    # left hand
    for b, name in ((242, 'D'), (243, 'D'), (244, 'G'), (245, 'A'), (246, 'Bm'), (247, 'G'), (248, 'D')):
        add('sf', T(b), render_piano_root(CH[name][0] + 12, 56, 3.5))
    # typing ticks 581.0-582.6
    for i, tt in enumerate(np.arange(581.0, 582.55, 0.125)):
        add('fx', tt + 0.01 * rng.random(), tick(1700 + 500 * rng.random(), tau=0.004, dur=0.03), 0.13, rev=0.35, pan=0.2 * (rng.random() - 0.5))
    # credit chimes 585.0 + i*1.55
    for i, k in enumerate((86, 90, 93, 98)):
        play_sf('sf', [(585.0 + i * 1.55, 2.4, k, 62)], 9, gain=0.5, rev=0.6, pan=(-0.25, 0.25, -0.15, 0.15)[i])
    # final lockup 596.2
    for i, k in enumerate((74, 81, 86, 90)):
        play_sf('sf', [(596.2 + i * 0.11, 4.0, k, 66)], 9, gain=0.52, rev=0.6, pan=(-0.3 + 0.2 * i))
    play_sf('sf', [(596.2, 3.5, 50, 70), (596.2, 3.5, 57, 62), (596.2, 3.5, 62, 64), (596.2, 3.5, 66, 60)], 0, gain=1.0, rev=0.55)
    play_sf('sf', [(596.2, 3.5, 62, 70)], 14, gain=0.4, rev=0.55)

# ----------------------------------------------------------------------------
# MIXDOWN
# ----------------------------------------------------------------------------
def duck_env(sections, depth=0.35, tau=0.10, length=0.45):
    env = np.ones(N, dtype=np.float32)
    L = int(length * SR)
    shape = 1.0 - depth * np.exp(-np.arange(L, dtype=np.float32) / (tau * SR))
    for (b0, b1) in sections:
        for b in range(b0, b1):
            for bt in (0, 1, 2, 3):
                s = int(round(T(b, bt) * SR))
                if s >= N:
                    continue
                n = min(L, N - s)
                env[s:s + n] = np.minimum(env[s:s + n], shape[:n])
    return env

def make_ir(dur=3.2, tau=0.55, predelay=0.02, lp_fc=6500, hp_fc=220):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    ir = np.zeros((n, 2), dtype=np.float32)
    for c in range(2):
        nz = rng.standard_normal(n).astype(np.float32)
        e = np.exp(-t / tau) * (1 - np.exp(-t / 0.012))
        # a few early reflections
        er = np.zeros(n, dtype=np.float32)
        for k in range(8):
            idx = int((0.008 + 0.011 * k + 0.004 * rng.random()) * SR)
            if idx < n:
                er[idx] += (rng.random() * 0.8 + 0.2) * (0.7 ** k) * (1 if rng.random() > 0.5 else -1)
        x = nz * e + er * 0.6
        x = lp(hp(x, hp_fc), lp_fc)
        ir[:, c] = x
    pd = int(predelay * SR)
    ir = np.concatenate([np.zeros((pd, 2), dtype=np.float32), ir], 0)
    ir /= np.sqrt((ir ** 2).sum(axis=0).mean())
    return ir

def section_stats(x, label=''):
    rows = []
    secs = [('open', 0, 48), ('language', 48, 108), ('attention', 108, 168), ('scale', 168, 228), ('time', 228, 288),
            ('mind', 288, 343.2), ('care', 343.2, 403.2), ('opus', 403.2, 465.6), ('together', 465.6, 525.6),
            ('finale', 525.6, 580.8), ('end', 580.8, 600)]
    for (nm, a, b) in secs:
        seg = x[int(a * SR):int(b * SR)]
        rms = float(np.sqrt((seg.astype(np.float64) ** 2).mean()))
        pk = float(np.abs(seg).max())
        rows.append(f'{nm:9s} rms {20*math.log10(max(rms,1e-9)):6.1f} dB  peak {20*math.log10(max(pk,1e-9)):6.1f} dB')
    log(label)
    for r in rows:
        print('   ', r, flush=True)

def limiter(x, ceiling=0.97, look=0.004, release_ms=80.0):
    from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d
    w = max(1, int(look * SR))
    pk = np.abs(x).max(axis=1)
    pk = maximum_filter1d(pk, size=2 * w + 1)
    g = np.minimum(1.0, ceiling / np.maximum(pk, 1e-9)).astype(np.float32)
    g = minimum_filter1d(g, size=2 * w + 1)
    # release: smooth gain upward slowly
    a = math.exp(-1.0 / (release_ms * 0.001 * SR))
    gs = sg.lfilter([1 - a], [1, -a], g).astype(np.float32)
    g = np.minimum(g, gs)
    g = uniform_filter1d(g, size=2 * w + 1)
    return x * g[:, None]

def mixdown():
    log('mixdown: sidechain')
    env = duck_env([(28, 44), (45, 64), (68, 70), (70, 84), (88, 94), (98, 119), (170, 186), (192, 194), (194, 219), (219, 238)])
    BUS['music'] *= env[:, None]
    BUS['rev'] *= (0.55 + 0.45 * env)[:, None]
    log('mixdown: reverb')
    ir = make_ir()
    rev = BUS['rev']
    wet = np.zeros((N, 2), dtype=np.float32)
    for c in range(2):
        y = sg.oaconvolve(rev[:, c], ir[:, c], mode='full')[:N]
        wet[:, c] = y.astype(np.float32)
    del rev
    log('mixdown: sum')
    G = {'drums': 0.55, 'music': 0.85, 'sf': 2.45, 'fx': 0.5, 'rev': 0.75}
    mix = BUS['drums'] * G['drums'] + BUS['music'] * G['music'] + BUS['sf'] * G['sf'] + BUS['fx'] * G['fx'] + wet * (0.8 * G['rev'])
    del wet
    # gentle DC / rumble cleanup
    for c in range(2):
        mix[:, c] = hp(mix[:, c], 22, 2)
    # remove silent tail beyond 600.0 (already clipped)
    section_stats(mix, 'pre-master bus mix:')
    # normalize loudness: scale so that loudest section rms ~ -15 dBFS, then limit
    secs = [(0, 48), (48, 108), (108, 168), (168, 228), (228, 288), (288, 343.2), (343.2, 403.2), (403.2, 465.6), (465.6, 525.6), (525.6, 580.8), (580.8, 600)]
    rmss = [float(np.sqrt((mix[int(a * SR):int(b * SR)].astype(np.float64) ** 2).mean())) for (a, b) in secs]
    ref = float(np.percentile(rmss, 80))
    gain = 0.212 / max(ref, 1e-6)
    log(f'pre-master ref rms {20*math.log10(ref):.1f} dB -> gain {gain:.3f}')
    mix *= gain
    # soft saturation glue then limiter
    mix = limiter(mix, ceiling=0.80)
    pk = float(np.abs(mix).max())
    log(f'post-limit peak {20*math.log10(pk):.2f} dB')
    section_stats(mix, 'post-master:')
    # fades
    fi = int(0.4 * SR)
    mix[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
    fo0 = int(596.8 * SR)
    fo1 = int(599.8 * SR)
    mix[fo0:fo1] *= (np.linspace(1, 0, fo1 - fo0, dtype=np.float32) ** 1.6)[:, None]
    mix[fo1:] = 0
    return mix

def main():
    which = sys.argv[1:] if len(sys.argv) > 1 else None
    all_secs = [('open', sec_open), ('language', sec_language), ('attention', sec_attention), ('scale', sec_scale),
                ('time', sec_time), ('mind', sec_mind), ('care', sec_care), ('opus', sec_opus), ('together', sec_together),
                ('finale', sec_finale), ('end', sec_end)]
    for name, fn in all_secs:
        if which and name not in which:
            continue
        t0 = time.time()
        fn()
        log(f'section {name} composed in {time.time()-t0:.1f}s')
    if which and 'mix' not in which:
        return
    mix = mixdown()
    log('writing wav...')
    sf.write(OUT_WAV, mix, SR, subtype='PCM_24')
    log('wrote', OUT_WAV, os.path.getsize(OUT_WAV) // 1024 // 1024, 'MB')

if __name__ == '__main__':
    main()
