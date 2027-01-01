#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TTS 配音与场景音轨合成（edge-tts + ffmpeg 解码真实音频）。

输入 jobs.json：
{
  "ffmpeg": ".../ffmpeg.exe",
  "voice": "zh-CN-YunxiNeural",
  "rate": "+0%",
  "cacheDir": "build/cache/tts",
  "publicDir": "public",
  "lead": 0.25, "gap": 0.16, "tail": 0.55,
  "scenes": [{"id": "s1", "fps": 30, "minSeconds": 3.6,
              "units": [{"tts": "……？", "display": "……"}]}]
}

输出 result.json：
{"scenes": {"s1": {"audio": "generated/audio/<hash>.wav", "audioHash": "...",
  "frames": 251, "durationSeconds": 8.3667,
  "sentences": [{"text": "……", "start": 0.25, "end": 3.9}]}}}

关键点：
- 每句独立调用 TTS（同一句命中缓存则复用），直接读取解码后的 PCM 真实时长，不按字数估算；
- 场景帧数 = ceil(自然语音时长 * fps)，且不小于 minSeconds；WAV 精确补齐到 帧数/fps 秒；
- 句级时间戳由真实采样位置换算，写入时间轴驱动字幕切换。
"""
import asyncio
import hashlib
import json
import os
import subprocess
import sys
import wave

import edge_tts

SR = 48000
CH = 2
BYTES_PER_FRAME = CH * 2          # s16le
BYTES_PER_SEC = SR * BYTES_PER_FRAME


def sha1(s: str) -> str:
    return hashlib.sha1(s.encode("utf-8")).hexdigest()


async def synth_one(text: str, voice: str, rate: str, mp3_path: str, sem: asyncio.Semaphore):
    if os.path.exists(mp3_path) and os.path.getsize(mp3_path) > 800:
        return
    last_err = None
    async with sem:
        for attempt in range(4):
            try:
                tmp = mp3_path + ".part"
                await edge_tts.Communicate(text, voice, rate=rate).save(tmp)
                if os.path.getsize(tmp) > 800:
                    os.replace(tmp, mp3_path)
                    return
                last_err = RuntimeError("edge-tts 返回了空音频")
            except Exception as e:  # noqa: BLE001
                last_err = e
                await asyncio.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"TTS 合成失败（已重试 4 次）：{text!r} -> {last_err}")


def decode_pcm(ffmpeg: str, mp3_path: str, pcm_path: str) -> bytes:
    """用 ffmpeg 把 mp3 解码成 48k 双声道 16bit WAV，再用标准库读取裸 PCM（不依赖 s16le muxer）。"""
    if os.path.exists(pcm_path) and os.path.getsize(pcm_path) > 0:
        with open(pcm_path, "rb") as f:
            return f.read()
    wav_tmp = pcm_path + ".dec.wav"
    r = subprocess.run(
        [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-i", mp3_path,
         "-vn", "-acodec", "pcm_s16le", "-ac", str(CH), "-ar", str(SR), "-f", "wav", wav_tmp],
        capture_output=True,
    )
    if r.returncode != 0 or not os.path.exists(wav_tmp):
        raise RuntimeError("ffmpeg 解码失败：" + r.stderr.decode("utf-8", "ignore")[:400])
    with wave.open(wav_tmp, "rb") as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (CH, 2, SR):
            raise RuntimeError(f"解码参数异常：{w.getnchannels()}ch/{w.getsampwidth() * 8}bit/{w.getframerate()}Hz")
        data = w.readframes(w.getnframes())
    try:
        os.remove(wav_tmp)
    except OSError:
        pass
    usable = len(data) - (len(data) % BYTES_PER_FRAME)
    data = data[:usable]
    with open(pcm_path, "wb") as f:
        f.write(data)
    return data


async def main():
    if len(sys.argv) != 3:
        print("usage: tts.py <jobs.json> <result.json>", file=sys.stderr)
        sys.exit(2)
    jobs_path, result_path = sys.argv[1], sys.argv[2]
    with open(jobs_path, "r", encoding="utf-8") as f:
        jobs = json.load(f)

    ffmpeg = jobs["ffmpeg"]
    voice = jobs["voice"]
    rate = jobs.get("rate", "+0%")
    cache_dir = jobs["cacheDir"]
    public_dir = jobs["publicDir"]
    lead = float(jobs.get("lead", 0.25))
    gap = float(jobs.get("gap", 0.16))
    tail = float(jobs.get("tail", 0.55))
    os.makedirs(cache_dir, exist_ok=True)
    os.makedirs(os.path.join(public_dir, "generated", "audio"), exist_ok=True)

    sem = asyncio.Semaphore(3)
    tasks = []
    for sc in jobs["scenes"]:
        for u in sc["units"]:
            key = sha1(f"{voice}|{rate}|{u['tts']}")
            mp3 = os.path.join(cache_dir, key + ".mp3")
            tasks.append(synth_one(u["tts"], voice, rate, mp3, sem))
    if tasks:
        await asyncio.gather(*tasks)

    results = {}
    for sc in jobs["scenes"]:
        sid = sc["id"]
        fps = int(sc.get("fps", 30))
        min_seconds = float(sc.get("minSeconds", 3.6))
        units = sc["units"]
        parts = []
        sentences = []
        lead_samples = int(round(lead * SR))
        gap_samples = int(round(gap * SR))
        silence_lead = b"\x00" * (lead_samples * BYTES_PER_FRAME)
        silence_gap = b"\x00" * (gap_samples * BYTES_PER_FRAME)

        cursor = lead_samples  # 采样帧计数
        pcm_blob = bytearray(silence_lead)
        for i, u in enumerate(units):
            key = sha1(f"{voice}|{rate}|{u['tts']}")
            mp3 = os.path.join(cache_dir, key + ".mp3")
            pcm = decode_pcm(ffmpeg, mp3, os.path.join(cache_dir, key + ".pcm"))
            n_samples = len(pcm) // BYTES_PER_FRAME
            start = cursor / SR
            end = (cursor + n_samples) / SR
            sentences.append({"text": u["display"], "start": round(start, 4), "end": round(end, 4)})
            pcm_blob += pcm
            cursor += n_samples
            if i < len(units) - 1:
                pcm_blob += silence_gap
                cursor += gap_samples
        # 末句结束后给画面留一点停留（不超出场景尾静音）
        speech_end = sentences[-1]["end"] if sentences else 0.0
        natural = cursor / SR + tail
        frames = max(int(-(-natural * fps // 1)), int(round(min_seconds * fps)))
        total_samples = int(round(frames / fps * SR))
        want_bytes = total_samples * BYTES_PER_FRAME
        if len(pcm_blob) < want_bytes:
            pcm_blob += b"\x00" * (want_bytes - len(pcm_blob))
        elif len(pcm_blob) > want_bytes:
            pcm_blob = pcm_blob[:want_bytes]

        # 字幕显示区间：句间空隙时上一句延续到下一句开口，末句多停留 0.25s
        for i, s in enumerate(sentences):
            if i < len(sentences) - 1:
                s["end"] = sentences[i + 1]["start"]
            else:
                s["end"] = round(min(s["end"] + 0.25, frames / fps), 4)

        hash_input = json.dumps(
            {"v": 2, "voice": voice, "rate": rate, "lead": lead, "gap": gap, "tail": tail,
             "fps": fps, "minSeconds": min_seconds, "units": [u["tts"] for u in units]},
            ensure_ascii=False, sort_keys=True,
        )
        audio_hash = sha1(hash_input)[:16]
        rel = f"generated/audio/{audio_hash}.wav"
        wav_path = os.path.join(public_dir, *rel.split("/"))
        with wave.open(wav_path, "wb") as w:
            w.setnchannels(CH)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(bytes(pcm_blob))

        results[sid] = {
            "audio": rel,
            "audioHash": audio_hash,
            "frames": frames,
            "durationSeconds": round(frames / fps, 4),
            "speechEnd": speech_end,
            "sentences": sentences,
        }

    with open(result_path, "w", encoding="utf-8") as f:
        json.dump({"scenes": results}, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    asyncio.run(main())
