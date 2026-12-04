from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from market_ops_status import envelope,fetch

class ObserverTest(unittest.TestCase):
 def test_public_metadata_only_and_failure_classes(self):
  x={"workflow_runs":[{"id":7,"name":"Raw ignored title","event":"schedule","status":"completed","conclusion":"failure","head_sha":"a"*40,
                       "logs_url":"secret-raw-log","html_url":"http://untrusted/","actor":{"email":"ignore"}}]}
  y=envelope(x,{17:{"number":17,"state":"open","merged":False,"head":{"sha":"z"*40},"body":"untrusted"}},None)
  self.assertEqual(y["runs"][0]["severity"],"needs_review")
  self.assertTrue(y["runs"][0]["source_url"].endswith("/actions/runs/7"))
  self.assertIsNone(y["pull_requests"][0]["head_sha"])
  self.assertIsNone(y["publish_verified"])
  for forbidden in ("untrusted","secret-raw-log","ignore"): self.assertNotIn(forbidden,str(y))
 def test_missing_runs_does_not_become_failed(self):
  self.assertIsNone(envelope({"workflow_runs":[]},{},None)["missed_schedule_verified"])
 def test_external_path_rejected(self):
  with self.assertRaisesRegex(ValueError,"outside"): fetch("/actions/runs/42/logs")

if __name__=="__main__":unittest.main(verbosity=2)
