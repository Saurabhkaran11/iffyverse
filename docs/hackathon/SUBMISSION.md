# iffyverse: IFM PAN 2 World Model Build Day submission kit

All submission links are in [LINKS.md](LINKS.md). Drafts for the four required deliverables. Edit the parts in **[brackets]** before submitting.

**Due 5:00 PM PST.** Submit all four:

- [ ] Project description (section 1)
- [ ] Pitch deck: https://iffyverse.vercel.app/deck/iffyverse-pitch-deck.pdf (section 2)
- [ ] Demo video (section 3: 90-second script and shot list)
- [ ] Public X or LinkedIn post tagging IFM, **required for prize eligibility** (section 4)

Path: **Build an application** powered by PAN 2's world-model simulation.

---

## 1. Project description

### One-liner

**iffyverse turns any photo into a "what if" you can watch.** Upload a starting image, ask what would happen if something changed, and PAN 2 simulates the next 5–20 seconds of the world. Then share it with a community built around those simulations.

### Short version (for a form field, about 60 words)

iffyverse is a social app built on IFM's PAN 2 world model. Upload a photo, type "what if…", and FastPAN2 (served by Reactor) simulates what happens next as a 5–20 second video. Claude turns the question into PAN 2's structured caption. Results show a timed event plan and can be shared to the feed or posted to X with one click.

### Full version

**The problem.** People reason about the physical world with "what if" questions all the time: *what if the shelf tips, what if the wind picks up, what if the ball goes left?* Text models can describe the answer, but they can't show it. Video generators show something, but it's not grounded in the scene you're actually looking at, and it doesn't follow physics.

**What we built.** iffyverse is a full-stack web app (installable as a PWA) where the main action is a *what-if simulation*:

1. **Start from reality.** Upload a photo of a real scene: your desk, a street, a sports field, a lab bench.
2. **Ask the question.** Type "what if…" and choose a length from 5 to 20 seconds.
3. **Plan the simulation.** Claude looks at the image and rewrites the question into **PAN 2's structured caption**: subjects, lighting, perspective, and a timed list of events with camera motion. It follows PAN 2's prompt-rewriter rules: the image is the exact first frame, motion is described physically, and events are chronological with no gaps.
4. **Simulate with PAN 2.** The caption and the starting frame go to **FastPAN2 on Reactor** (upload the file, start a clip generation, poll until finished). The finished mp4 is stored and plays in the app.
5. **Share it.** Each simulation shows its event timeline. One click shares it to the iffyverse community feed or opens an X post.

Simulations live inside **universes**, collections that group related what-ifs and stories, so a teacher, creator or team can build up a set of simulations around one scene or idea.

**Why PAN 2.** PAN 2 is a *world model*, not just a video model. It's conditioned on a real first frame and simulates what follows. That's exactly what a what-if needs: the answer has to start from your scene, not a generic one. FastPAN2 makes it fast enough to be interactive, and serving it through Reactor means anyone can use it without a GPU.

**Real-world uses**

- **Learning:** physics and cause and effect, made visible. "What if the ramp were steeper?"
- **Safety and planning:** preview a hazard before it happens. "What if this stack of boxes gets bumped?"
- **Creators and storytellers:** storyboard a scene from a single reference photo.
- **Robotics and product teams:** a quick visual sanity check of an action in a real environment before trying it.

**Technical implementation**

- Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind 4, Postgres with Drizzle ORM.
- **PAN 2 integration** (`src/lib/pan2.ts`): FastPAN2 on Reactor (`reactor/fast-pan2`): upload the photo as `starting_frame`, `POST /generations` with the caption in `raw` mode (or FastPAN2's own rewriter in `rewrite` mode), poll, download `output.mp4`, and read `result.json` for the caption the clip was generated from. A self-hosted FastPAN2 worker (FastAPI, FastVideo, IFM's `pan2-guardrail` safety checks) is included as an alternative (`pan-worker/`).
- **Prompting** (`src/lib/caption.ts`): Claude (`claude-opus-5-5`) uses structured outputs to draft the caption from the image and the question. The code then builds PAN 2's exact seven-key caption (subject ids, gap-free time ranges, valid camera tags) before sending it raw. If Claude declines a request, the app falls back safely.
- **Product:** accounts (email and Google), per-user hourly limits, moderation states ("blocked by safety filter"), file storage (Vercel Blob or local disk with video range requests), video posts in the feed, and a PWA with an offline page.
- CI on every push: lint, type-check, migrations, build and HTTP smoke tests.

**Team:** [names and roles]
**Repo:** [link: currently private; make public or share access if required]
**Live app:** https://iffyverse.vercel.app
**Pitch deck:** https://iffyverse.vercel.app/deck/iffyverse-pitch-deck.pdf
**Demo video:** https://iffyverse.vercel.app/video/iffyverse-hackathon-demo.mp4
**Post:** [link to X or LinkedIn post]

---

## 2. Pitch deck: outline and speaker notes

**The finished deck (7 slides):**

- PDF: https://iffyverse.vercel.app/deck/iffyverse-pitch-deck.pdf
- Web page: https://iffyverse.vercel.app/deck/index.html
- In this repo: [deck/iffyverse-pitch-deck.pdf](deck/iffyverse-pitch-deck.pdf)

The outline and speaker notes it was built from:

Aim for 7 slides and about 3 minutes. Put the demo video on slide 4 so it plays even if the live demo fails.

