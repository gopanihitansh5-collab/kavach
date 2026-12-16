"""Speech services used by the Kavach voice agent.

STT: faster-whisper (multilingual, Hindi + English, runs offline on CPU).
TTS: Piper (Hindi and English neural voices, runs offline on CPU).

Both are Pipecat services, so the same pipeline can swap in a hosted provider (Riva, ElevenLabs,
Sarvam, Bhashini) by replacing the factory below without touching the agent or the API.

The recogniser is pinned to the session language: with language=None Whisper auto-detects and, on
short Hindi utterances, tends to answer in English. Pinning it keeps the transcript in the
language the user actually spoke, which the keyword extractor and the LLM extractor both use.
"""
from __future__ import annotations

import os
import threading
import uuid
from pathlib import Path
from typing import Any

_VOICES = {
    "hi": os.getenv("KAVACH_VOICE_HI", "hi_IN-priyamvada-medium"),
    "en": os.getenv("KAVACH_VOICE_EN", "en_US-amy-medium"),
}
WHISPER_MODEL = os.getenv("KAVACH_WHISPER_MODEL", "small")
PIPER_DIR = Path(os.getenv("KAVACH_PIPER_DIR", str(Path(os.getenv("TEMP", ".")) / "kavach-piper")))
_INITIAL_PROMPT = {
    "hi": "कवच, UPI, पुलिस, सीबीआई, ओटीपी, पिन, भुगतान, बैंक, फ़ोन, बेटा, दोस्त।",
    "en": "Kavach, UPI, police, CBI, OTP, PIN, payment, bank, phone call, son, friend.",
}

_lock = threading.Lock()
_state: dict[str, Any] = {}


def _whisper(lang: str) -> Any:
    from pipecat.services.whisper.stt import WhisperSTTService
    from pipecat.transcriptions.language import Language

    with _lock:
        key = "stt_" + lang
        if key not in _state:
            _state[key] = WhisperSTTService(
                model=WHISPER_MODEL,
                language=Language.HI if lang == "hi" else Language.EN,
                initial_prompt=_INITIAL_PROMPT.get(lang),
            )
        return _state[key]


def _piper(lang: str) -> Any:
    from pipecat.services.piper.tts import PiperTTSService

    with _lock:
        key = "tts_" + lang
        if key not in _state:
            PIPER_DIR.mkdir(parents=True, exist_ok=True)
            _state[key] = PiperTTSService(voice_id=_VOICES[lang], download_dir=PIPER_DIR)
        return _state[key]


async def transcribe(pcm16: bytes, lang: str) -> str:
    """Transcribe one utterance in the session language (hi or en)."""
    from pipecat.frames.frames import TranscriptionFrame

    stt = _whisper("hi" if lang == "hi" else "en")
    text = ""
    async for frame in stt.run_stt(pcm16):
        if isinstance(frame, TranscriptionFrame) and frame.text:
            text = frame.text.strip()
    return text


async def synthesize(text: str, lang: str) -> tuple[bytes, int]:
    """Return (pcm16, sample_rate) for the reply in the session language."""
    from pipecat.frames.frames import AudioRawFrame

    tts = _piper("hi" if lang == "hi" else "en")
    pcm = bytearray()
    rate = 22050
    async for frame in tts.run_tts(text, str(uuid.uuid4())):
        if isinstance(frame, AudioRawFrame):
            pcm.extend(frame.audio)
            rate = int(frame.sample_rate)
    return bytes(pcm), rate


def info() -> dict[str, Any]:
    return {
        "stt": {"engine": "faster-whisper", "model": WHISPER_MODEL, "languages": ["hi", "en"]},
        "tts": {"engine": "piper", "voices": _VOICES},
        "offline": True,
    }
