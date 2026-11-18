"""Build localized, captioned walkthroughs from CartJoin's published tour screens.

Run from the platform root with Python, Pillow and ffmpeg on PATH.
"""

import argparse
import concurrent.futures
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Lock

from PIL import Image, ImageDraw, ImageOps


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
SOURCES = ROOT / "src" / "app" / "guides"
SIZE = (1280, 720)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def asset(path):
    result = (PUBLIC / path.lstrip("/")).resolve()
    if not result.is_relative_to(PUBLIC) or not result.is_file():
        raise ValueError(f"Missing tour image: {path}")
    return result


def screen_role(path):
    prefix = path.split("-")[0]
    return "customer" if prefix in {"guest", "checkout", "discovery"} else prefix


def from_step(step, lang):
    localized = lang == "ar" and step.get("imageAr")
    image = step["imageAr"] if localized else step["image"]
    focus = step.get("focusAr", step["focus"]) if localized else step["focus"]
    caption = step["title"][lang] + ". " + step["body"][lang]
    return (asset("guided-screens/" + image), tuple(focus), caption)


def sequences():
    data = read(SOURCES / "screen-walkthroughs.json")
    images = read(SOURCES / "tour-images.json")
    guides = {g["id"]: (g, read(PUBLIC / "guided-screens" / (g["id"] + ".json"))["steps"]) for g in data}
    for lang in ("en", "ar"):
        for gid, (_, steps) in guides.items():
            yield lang, "g-" + gid, [from_step(s, lang) for s in steps]
        for f in read(SOURCES / "tour-inventory.json"):
            role = "customer" if f["role"] == "user" else f["role"]
            exact = images.get(f["role"] + ":" + f["path"], {}).get(lang) or f.get("image" + lang.title())
            headline = f[lang] + ". " + f["descriptionAr" if lang == "ar" else "description"]
            if "clipDetail" in f:
                detail = f["clipDetail"][lang]
                yield lang, "f-" + f["id"], [
                    (asset(exact), None, headline),
                    (asset(detail["image"]), tuple(detail["focus"]), detail["caption"]),
                ]
                continue
            area = f.get("area", "")
            match = next((guides[k] for k in ["feature-" + area, area, "feature-merchant-onboarding" if area == "subscriptions" else ""] if k in guides and role in guides[k][0]["roles"]), None)
            steps = match[1] if match else []
            own_steps = [s for s in steps if screen_role(s["image"]) == role]
            relevant = own_steps or steps
            shots = [(asset(exact), None, headline)] if exact else []
            for index, s in enumerate(relevant[:2 if exact else 3]):
                path, focus, caption = from_step(s, lang)
                if index == 0:
                    qualifier = "مثال من الجولة المرتبطة. " if lang == "ar" else "Related walkthrough. "
                    if not exact:
                        shots.append((path, None, headline))
                    caption = qualifier + caption
                shots.append((path, focus, caption))
            if not shots:
                raise ValueError("No screen evidence for " + f["id"])
            yield lang, "f-" + f["id"], shots


def stamp(seconds):
    return f"{seconds//3600:02d}:{seconds//60%60:02d}:{seconds%60:02d}.000"


def render_image(path, focus, closeup):
    with Image.open(path) as original:
        image = original.convert("RGB")
    w, h = image.size
    if focus:
        x, y, width, height = focus
        left, top = int(w*x/100), int(h*y/100)
        right, bottom = min(w, int(w*(x+width)/100)), min(h, int(h*(y+height)/100))
        if right > left and bottom > top and width*height < 5800:
            if closeup:
                # Allow enough room around the control to recognize the page.
                factor = min(.92, max(.61, width/100+.13, height/100+.18))
                cw, ch = max(1,round(w*factor)), max(1,round(h*factor))
                cx = max(0,min(w-cw,(left+right-cw)//2))
                cy = max(0,min(h-ch,(top+bottom-ch)//2))
                image = image.crop((cx,cy,cx+cw,cy+ch))
                left,top,right,bottom=left-cx,top-cy,right-cx,bottom-cy
            ImageDraw.Draw(image).rounded_rectangle((left,top,right,bottom),radius=5,outline="#a0752e",width=3)
    canvas = Image.new("RGB", SIZE, "#f5f2ed")
    fit = ImageOps.contain(image,SIZE,Image.Resampling.LANCZOS)
    canvas.paste(fit,((SIZE[0]-fit.width)//2,(SIZE[1]-fit.height)//2))
    stream = io.BytesIO()
    canvas.save(stream,"JPEG",quality=91)
    return stream.getvalue()


def encode(job, output, cache, lock):
    lang, name, shots = job
    folder = output / lang
    folder.mkdir(parents=True,exist_ok=True)
    video, vtt = folder / (name+".mp4"), folder / (name+".vtt")
    cues = ["WEBVTT",""]
    images = []
    seconds = 0
    for path, focus, caption in shots:
        duration = max(4, min(9,round(len(caption)/18)))
        images.extend([(path, focus, False)]*2 + [(path, focus, True)]*(duration-2))
        clean = " ".join(caption.replace("-->", "→").split())
        cues.extend([f"{stamp(seconds)} --> {stamp(seconds+duration)}",clean,""])
        seconds += duration
    vtt.write_text("\n".join(cues)+"\n",encoding="utf-8")
    key = hashlib.sha256(repr(images).encode()).hexdigest()
    with lock:
        existing = cache.get(key)
    if existing and existing.exists():
        if video.exists():
            video.unlink()
        try:
            os.link(existing,video)
        except OSError:
            shutil.copyfile(existing,video)
        return
    # Encode on the output volume but outside the static route, then publish the finished file.
    work_dir = ROOT / ".angular" / "tour-encoding"
    work_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work_dir) as temporary:
        scratch = Path(temporary)
        frames = {}
        entries = []
        for descriptor in images:
            if descriptor not in frames:
                frame = f"{len(frames)}.jpg"
                (scratch/frame).write_bytes(render_image(*descriptor))
                frames[descriptor] = frame
            entries.extend(["file '"+frames[descriptor]+"'", "duration 1"])
        entries.append(entries[-2])
        (scratch/"frames.txt").write_text("\n".join(entries),encoding="utf-8")
        temp_video = scratch / "clip.mp4"
        subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i","frames.txt","-t",str(seconds),"-vf","fps=4","-c:v","libx264","-threads","1","-preset","veryfast","-tune","stillimage","-crf","22","-pix_fmt","yuv420p","-movflags","+faststart",str(temp_video)],cwd=scratch,check=True)
        temp_video.replace(video)
    with lock:
        cache[key]=video


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prefix",default="",help="Only render IDs starting with this prefix")
    parser.add_argument("--workers",type=int,default=4)
    args=parser.parse_args()
    output=PUBLIC/"tour-media"
    jobs=[j for j in sequences() if j[1].startswith(args.prefix)]
    jobs.sort(key=lambda j: (not (j[1].startswith("g-customer") or j[1].startswith("f-user")),j[0],j[1]))
    cache,lock={},Lock()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures=[executor.submit(encode,j,output,cache,lock) for j in jobs]
        for i,done in enumerate(concurrent.futures.as_completed(futures),1):
            done.result()
            if i % 50 == 0 or i==len(jobs):
                print(f"{i}/{len(jobs)} clips",flush=True)


if __name__ == "__main__":
    main()