| # | Slide | On the slide | What to say |
|---|---|---|---|
| 1 | **Title** | "iffyverse: watch your what-ifs." One striking simulation frame. Team names. | "We built iffyverse: you take a photo, ask *what if*, and PAN 2 shows you what happens next." |
| 2 | **The problem** | "We think in what-ifs. AI can describe them, but it can't show *your* world." Three example questions over photos. | "Text models describe, video models invent. Neither starts from the scene in front of you and follows physics. That's what a world model is for." |
| 3 | **How it works** | Flow: Photo + "what if" → Claude writes PAN 2 structured caption → FastPAN2 on Reactor → video + event timeline → share. | "Claude reads the image and writes the structured caption PAN 2 is trained on: subjects, timed events, camera. FastPAN2 on Reactor simulates it from your photo as the first frame." |
| 4 | **Demo** | Embedded demo video (section 3), or go live. | Narrate one simulation end to end: upload, ask, timeline, video, share. |
| 5 | **Why it matters** | Four tiles: Learning · Safety and planning · Creators · Robotics. One line each. | "Anywhere someone asks 'what would happen if…' about a real place, iffyverse lets them see it before it happens." |
| 6 | **Under the hood** | Stack diagram. Callouts: structured caption via structured outputs, Reactor clip API, guardrails, video storage, CI. | "It's a real product, not a notebook: accounts, limits, moderation, sharing, installable on phones. You can also run FastPAN2 yourself with our worker." |
| 7 | **What's next** | Branching what-ifs (continue from the last frame), side-by-side comparisons ("left vs right"), classroom packs, an API for robotics teams. Call to action: "Try it / follow @[handle]". | "Next we'll chain simulations so you can explore a tree of outcomes. Thanks!" |

Tips for the judging criteria:

- **Use of PAN 2:** show the event timeline next to the video, so judges see the structured caption PAN 2 was given.
- **Technical implementation:** mention the schema-validated captions, the Reactor integration and the guardrails in one sentence.
- **Social traction:** put the post link and its view count on the last slide if it has some views by 5:45 PM.

---

## 3. Demo video: 90-second script

Record the screen (QuickTime → File → New Screen Recording, or Loom) at 1280×720 or higher. Use a real photo you took at the venue; it makes the strongest hook.

| Time | On screen | Voiceover |
|---|---|---|
| 0:00–0:08 | The best finished simulation playing full-screen | "What if you could see what happens next, before it happens?" |
| 0:08–0:18 | iffyverse home, then Studio, then open a universe | "This is iffyverse. It's built on IFM's PAN 2 world model, running FastPAN2 on Reactor." |
| 0:18–0:35 | Upload a photo, tap an example chip or type a what-if, set 10 s, click **Simulate** | "Upload any photo, ask a what-if, and choose how long to simulate." |
| 0:35–0:50 | Card shows "Rendering on PAN 2…"; open **Show simulation plan** | "Claude reads the scene and writes PAN 2's structured caption: who's in it, and a timed list of events." |
| 0:50–1:10 | Video plays; pause on a key moment | "PAN 2 takes your photo as the first frame and simulates the next ten seconds." |
| 1:10–1:22 | Click **Share to feed**, show it in the feed; click **Post on X** | "Share it with the community, or post it straight to X." |
| 1:22–1:30 | Two or three other simulations in quick cuts, then the logo | "iffyverse. Watch your what-ifs." |

Have 2 or 3 finished simulations ready before you record, because rendering takes time. Cut the waiting out in editing.

---

## 4. Social posts (required: tag IFM)

**Attach the demo video to the post**; native video gets far more views than a link. Post it as early as possible, since "Social traction" is judged on views and engagement.

### X (single post, under 280 characters)

> What if you could watch your what-ifs? 🌍
>
> Built iffyverse at the @IFM_AI PAN 2 Build Day: upload a photo, ask "what if…", and FastPAN2 simulates what happens next.
>
> Photo → Claude-written world-model caption → PAN 2 video → share.
>
> #PAN2 #WorldModels

### X thread (optional replies)

> 1/ How it works: PAN 2 is a world model. It takes your photo as the exact first frame and simulates the next 5–20 s. Claude turns your question into PAN 2's structured caption (subjects + timed events + camera).

> 2/ Every simulation shows its event timeline next to the video, and you can share it to the iffyverse feed or here in one click. Served on Reactor, so no GPU needed.

> 3/ Built in a day with Next.js, Postgres, Claude and FastPAN2. Thanks @IFM_AI and the B.E.L.L.E community for hosting! [demo link]

### LinkedIn

> **What if you could see what happens next, before it happens?**
>
> Today at the IFM PAN 2 World Model Build Day in San Francisco, [we / I] built **iffyverse**: upload a photo of a real scene, ask "what if…", and IFM's PAN 2 world model (FastPAN2, served on Reactor) simulates the next few seconds as video.
>
> How it works:
> 🖼️ Your photo becomes the exact first frame
> 🧠 Claude rewrites your question into PAN 2's structured caption: subjects, timed events, camera
> 🎬 FastPAN2 simulates what happens
> 🔁 Share it to the community feed or to X in one click
>
> Where we see it going: visual physics lessons, previewing safety hazards, storyboarding from one reference photo, and quick sanity checks for robotics teams.
>
> Thank you to the Institute of Foundation Models and the B.E.L.L.E Community for a great build day. [Demo video attached]
>
> #PAN2 #WorldModels #AI #Hackathon

On LinkedIn, type "@Institute of Foundation Models" and pick the company page from the menu so the tag links.
