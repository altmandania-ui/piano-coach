"""Loading a recording into a mono signal."""

import shutil
import subprocess
import tempfile
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

SAMPLE_RATE = 22050


def load_audio(path: Path) -> np.ndarray:
    """Return mono float audio at SAMPLE_RATE.

    Browsers record webm/opus (Chrome, Firefox) or mp4/aac (Safari), which
    soundfile can't read, so we convert with ffmpeg when it's available.
    """
    if shutil.which("ffmpeg"):
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "audio.wav"
            subprocess.run(
                ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(path),
                 "-ac", "1", "-ar", str(SAMPLE_RATE), str(wav)],
                check=True,
            )
            y, _ = sf.read(wav, dtype="float32")
            return y
    y, _ = librosa.load(path, sr=SAMPLE_RATE, mono=True)
    return y
