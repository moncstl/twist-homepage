#!/usr/bin/env python3
"""Read the public homepage PR/run metadata for a Paseo observer; no logs or writes."""
import argparse
from datetime import datetime, timezone
import json
import re
import urllib.request

REPO="moncstl/twist-homepage"
BASE="https://api.github.com/repos/"+REPO
VISIBLE="https://github.com/"+REPO
LIMIT=500_000

class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self, *args, **kwargs): return None

def fetch(path):
 # Intentionally do not acquire auth or accept an arbitrary URL from event payloads.
 if path not in ("/actions/runs?per_page=12","/pulls/17","/pulls/18"):
  raise ValueError("outside the observer's read scope")
 req=urllib.request.Request(BASE+path,headers={"User-Agent":"MarketOperationsObserver/1.0",
                                               "Accept":"application/vnd.github+json"})
 with urllib.request.build_opener(NoRedirect).open(req,timeout=15) as response:
  raw=response.read(LIMIT+1)
 if len(raw)>LIMIT:raise ValueError("GitHub metadata response exceeds limit")
 return json.loads(raw)

def timestamp(s):
 try:
  t=datetime.fromisoformat(s)
  return t.isoformat() if t.utcoffset() is not None else None
 except (TypeError,ValueError):return None

def sha(s):
 return s if isinstance(s,str) and re.fullmatch(r"[0-9a-f]{40}",s) else None

def envelope(data,prs,observed_at):
 """Only stable identifiers/status travel to Notion and Slack. No bodies, actor names or logs."""
 runs=[]
 for x in data.get("workflow_runs",[]):
  n=x.get("id")
  if type(n) is not int or n<1:continue
  conclusion=x.get("conclusion")
  status=x.get("status")
  level=("needs_review" if status=="completed" and conclusion in
         {"failure","timed_out","startup_failure","action_required"} else
         "success" if status=="completed" and conclusion=="success" else
         "non_success" if status=="completed" else "pending")
  runs.append({"key":f"github:{REPO}:run:{n}","repository":REPO,
               "workflow_id":x.get("workflow_id") if type(x.get("workflow_id")) is int else None,
               "event":x.get("event") if x.get("event") in ("push","schedule","pull_request","workflow_dispatch","dynamic") else None,
               "status":status if status in ("queued","in_progress","completed","waiting","requested","pending") else "unknown",
               "conclusion":conclusion if conclusion in ("success","failure","neutral","cancelled","skipped","timed_out","action_required","stale","startup_failure") else None,
               "severity":level,"head_sha":sha(x.get("head_sha")),
               "started_at":timestamp(x.get("run_started_at")),"updated_at":timestamp(x.get("updated_at")),
               "source_url":f"{VISIBLE}/actions/runs/{n}"})
 pull=[]
 for n,x in prs.items():
  if n not in (17,18) or x.get("number")!=n:continue
  pull.append({"key":f"github:{REPO}:pr:{n}","state":x.get("state") if x.get("state") in ("open","closed") else "unknown",
               "merged":x.get("merged") is True,"head_sha":sha((x.get("head") or {}).get("sha")),
               "source_url":f"{VISIBLE}/pull/{n}"})
 return {"schema":"market_ops_metadata/v1","observed_at":observed_at,"runs":runs,"pull_requests":pull,
         "publish_verified":None,"missed_schedule_verified":None,
         "notes":["Action success is not data publication. Match runtime and public artifact date/hash separately.",
                  "This is a bounded recent-run list; an absent run does not establish a missed schedule.",
                  "No raw logs, personal data, secrets, account changes, notifications or deployments."]}

if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__)
 parser.parse_args()
 print(json.dumps(envelope(fetch("/actions/runs?per_page=12"),{n:fetch(f"/pulls/{n}") for n in (17,18)},
                           datetime.now(timezone.utc).isoformat()),ensure_ascii=False,indent=2))
