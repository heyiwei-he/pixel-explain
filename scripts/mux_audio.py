#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把各场景 WAV（同参数 48k/16bit/stereo）按顺序无损拼成整片音轨。"""
import sys
import wave


def main():
    if len(sys.argv) < 3:
        print("usage: mux_audio.py <out.wav> <in1.wav> [in2.wav ...]", file=sys.stderr)
        sys.exit(2)
    out_path = sys.argv[1]
    inputs = sys.argv[2:]
    params = None
    total = 0
    with wave.open(out_path, "wb") as out:
        for p in inputs:
            with wave.open(p, "rb") as w:
                cur = (w.getnchannels(), w.getsampwidth(), w.getframerate())
                if params is None:
                    params = cur
                    out.setnchannels(cur[0])
                    out.setsampwidth(cur[1])
                    out.setframerate(cur[2])
                elif cur != params:
                    raise RuntimeError(f"WAV 参数不一致：{p} {cur} != {params}")
                frames = w.readframes(w.getnframes())
                out.writeframes(frames)
                total += w.getnframes()
    print(f"[audio] concat {len(inputs)} wavs, {total / params[2]:.3f}s -> {out_path}")


if __name__ == "__main__":
    main()
