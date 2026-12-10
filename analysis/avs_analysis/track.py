"""Subject/face box tracking.

Default detector: OpenCV Haar cascade (bundled, offline, low precision).
Optional: MediaPipe Tasks, only when a .task model path is supplied.
Boxes are anonymous - this never claims to identify a person.
"""
import os


def detect_opencv(frame, cascade):
    import cv2
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    faces = cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(48, 48))
    h, w = gray.shape[:2]
    return [
        {"x": int(x), "y": int(y), "w": int(fw), "h": int(fh),
         "nx": round(x / w, 4), "ny": round(y / h, 4), "nw": round(fw / w, 4), "nh": round(fh / h, 4),
         "confidence": 0.5}
        for (x, y, fw, fh) in faces
    ]


def smooth(boxes_by_time, alpha=0.35):
    """Exponential smoothing of the largest box, per axis, with a deadband."""
    path = []
    prev = None
    for item in boxes_by_time:
        if not item["boxes"]:
            path.append({"timeSec": item["timeSec"], "box": None, "state": "no-detection"})
            continue
        box = max(item["boxes"], key=lambda b: b["nw"] * b["nh"])
        cur = {k: box[k] for k in ("nx", "ny", "nw", "nh")}
        if prev is None:
            prev = cur
        else:
            for k in cur:
                delta = cur[k] - prev[k]
                if abs(delta) < 0.002:
                    continue
                prev[k] = prev[k] + alpha * delta
        path.append({"timeSec": item["timeSec"], "box": dict(prev), "state": "tracked"})
    return path


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    try:
        import cv2
    except ImportError as exc:
        return {"status": "unavailable", "error": f"opencv not installed: {exc}"}

    sample_sec = float(params.get("sampleSec", 1.0))
    max_frames = int(params.get("maxFrames", 240))
    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        return {"status": "error", "error": "could not open video"}
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total / fps if fps else 0

    cascade_path = os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml")
    cascade = cv2.CascadeClassifier(cascade_path)
    detector = "opencv-haar"
    if cascade.empty():
        cap.release()
        return {"status": "unavailable", "error": "OpenCV Haar cascade missing"}

    samples = []
    t = 0.0
    count = 0
    while t < duration and count < max_frames:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
        if not ok:
            break
        samples.append({"timeSec": round(t, 3), "boxes": detect_opencv(frame, cascade)})
        t += sample_sec
        count += 1
    cap.release()

    path = smooth(samples)
    with_face = sum(1 for s in samples if s["boxes"])
    return {
        "status": "ok",
        "tool": detector,
        "detector": detector,
        "precisionNote": "Haar is a low-precision face detector; boxes are anonymous regions, not identities.",
        "sampledFrames": count,
        "framesWithDetection": with_face,
        "detectionRate": round(with_face / count, 3) if count else 0.0,
        "samples": samples,
        "smoothedPath": path,
        "confidence": round(min(1.0, (with_face / count) * 0.6), 3) if count else 0.0,
    }
