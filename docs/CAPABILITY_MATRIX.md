# Capability matrix (Phase 0 of the "AI Creative Universe" brief)

Checked against the code on Dec 13 2026. "Implemented" means it works in production today.
Nothing here is assumed: the PAN 2 row comes from the Reactor FastPAN2 contract that
`src/lib/pan2.ts` calls; the Claude row from `src/lib/ai.ts` and `src/lib/caption.ts`.

## Models actually available

| Model / API | Input | Output | Limits we enforce | Used for |
|---|---|---|---|---|
| **PAN 2** (hackathon model, via Reactor `reactor/fast-pan2`, or the self-hosted worker in `/pan-worker`) | One starting image (required) + a text prompt (`raw` structured caption or `rewrite` plain text), `seconds`, `seed` | One video clip + its last frame | 5–20 s per clip; PNG/JPEG/WebP ≤ 4 MB; 16:9 crop | What-if Simulator, "What next?" continuations |
| **Claude Opus 5.5** (Anthropic API) | Text + images | Text / structured JSON | Per-user and site-wide caps (`src/lib/quota.ts`) | PAN 2 caption planning, story writer |

## What that means for the brief

| Capability in the brief | Status | Why / what it would need |
|---|---|---|
| Image-to-video | **Implemented** | PAN 2 |
| Prompt enhancement | **Implemented** for video | Claude turns a short what-if plus the photo into a structured PAN 2 caption |
| Multi-clip video with continuity | **Implemented** (chained) | Each clip starts from the previous clip's last frame, so continuity is real, not prompted. Scene queue and sequence player added in this phase |
| Video assembly into one file (FFmpeg export) | Planned | Needs FFmpeg in a worker or `ffmpeg.wasm` in the browser; not available on the current serverless host without a new dependency. Today clips play back-to-back in the sequence player and download individually |
| Camera movement | Partial | Described in the caption (camera tags); PAN 2 has no separate camera-conditioning input |
| Text-to-video (no image) | **Unsupported** | PAN 2 requires a starting frame |
| Text-to-image, image editing, upscaling | **Unsupported** | No image model is provided. Needs an image-generation provider and key |
| Multi-camera views of the same scene | **Unsupported** | Needs camera conditioning or a shared 3D scene |
| 360° / equirectangular | **Unsupported** | PAN 2 outputs ordinary 16:9 video |
| Text/image-to-3D, meshes, GLB/STL/STEP export | **Unsupported** | No 3D model or engine is integrated. Needs a 3D-generation provider plus a viewer (e.g. three.js) |
| Robotics assembly, joints, URDF, physics simulation | **Unsupported** | Depends on real 3D geometry first; simulators (MuJoCo, Gazebo, Isaac Sim) are not deployable on this host |
| Audio, voiceover, subtitles | **Unsupported** | No audio model is provided |
| Communities (interest groups with their own feeds) | Planned | Pure product work, no new model needed |
| Social feed, follows, likes, comments, saves, reports, blocks | **Implemented** | |
| 1:1 messaging (live, photos, typing, presence), notifications | **Implemented** | Group chats are planned |
| Projects with tasks, notes, invitations | **Implemented** (Work) | Linking generated assets to projects is planned |
| Quotas, usage tracking, moderation, audit log | **Implemented** | |

PAN 2 is a world model: it predicts what happens next in a real scene. Outputs are simulations for
exploration, not validated physics, engineering or medical results, and the product labels them that way.

## Recommended order from here

1. **Scene queue + sequence player** (this phase): a multi-scene video from one photo, using only PAN 2.
2. **Communities** (Phase 2): no new provider needed.
3. **Single-file export**: FFmpeg worker or in-browser assembly.
4. **Image generation**: only once a provider is chosen; the brief's Image Studio depends on it.
5. **3D / robotics**: only once a 3D provider is chosen; needs a viewer and storage for meshes.
