"""Shot-boundary detection with PySceneDetect."""
import os


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    try:
        from scenedetect import open_video, SceneManager
        from scenedetect.detectors import ContentDetector
    except ImportError as exc:
        return {"status": "unavailable", "error": f"scenedetect not installed: {exc}"}

    threshold = float(params.get("threshold", 27.0))
    min_scene_len = int(params.get("minSceneLen", 15))
    video = open_video(input_path)
    fps = float(video.frame_rate)
    manager = SceneManager()
    manager.add_detector(ContentDetector(threshold=threshold, min_scene_len=min_scene_len))
    manager.detect_scenes(video, show_progress=False)
    scene_list = manager.get_scene_list()

    scenes = []
    for start, end in scene_list:
        scenes.append({
            "startSec": round(start.get_seconds(), 3),
            "endSec": round(end.get_seconds(), 3),
            "startFrame": start.get_frames(),
            "endFrame": end.get_frames(),
        })
    return {
        "status": "ok",
        "tool": "PySceneDetect",
        "detector": "ContentDetector",
        "threshold": threshold,
        "fps": fps,
        "sceneCount": len(scenes),
        "scenes": scenes,
        "cuts": [s["startSec"] for s in scenes[1:]],
    }
