"""AVS analysis workers. JSON in, JSON out; no network, no generative models.

Usage:
  python -m avs_analysis <stage> --input <file> --out <dir> --fingerprint <sha256:...> [--params '<json>']
Stages: asr, scenes, ocr, track, audio, windows, beats, fingerprint, video-map
"""
import argparse
import json
import os
import sys
import traceback

from .cache import Cache

TOOL_VERSION = "0.2.0"  # 0.2.0: OCR prefers RapidOCR, beats prefers librosa (benchmarked 2026-12-11)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="avs_analysis")
    parser.add_argument("stage", choices=["asr", "scenes", "ocr", "track", "audio", "windows", "beats", "fingerprint", "video-map"])
    parser.add_argument("--input", required=False, default="")
    parser.add_argument("--out", required=True)
    parser.add_argument("--fingerprint", default="")
    parser.add_argument("--params", default="{}")
    args = parser.parse_args(argv)
    params = json.loads(args.params or "{}")
    os.makedirs(args.out, exist_ok=True)
    cache = Cache(os.path.join(args.out, "cache"))

    try:
        if args.stage == "asr":
            from .asr import run
        elif args.stage == "scenes":
            from .scenes import run
        elif args.stage == "ocr":
            from .ocr import run
        elif args.stage == "track":
            from .track import run
        elif args.stage == "audio":
            from .audio_events import run
        elif args.stage == "beats":
            from .beats import run
        elif args.stage == "fingerprint":
            from .fingerprint import run
        elif args.stage == "video-map":
            from .video_map import run
        else:
            from .windows import run

        key = cache.key(args.fingerprint or args.input, args.stage, params, TOOL_VERSION)
        cached = None if params.get("force") else cache.get(key)
        if cached is not None:
            result = {**cached, "cached": True}
        else:
            result = run(args.input, args.out, params)
            result["cached"] = False
            if result.get("status") == "ok":
                cache.put(key, result)
        out_file = os.path.join(args.out, f"{args.stage}.json")
        with open(out_file, "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=2, sort_keys=True)
            fh.write("\n")
        print(json.dumps({"stage": args.stage, "status": result.get("status"), "out": out_file, "cached": result.get("cached")}))
        return 0 if result.get("status") == "ok" else 0
    except Exception as exc:  # report, do not pretend success
        result = {"stage": args.stage, "status": "error", "error": str(exc), "trace": traceback.format_exc()[-4000:]}
        with open(os.path.join(args.out, f"{args.stage}.json"), "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=2)
        print(json.dumps({"stage": args.stage, "status": "error", "error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
