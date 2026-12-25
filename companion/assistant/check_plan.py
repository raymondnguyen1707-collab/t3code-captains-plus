"""Checks a day's plan before the T3 window shows it. Usage: check_plan.py YYYY-MM-DD"""
import json, os, re, sys
from pathlib import Path
from urllib.parse import urlparse

day = sys.argv[1] if len(sys.argv) == 2 else ""
if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
    sys.exit("usage: check_plan.py YYYY-MM-DD")
folder = Path(os.environ.get("T3_COMPANION_DATA", Path.home() / "Library/Application Support/T3 Companion"))
try:
    plan = json.loads((folder / "plans" / f"{day}.json").read_text())
except (OSError, ValueError) as error:
    sys.exit(f"cannot read: {error}")

problems = []
def text(value, name, most=400):
    if not isinstance(value, str) or not value.strip(): problems.append(f"{name}: needs text")
    elif len(value) > most: problems.append(f"{name}: over {most} characters")
def rows(name, keys, most):
    value = plan.get(name)
    if not isinstance(value, list) or len(value) > most: return problems.append(f"{name}: needs a list of at most {most}")
    for index, row in enumerate(value):
        for key in keys: text(row.get(key) if isinstance(row, dict) else None, f"{name}[{index}].{key}")

if not isinstance(plan, dict): sys.exit("not an object")
text(plan.get("note"), "note", 600)
rows("priorities", ["id", "title", "why"], 3)
rows("habits", ["id", "title"], 2)
ids = [row.get("id") for name in ("priorities", "habits") for row in plan.get(name) or [] if isinstance(row, dict)]
if len(ids) != len(set(ids)) or "learning" in ids: problems.append("ids: must differ, and 'learning' is taken")
lesson = plan.get("learning", "")
if lesson is not None:
    if not isinstance(lesson, dict): problems.append("learning: needs an object or null")
    else:
        for key in ("title", "why"): text(lesson.get(key), f"learning.{key}")
        url = urlparse(str(lesson.get("url")))
        if url.scheme != "https" or not url.hostname: problems.append("learning.url: needs an https link")
        if lesson.get("kind") not in ("video", "blog"): problems.append("learning.kind: video or blog")
        if type(lesson.get("minutes")) is not int or not 1 <= lesson["minutes"] <= 120: problems.append("learning.minutes: whole number")
if "review" not in plan: problems.append("review: missing, use null")
elif plan["review"] is not None: text(plan["review"], "review", 1200)
sys.exit("\n".join(problems)) if problems else print("ok")
