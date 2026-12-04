import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("collector",Path(__file__).resolve().parents[1]/"tools/collect_market_evidence.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class EvidenceTests(unittest.TestCase):
    def test_rss(self):
        item = b"<item><title>Notice</title><link>https://www.federalreserve.gov/a</link><pubDate>Tue, 1 Dec 2026 16:00:00 -0500</pubDate></item>"
        rows=m.feed_rows(b"<rss><channel>"+item+item+b"</channel></rss>")
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["published_at"],"2026-12-01T21:00:00+00:00")
        self.assertEqual(rows[0]["entities"],[])
    def test_xml_rejects_doctype(self):
        with self.assertRaises(ValueError):
            m.feed_rows(b"<!DOCTYPE a><rss><channel/></rss>")
    def test_social_origin_and_reposts(self):
        post = {"author":{"did":m.FED_DID},"uri":"at://"+m.FED_DID+"/app.bsky.feed.post/abc","record":{"createdAt":"2026-12-01T16:00:00-05:00","text":"Not saved"},"indexedAt":"2026-12-01T21:01:00Z"}
        rows=m.social_rows(json.dumps({"feed":[{"post":post},{"post":post,"reason":{ "actor":"someone" }},{"post":dict(post,author={"did":"elsewhere"})}]}))
        self.assertEqual(len(rows),1)
        self.assertNotIn("text",rows[0])
        self.assertNotEqual(rows[0]["source_created_at"],rows[0]["indexed_at"])
    def test_publication_not_effective_or_precise_time(self):
        row=m.policy_row(json.dumps({"document_number":"2026-01052","title":"Sample","pdf_url":"https://www.govinfo.gov/a.pdf","publication_date":"2026-01-20"}))
        self.assertIsNone(row["effective_date"])
        self.assertIsNone(row["published_at"])
        self.assertIsNone(row["market_effect"])

if __name__=="__main__":
    unittest.main()
