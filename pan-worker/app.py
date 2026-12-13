"""
iffyverse PAN 2 worker: a small HTTP service that runs IFM's FastPAN2 / PAN 2 world model on a GPU
and exposes the job API the iffyverse web app calls (src/lib/pan2.ts).

  POST /v1/jobs            {prompt, image_base64, image_mime, duration_sec, seed} -> {id}
  GET  /v1/jobs/{id}       -> {status: queued|rendering|done|failed|blocked, error?}
  GET  /v1/jobs/{id}/video -> video/mp4
  GET  /health             -> {status, backend}

Backends (PAN2_BACKEND):
  fastvideo  FastPAN2 via FastVideo (default; needs a Blackwell GPU such as B200/GB200/B300)
  mock       no model: renders a slow zoom of the starting image so the integration can be tested anywhere
"""

from __future__ import annotations

import base64
import math
import os
import queue
import threading
import time
import uuid
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

BACKEND = os.environ.get("PAN2_BACKEND", "fastvideo")
TOKEN = os.environ.get("PAN2_API_TOKEN", "")
OUTPUT_DIR = Path(os.environ.get("OUTPUT_DIR", "./outputs")).resolve()
MODEL_ID = os.environ.get("PAN2_MODEL", "IFM/FastPAN2")
HEIGHT = int(os.environ.get("VIDEO_HEIGHT", "704"))
WIDTH = int(os.environ.get("VIDEO_WIDTH", "1248"))
FPS = 24
GUARDRAIL = os.environ.get("ENABLE_GUARDRAIL", "1") == "1" and BACKEND != "mock"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

Status = Literal["queued", "rendering", "done", "failed", "blocked"]


class JobIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=20000, description="PAN 2 structured JSON caption")
    image_base64: str = Field(min_length=1)
    image_mime: Literal["image/png", "image/jpeg", "image/webp"]
    duration_sec: int = Field(ge=5, le=20)
    seed: int = 1234


class Job:
    def __init__(self, data: JobIn):
        self.id = uuid.uuid4().hex
        self.data = data
        self.status: Status = "queued"
        self.error: str | None = None
        self.created = time.time()

    @property
    def video_path(self) -> Path:
        return OUTPUT_DIR / f"{self.id}.mp4"

    @property
    def image_path(self) -> Path:
        ext = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[self.data.image_mime]
        return OUTPUT_DIR / f"{self.id}.{ext}"


jobs: dict[str, Job] = {}
work: "queue.Queue[Job]" = queue.Queue()
app = FastAPI(title="iffyverse PAN 2 worker")


def auth(authorization: str = Header(default="")):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(status_code=401, detail="Invalid token")


def num_frames(seconds: int) -> int:
    # Frame count formula from the PAN 2 / FastPAN2 model cards.
    return 4 * math.ceil(seconds * FPS / 4) + 1


# ---------------------------------------------------------------- backends

class FastVideoBackend:
    def __init__(self):
        from fastvideo import VideoGenerator  # type: ignore

        self.gen = VideoGenerator.from_pretrained(MODEL_ID, num_gpus=int(os.environ.get("NUM_GPUS", "1")), text_encoder_cpu_offload=True)

    def render(self, job: Job):
        # FastPAN2 is 8-step distilled: don't pass steps, guidance scale or a negative prompt.
        self.gen.generate_video(
            job.data.prompt,
            image_path=str(job.image_path),
            height=HEIGHT,
            width=WIDTH,
            num_frames=num_frames(job.data.duration_sec),
            seed=job.data.seed,
            output_path=str(job.video_path),
            save_video=True,
        )


class MockBackend:
    """Slow zoom over the starting image. For testing the app <-> worker integration without a GPU."""

    def render(self, job: Job):
        import imageio.v2 as imageio
        import numpy as np
        from PIL import Image

        img = Image.open(job.image_path).convert("RGB")
        w, h = 640, 360
        img = img.resize((int(img.width * h / img.height), h)) if img.width / img.height > w / h else img.resize((w, int(img.height * w / img.width)))
        frames = []
        total = 12 * job.data.duration_sec
        for i in range(total):
            z = 1 + 0.15 * i / total
            cw, ch = w / z, h / z
            left, top = (img.width - cw) / 2, (img.height - ch) / 2
            frames.append(np.asarray(img.crop((left, top, left + cw, top + ch)).resize((w, h))))
        imageio.mimwrite(job.video_path, frames, fps=12, codec="libx264", quality=7, macro_block_size=8)


class Guardrail:
    """IFM's pan2-guardrail: Qwen3Guard on the prompt before generation, Q16 on frames after."""

    def __init__(self):
        from pan2_guardrail import PAN2SafetyChecker  # type: ignore

        self.checker = PAN2SafetyChecker.from_pretrained().to("cuda")

    def text_ok(self, text: str) -> bool:
        try:
            return bool(self.checker.check_text_safety(text))
        except Exception:
            return False  # errors count as a block

    def video_ok(self, path: Path) -> bool:
        import imageio.v3 as iio

        try:
            frames = iio.imread(path)  # [T, H, W, C] uint8
            return self.checker.check_video_safety(frames) is not None
        except Exception:
            return False


def worker_loop():
    backend = MockBackend() if BACKEND == "mock" else FastVideoBackend()
    guard = Guardrail() if GUARDRAIL else None
    print(f"PAN 2 worker ready (backend={BACKEND}, model={MODEL_ID}, guardrail={'on' if guard else 'off'})", flush=True)
    while True:
        job = work.get()
        job.status = "rendering"
        try:
            if guard and not guard.text_ok(job.data.prompt):
                job.status, job.error = "blocked", "The prompt was blocked by the safety filter."
                continue
            backend.render(job)
            if guard and not guard.video_ok(job.video_path):
                job.video_path.unlink(missing_ok=True)
                job.status, job.error = "blocked", "The generated video was blocked by the safety filter."
                continue
            job.status = "done"
        except Exception as e:  # noqa: BLE001
            job.status, job.error = "failed", f"{type(e).__name__}: {e}"[:500]
        finally:
            job.image_path.unlink(missing_ok=True)
            work.task_done()


threading.Thread(target=worker_loop, daemon=True).start()


@app.get("/health")
def health():
    return {"status": "ok", "backend": BACKEND, "model": MODEL_ID if BACKEND != "mock" else None, "queue": work.qsize()}


@app.post("/v1/jobs", dependencies=[Depends(auth)])
def create_job(data: JobIn):
    try:
        raw = base64.b64decode(data.image_base64, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="image_base64 is not valid base64")
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image too large (max 10 MB)")
    job = Job(data)
    job.image_path.write_bytes(raw)
    jobs[job.id] = job
    work.put(job)
    return {"id": job.id, "status": job.status}


@app.get("/v1/jobs/{job_id}", dependencies=[Depends(auth)])
def get_job(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Unknown job")
    return {"id": job.id, "status": job.status, "error": job.error}


@app.get("/v1/jobs/{job_id}/video", dependencies=[Depends(auth)])
def get_video(job_id: str):
    job = jobs.get(job_id)
    if not job or job.status != "done" or not job.video_path.exists():
        raise HTTPException(status_code=404, detail="Video not available")
    return FileResponse(job.video_path, media_type="video/mp4")
