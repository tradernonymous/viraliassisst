"""Content-addressed JSON cache for analysis results."""
import hashlib
import json
import os


class Cache:
    def __init__(self, root):
        self.root = root
        os.makedirs(self.root, exist_ok=True)

    @staticmethod
    def key(fingerprint, stage, params, tool_version):
        payload = json.dumps(
            {"fingerprint": fingerprint, "stage": stage, "params": params, "tool": tool_version},
            sort_keys=True, separators=(",", ":"),
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

    def _path(self, key):
        return os.path.join(self.root, key + ".json")

    def get(self, key):
        path = self._path(key)
        if not os.path.exists(path):
            return None
        try:
            with open(path, encoding="utf-8") as fh:
                return json.load(fh)
        except (OSError, json.JSONDecodeError):
            return None

    def put(self, key, value):
        path = self._path(key)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(value, fh, sort_keys=True)
        os.replace(tmp, path)
