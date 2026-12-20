"""Video-map stage invariants, on real media already in projects/.

Not a visual test: it asserts the map's contract - shots tile the timeline,
every measurement is present and finite, a source without audio degrades
instead of failing - using the AV-15 project media (short and local).
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MEDIA = os.path.join(ROOT, "projects", "av15-golden-zone", "media")
PY = os.path.join(ROOT, "analysis", ".venv", "bin", "python")


@unittest.skipUnless(os.path.exists(PY) and os.path.exists(os.path.join(MEDIA, "base.mp4")),
                     "analysis venv or AV-15 project media not present")
class VideoMapTest(unittest.TestCase):
    def _run(self, media):
        out = tempfile.mkdtemp(prefix="vmap-")
        r = subprocess.run(
            [PY, "-m", "avs_analysis", "video-map", "--input", media, "--out", out, "--fingerprint", "test"],
            cwd=os.path.join(ROOT, "analysis"), capture_output=True, text=True, timeout=1200,
        )
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        with open(os.path.join(out, "video-map.json"), encoding="utf-8") as fh:
            return json.load(fh)

    def test_shots_tile_the_timeline_and_are_measured(self):
        d = self._run(os.path.join(MEDIA, "base.mp4"))
        self.assertEqual(d["status"], "ok")
        dur = d["video"]["durationSec"]
        shots = d["shots"]
        self.assertTrue(shots)
        self.assertEqual(shots[0]["startSec"], 0)
        self.assertAlmostEqual(shots[-1]["endSec"], dur, delta=0.2)
        for a, b in zip(shots, shots[1:]):
            self.assertAlmostEqual(a["endSec"], b["startSec"], delta=0.05, msg="no gap or overlap")
        for s in shots:
            self.assertGreaterEqual(s["durationSec"], 0)
            self.assertIsNotNone(s.get("meanLuma"))
            self.assertIsNotNone(s.get("motionEnergy"))
            self.assertTrue(s.get("dominantColors"))
            self.assertAlmostEqual(sum(c["share"] for c in s["dominantColors"]), 1.0, delta=0.02)

    def test_source_without_audio_degrades_instead_of_failing(self):
        d = self._run(os.path.join(MEDIA, "overlay", "meme.mov"))
        self.assertEqual(d["status"], "ok")
        self.assertIn("no audio stream", d["sources"]["asr"])
        self.assertIn("no audio stream", d["sources"]["beats"])
        self.assertEqual(d["onsetsSec"], [])
        self.assertEqual(d["summary"]["shotCount"], len(d["shots"]))


if __name__ == "__main__":
    unittest.main()
