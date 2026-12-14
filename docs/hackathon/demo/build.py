#!/usr/bin/env python3
"""Builds the iffyverse demo videos from captured product screens. Usage: build.py main|promo"""
import json, os, subprocess, sys, html
from concurrent.futures import ThreadPoolExecutor
D = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(D, "raw")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
XF = 0.4
NOTE = "Recorded on a local build · test clips"
CSS = """
*{box-sizing:border-box;margin:0}
body{width:1920px;height:1080px;overflow:hidden;background:#08081a;color:#fff;font-family:"SF Pro Display",-apple-system,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.shot{position:absolute;inset:0;background-repeat:no-repeat}
.scrim{position:absolute;left:0;right:0;bottom:0;height:430px;background:linear-gradient(to top,rgba(6,6,22,.97) 0%,rgba(6,6,22,.88) 45%,rgba(6,6,22,0) 100%)}
.cap{position:absolute;left:84px;right:420px;bottom:64px}
.kicker{font-size:23px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#a78bfa;margin-bottom:16px}
.head{font-size:58px;font-weight:700;line-height:1.12;letter-spacing:-.02em;text-wrap:balance}
.sub{font-size:28px;color:#c7c8e6;margin-top:14px}
.note{position:absolute;bottom:38px;right:84px;font-size:17px;color:#b9bad6}
.scrim.top{top:0;bottom:auto;transform:scaleY(-1)}.cap.top{top:54px;bottom:auto}
.mark,.note{text-shadow:0 2px 12px rgba(0,0,0,.9)}
.mark{position:absolute;right:84px;bottom:72px;font-size:34px;font-weight:700;letter-spacing:-.02em}
.g{background:linear-gradient(90deg,#a78bfa,#22d3ee);-webkit-background-clip:text;color:transparent}
.card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 160px;
 background:radial-gradient(900px 620px at 18% 12%,rgba(124,58,237,.42),transparent 70%),radial-gradient(900px 620px at 86% 92%,rgba(34,211,238,.24),transparent 70%),#08081a}
.huge{font-size:230px;font-weight:800;letter-spacing:-.05em;line-height:1}
.big{font-size:104px;font-weight:800;letter-spacing:-.035em;line-height:1.06;text-wrap:balance}
.lead{font-size:40px;color:#c7c8e6;margin-top:36px;text-wrap:balance}
.cols{display:flex;gap:56px;margin-top:56px;text-align:left}
.col{width:640px;border:1px solid rgba(255,255,255,.14);border-radius:28px;padding:40px 44px;background:rgba(255,255,255,.04)}
.col h3{font-size:26px;letter-spacing:.18em;text-transform:uppercase;margin-bottom:22px}
.col li{font-size:34px;line-height:1.5;list-style:none}
.live h3{color:#34d399}.next h3{color:#a78bfa}
.url{font-size:44px;margin-top:44px;padding:16px 38px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06)}
"""
def shot(img, kicker, head, sub="", zoom=1.0, ox=50, oy=50, top=False):
    t = " top" if top else ""
    return f'<div class="shot" style="background-image:url(file://{RAW}/{img}.png);background-size:{zoom*100}% auto;background-position:{ox}% {oy}%"></div><div class="scrim{t}"></div><div class="note">{NOTE}</div><div class="cap{t}"><div class="kicker">{kicker}</div><div class="head">{head}</div>{f"<div class=sub>{sub}</div>" if sub else ""}</div><div class="mark">iffy<span class="g">verse</span></div>'
