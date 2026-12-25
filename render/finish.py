# -*- coding: utf-8 -*-
"""Concatenate rendered video segments and mux the original score into the final MP4."""
import os, re, subprocess, sys, json
import imageio_ffmpeg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEG = os.path.join(ROOT, 'render', 'segments')
OUT = os.path.join(ROOT, 'out')
AUDIO = os.path.join(ROOT, 'audio', 'hello_world_score.wav')
FINAL = os.path.join(OUT, 'Hello_World_Claude_Opus_5.6_1080p.mp4')
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

def run(cmd):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
    return p.returncode, p.stdout

def probe(path):
    rc, out = run([FFMPEG, '-hide_banner', '-i', path])
    dur = None
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', out)
    if m:
        dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    v = re.search(r'Stream #0:\d+.*Video: ([^,]+).*?(\d{3,5})x(\d{3,5})', out)
    a = re.search(r'Stream #0:\d+.*Audio: ([^,]+), (\d+) Hz, (\w+)', out)
    fps = re.search(r'([\d.]+) fps', out)
    return {'dur': dur, 'video': v.group(1) if v else None, 'w': int(v.group(2)) if v else None, 'h': int(v.group(3)) if v else None,
            'fps': float(fps.group(1)) if fps else None, 'audio': a.group(1) if a else None, 'ar': int(a.group(2)) if a else None, 'ch': a.group(3) if a else None}

def main():
    tl = json.load(open(os.path.join(ROOT, 'src', 'timeline.json'), encoding='utf-8'))
    segs = []
    total_frames = 0
    for s in tl['SECTIONS']:
        name = f"{s['num']}_{s['id']}.mp4"
        p = os.path.join(SEG, name)
        if not os.path.exists(p):
            print('MISSING', p); sys.exit(1)
        info = probe(p)
        frames = s['endFrame'] - s['startFrame']
        exp = frames / tl['FPS']
        ok = info['dur'] is not None and abs(info['dur'] - exp) < 0.08 and info['w'] == 1920 and info['h'] == 1080
        print(f"{name:24s} dur {info['dur']:7.3f}s (exp {exp:7.3f}s) {info['video']} {info['w']}x{info['h']} @ {info['fps']} fps  {os.path.getsize(p)/1048576:7.1f} MB  {'OK' if ok else 'CHECK'}")
        segs.append(p)
        total_frames += frames
    print(f"total frames {total_frames} = {total_frames / tl['FPS']:.3f}s")
    ai = probe(AUDIO)
    print(f"audio: {ai['dur']}s {ai['audio']} {ai['ar']} Hz {ai['ch']}")

    os.makedirs(OUT, exist_ok=True)
    lst = os.path.join(ROOT, 'render', 'segments', 'concat.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        for p in segs:
            f.write("file '%s'\n" % p.replace('\\', '/'))
    video_only = os.path.join(OUT, '_video_concat.mp4')
    rc, out = run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', video_only])
    if rc != 0:
        print(out); sys.exit(1)
    vi = probe(video_only)
    print('concat video:', vi)
    rc, out = run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', video_only, '-i', AUDIO,
                   '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
                   '-movflags', '+faststart', '-metadata', 'title=Hello World', '-metadata', 'artist=Claude Opus 5.6',
                   '-metadata', 'comment=Hello, World. — a film written entirely in code, with an original score.',
                   FINAL])
    if rc != 0:
        print(out); sys.exit(1)
    fi = probe(FINAL)
    print('FINAL:', fi, f"{os.path.getsize(FINAL)/1048576:.1f} MB")

if __name__ == '__main__':
    main()
