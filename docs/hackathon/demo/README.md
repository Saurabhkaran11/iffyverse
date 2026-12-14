# Hackathon demo video

| File | Length | Format |
|---|---|---|
| `iffyverse-hackathon-demo.mp4` | 2:40 (160 s; limit is 175 s) | MP4, 1920 × 1080, 16:9, 30 fps, H.264 + AAC |
| `iffyverse-promo-30s.mp4` | 0:30 | same |

## What the footage is

Every product screen is a real capture of the app, recorded on a local build with test data, and each
one carries the on-screen note "Recorded on a local build · test clips". The clips inside the Simulator
in this footage come from the local PAN 2 stand-in used for testing, **not** from a real PAN 2 render.
If you have a real PAN 2 clip from the live site, swap it into the "Sequence player" shots before
presenting the video as showing PAN 2 output.

Narration is the macOS system voice (Samantha) at its normal speed, one short line per screen.

## Storyboard as built

| Scene | Time | What is shown |
|---|---|---|
| 1. Hook | 0:00–0:08 | "What if…?" title cards |
| 2. Introduce iffyverse | 0:08–0:20 | Landing page, AI Studio |
| 3. Start from an image | 0:20–0:42 | Simulator: upload a photo, it becomes the first frame |
| 4. Video and multi-scene | 0:42–1:05 | What-if, follow-up scenes, sequence player |
| 5. Robotics, 3D, technical | 1:05–1:27 | Real what-if examples (safety, physics, robotics), then live vs roadmap |
| 6. Social | 1:27–1:55 | Feed, Explore, profile, Messages, Market, Work |
| 7. End to end, impact | 1:55–2:30 | One full three-scene run, light theme |
| 8. Brand reveal | 2:30–2:40 | Logo, tagline, URL |

Two scenes differ from the requested storyboard because the product does not have those features:

- **Scene 3** was requested as "AI image creation". iffyverse has no image generator, so the scene shows
  what is real (start from a photo) and labels image generation as roadmap.
- **Scene 5** was requested as "Robotics, 3D". Neither studio exists. The scene shows the real robotics and
  safety what-if examples and a "Live today / On the roadmap" card. Communities are also named as roadmap.

## Rebuilding

`build.py main` or `build.py promo` (needs ffmpeg, Google Chrome and macOS `say`). It expects the captured
screens in a `raw/` folder next to it. The script fails if any narration line does not fit its scene, and
prints the rendered length at the end.
