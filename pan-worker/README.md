# iffyverse PAN 2 worker

PAN 2 and FastPAN2 from [IFM](https://ifm.ai/pan/) are open-weight world models (Apache-2.0) with no hosted API. This service runs the model on a GPU machine and gives the iffyverse web app a small job API to call.

## Quick test without a GPU (mock backend)

```bash
cd pan-worker
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
PAN2_BACKEND=mock PAN2_API_TOKEN=dev-token uvicorn app:app --port 8000
```

Then, in the web app's `.env`:

```
PAN2_API_URL=http://localhost:8000
PAN2_API_TOKEN=dev-token
```

The mock backend renders a slow zoom of the starting image, so you can test the whole flow: upload, queue, poll, download, play and share.

## Real model (FastPAN2)

Requirements:
- A Blackwell GPU (B200, GB200 or B300) for FastPAN2. FastPAN2 is distilled from PAN 2 and runs about 20× faster.
- CUDA 13.

```bash
pip install -r requirements.txt
pip install fastvideo
pip install git+https://github.com/ifm-ai/pan2-guardrail     # safety filter (on by default)
PAN2_API_TOKEN=$(openssl rand -hex 24) uvicorn app:app --host 0.0.0.0 --port 8000
```

The first start downloads `IFM/FastPAN2` from Hugging Face. Put the worker behind HTTPS, for example with a reverse proxy or a tunnel, and set `PAN2_API_URL` and `PAN2_API_TOKEN` in the web app.

| Variable | Default | Meaning |
|---|---|---|
| `PAN2_BACKEND` | `fastvideo` | `fastvideo` (real model) or `mock` |
| `PAN2_MODEL` | `IFM/FastPAN2` | Hugging Face model id |
| `PAN2_API_TOKEN` | *(empty: no auth)* | Bearer token the web app must send |
| `NUM_GPUS` | `1` | GPUs for FastVideo |
| `VIDEO_HEIGHT` × `VIDEO_WIDTH` | `704` × `1248` | Output resolution |
| `ENABLE_GUARDRAIL` | `1` | IFM pan2-guardrail: Qwen3Guard on prompts, Q16 on frames |
| `OUTPUT_DIR` | `./outputs` | Where rendered videos are kept |

## API

| Method | Path | Body / result |
|---|---|---|
| `POST` | `/v1/jobs` | `{prompt, image_base64, image_mime, duration_sec (5–20), seed}` → `{id, status}` |
| `GET` | `/v1/jobs/{id}` | `{id, status: queued\|rendering\|done\|failed\|blocked, error}` |
| `GET` | `/v1/jobs/{id}/video` | `video/mp4` once `done` |
| `GET` | `/health` | `{status, backend, model, queue}` |

`prompt` is PAN 2's structured JSON caption. The web app writes it with Claude from the user's "what if" and the starting image (`src/lib/caption.ts`), following PAN 2's prompt-rewriter guidance.

Jobs are kept in memory and processed one at a time per worker. Restarting the worker forgets queued jobs, and the app marks them as failed.
