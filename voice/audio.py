"""Audio helpers for the voice service: decode browser audio, wrap PCM for the browser.

The browser sends WebM/Opus (MediaRecorder); Piper returns PCM16.  Everything is normalised to
16 kHz mono PCM16 before it reaches the speech recogniser.
"""
from __future__ import annotations

import io
import wave

SAMPLE_RATE = 16000


def decode_to_pcm16(data: bytes) -> bytes:
    """Decode any container that FFmpeg/av understands to 16 kHz mono PCM16."""
    import av  # imported lazily so the module can be inspected without the dependency

    with av.open(io.BytesIO(data)) as container:
        stream = next((s for s in container.streams if s.type == "audio"), None)
        if stream is None:
            raise ValueError("no audio stream in the uploaded file")
        resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
        chunks: list[bytes] = []
        for frame in container.decode(stream):
            for out in resampler.resample(frame):
                chunks.append(out.to_ndarray().tobytes())
        for out in resampler.resample(None):
            chunks.append(out.to_ndarray().tobytes())
    pcm = b"".join(chunks)
    if not pcm:
        raise ValueError("decoded audio is empty")
    return pcm


def pcm16_to_wav(pcm: bytes, sample_rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm)
    return buf.getvalue()