def card(inner): return f'<div class="card">{inner}</div>'
BRAND = card('<div class="big" style="font-size:190px">iffy<span class="g">verse</span></div><div class="lead">Ask what if. Watch what happens.</div><div class="url">iffyverse.vercel.app</div><div class="lead" style="font-size:28px;margin-top:40px">Built on the PAN 2 world model · IFM Build Day 2026</div>')
ROADMAP = card('<div class="big" style="font-size:76px">Honest about what is live</div><div class="cols"><div class="col live"><h3>Live today</h3><ul><li>Photo → video with PAN 2</li><li>Multi-scene sequences</li><li>Claude scene planning</li><li>Feed, Explore, Messages</li><li>Market and Work</li><li>Per-user spending limits</li></ul></div><div class="col next"><h3>On the roadmap</h3><ul><li>Image generation</li><li>3D models and viewer</li><li>Robotics assembly</li><li>Communities</li><li>Single-file video export</li></ul></div></div>')
FR = {
 "hookA": card('<div class="huge">What <span class="g">if…?</span></div>'),
 "hookB": card('<div class="big">What if you could <span class="g">watch what happens next</span>, before it happens?</div>'),
 "landing": shot("landing", "Introducing", "iffyverse: the what-if creative network", "Built on the PAN 2 world model"),
 "studio": shot("studio", "AI Studio", "Upload a photo. Ask what if. Watch it play out."),
 "simEmpty": shot("sim-empty", "Step 1 · Start with an image", "Every creation starts from a real photo"),
 "simPhoto": shot("sim-whatif", "Step 1 · Start with an image", "Your photo becomes the exact first frame", zoom=1.4, ox=35, oy=100, top=True),
 "simPhotoZ": shot("sim-whatif", "Image generation · on the roadmap", "Today: start from any photo you have", top=True),
 "simWhatif": shot("sim-whatif", "Step 2 · Ask what if", "Type a what-if. Pick 5 to 20 seconds.", zoom=1.4, ox=90, oy=100, top=True),
 "simScenes": shot("sim-scenes", "Multi-scene video", "Add follow-up scenes. Each starts from the last frame.", zoom=1.3, ox=62, oy=45),
 "simPlayer": shot("sim-player", "Sequence player", "Play every scene back to back"),
 "chips": shot("sim-empty", "Beyond creative work", "Safety, physics, sports, robotics: ask the world model", zoom=1.5, ox=93, oy=100, top=True),
 "roadmap": ROADMAP,
 "feed": shot("feed", "Creator network", "Share simulations to the feed"),
 "explore": shot("explore", "Explore", "Discover clips and creators"),
 "profile": shot("profile", "Profiles", "Follow, like, comment and save"),
 "messages": shot("messages", "Messages", "Real-time chat with collaborators"),
 "market": shot("market", "Market", "Sell prompts, assets and services"),
 "work": shot("work", "Work", "Plan projects together"),
 "e2e1": shot("studio", "End to end · 1", "Open a universe"),
 "e2e2": shot("sim-whatif", "End to end · 2", "Upload a photo", zoom=1.25, ox=30, oy=100, top=True),
 "e2e3": shot("sim-scenes", "End to end · 3", "Ask what if, and add two more scenes"),
 "e2e4": shot("sim-running", "End to end · 4", "Scenes queue by themselves, within spending limits"),
 "e2e5": shot("sim-done", "End to end · 5", "Three scenes, one continuous world"),
 "e2e6": shot("sim-player", "End to end · 6", "Play all three as one sequence"),
 "e2e7": shot("feed-light", "Impact", "Teachers, engineers and creators test ideas in seconds", "Light and dark themes"),
 "brand": BRAND,
}
SPECS = {
 "main": dict(out="iffyverse-hackathon-demo.mp4", end=160.0, voice_gap=0.35,
  stills=[("hookA",0),("hookB",4),("landing",8),("studio",14),("simEmpty",20),("simPhoto",27),("simPhotoZ",35),("simWhatif",42),("simScenes",49),("simPlayer",57),
          ("chips",65),("roadmap",75),("feed",87),("explore",93),("profile",98),("messages",103),("market",108.5),("work",112),
          ("e2e1",115),("e2e2",119),("e2e3",123.5),("e2e4",129),("e2e5",134.5),("e2e6",139.5),("e2e7",144.5),("brand",150)],
  voice=[(0,8,"What if you could watch what happens next, before it happens?"),
   (8,14,"This is Iffy verse. A creative social network built on the Pan 2 world model."),
   (14,20,"Upload a photo, ask what if, and watch the world play it out."),
   (20,27,"Every creation starts with an image. Drop in any photo: your desk, a street, a lab bench."),
   (27,35,"It becomes the exact first frame, and Claude studies the scene, so the simulation starts from your real world."),
   (35,42,"Built-in image generation is on our roadmap."),
   (42,49,"Type a what-if and choose a length. Pan 2 simulates the next five to twenty seconds."),
   (49,57,"Want a longer story? Add follow-up scenes. Each one starts from the last frame of the one before."),
   (57,65,"Then play every scene back to back."),
   (65,75,"Because Pan 2 is a world model, the same tool answers serious questions. Will the shelf tip? What does the robot arm do next?"),
   (75,87,"We are honest about what is live today. Full 3 D and robotics studios are next on our roadmap."),
   (87,93,"Iffy verse is also a complete creator network. Share simulations to the feed."),
   (93,98,"Discover clips and creators in Explore."),
   (98,103,"Follow, like, comment and save."),
   (103,108.5,"Message collaborators in real time."),
   (108.5,115,"Sell assets in the Market, and plan projects in Work. Communities come next."),
   (115,119,"Here it is, end to end. Open a universe."),
   (119,123.5,"Upload a photo."),
   (123.5,129,"Ask what if the ball rolls down the ramp. Add two more scenes."),
   (129,134.5,"Each scene queues by itself, with spending limits keeping costs safe."),
   (134.5,139.5,"Three scenes, one continuous world."),
   (139.5,144.5,"Play all three as one sequence, then share it."),
   (144.5,150,"Teachers, engineers and creators can test ideas in seconds."),
   (150,160,"Iffy verse. Ask what if. Watch what happens.")]),
 "promo": dict(out="iffyverse-promo-30s.mp4", end=30.0, voice_gap=0.3,
  stills=[("hookA",0),("landing",3.5),("simScenes",9.5),("simPlayer",14.5),("feed",19),("brand",24)],
  voice=[(0,3.5,"What if you could watch what happens next?"),
   (3.5,9.5,"Iffy verse turns any photo into a simulation, powered by the Pan 2 world model."),
   (9.5,19,"Chain scenes into a story, and play them back to back."),
   (19,24,"Share it with a community of creators."),
   (24,30,"Iffy verse. Ask what if.")]),
}
def run(cmd, **kw): return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)
def dur(p): return float(run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",p]).stdout.strip())
def render_frame(name):
    hp, pp = os.path.join(D,"frames",name+".html"), os.path.join(D,"frames",name+".png")
    open(hp,"w").write(f"<!doctype html><meta charset=utf-8><style>{CSS}</style><body>{FR[name]}</body>")
    for attempt in range(4):
        try:
            run([CHROME,"--headless=new",f"--screenshot={pp}","--window-size=1920,1080","--hide-scrollbars","--force-device-scale-factor=1",f"--user-data-dir={D}/frames/.p-{name}-{attempt}","file://"+hp], timeout=60)
            if os.path.getsize(pp) > 10000: break
        except Exception as e:
            if attempt == 3: raise
    return pp
def clip(args):
    i, name, d, work = args
    n = round(d*30); zin = i % 2 == 0
    z = f"1+0.045*on/{n}" if zin else f"1.045-0.045*on/{n}"
    out = os.path.join(work, f"c{i:02d}.mp4")
    run(["ffmpeg","-y","-loglevel","error","-i",os.path.join(D,"frames",name+".png"),"-vf",
         f"scale=2880:1620:flags=bicubic,zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s=1920x1080:fps=30,format=yuv420p",
         "-frames:v",str(n),"-c:v","libx264","-preset","veryfast","-crf","16",out])
    return out
def main(which):
    sp = SPECS[which]; work = os.path.join(D, "work-"+which); os.makedirs(work, exist_ok=True); os.makedirs(os.path.join(D,"frames"), exist_ok=True)
    st = sp["stills"]; names = sorted({n for n,_ in st})
    # narration
    voice = []
    for k,(a,b,text) in enumerate(sp["voice"]):
        aiff = os.path.join(work, f"v{k}.aiff"); run(["say","-v","Samantha","-o",aiff,text]); dd = dur(aiff)
        slack = (b-a) - sp["voice_gap"] - dd
        print(flush=True, end="") or print(f"voice {k}: {dd:5.2f}s in a {b-a:4.1f}s slot, slack {slack:5.2f}s" + ("  <-- TOO LONG" if slack < 0.2 else ""))
        voice.append((a+sp["voice_gap"], aiff, slack))
    if any(s < 0.05 for *_ , s in voice): sys.exit("narration does not fit; shorten the text")
    sys.stdout.flush()
    with ThreadPoolExecutor(3) as ex: list(ex.map(render_frame, names))
    # clips
    jobs = []
    for i,(name,t) in enumerate(st):
        nxt = st[i+1][1] if i+1 < len(st) else sp["end"]
        jobs.append((i, name, (nxt-t) + (XF if i+1 < len(st) else 0), work))
    with ThreadPoolExecutor(10) as ex: clips = list(ex.map(clip, jobs))
    cmd = ["ffmpeg","-y","-loglevel","error"]
    for c in clips: cmd += ["-i", c]
    for _,a,_ in voice: cmd += ["-i", a]
    fc, prev = [], "[0:v]"
    for i in range(1, len(clips)):
        fc.append(f"{prev}[{i}:v]xfade=transition=fade:duration={XF}:offset={st[i][1]}[x{i}]"); prev = f"[x{i}]"
    fc.append(f"{prev}fade=t=in:st=0:d=0.5,fade=t=out:st={sp['end']-0.6}:d=0.6[v]")
    mix = ""
    for k,(start,_,_) in enumerate(voice):
        fc.append(f"[{len(clips)+k}:a]aresample=48000,adelay={int(start*1000)}:all=1[a{k}]"); mix += f"[a{k}]"
    fc.append(f"{mix}amix=inputs={len(voice)}:normalize=0:duration=longest,apad,atrim=0:{sp['end']},loudnorm=I=-16:TP=-1.5:LRA=11[a]")
    out = os.path.join(D, sp["out"])
    cmd += ["-filter_complex",";".join(fc),"-map","[v]","-map","[a]","-t",str(sp["end"]),"-r","30","-c:v","libx264","-preset","medium","-crf","21","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-ar","48000","-movflags","+faststart",out]
    run(cmd); print("wrote", out, f"{dur(out):.2f}s", f"{os.path.getsize(out)/1e6:.1f} MB")
main(sys.argv[1])
