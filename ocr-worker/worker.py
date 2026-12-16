from __future__ import annotations

import base64
import json
import os
import sys
from contextlib import redirect_stdout
from statistics import mean

MAX_IMAGE_BYTES = 8 * 1024 * 1024


def write_message(payload: dict[str, object]) -> None:
    sys.stdout.write(json.dumps(payload, separators=(",", ":")) + "\n")
    sys.stdout.flush()


try:
    with redirect_stdout(sys.stderr):
        import cv2
        import numpy as np
        from fast_alpr import ALPR

        alpr = ALPR(
            detector_model=os.environ.get(
                "FASTALPR_DETECTOR_MODEL", "yolo-v9-t-384-license-plate-end2end"
            ),
            detector_providers=["CPUExecutionProvider"],
            ocr_model=os.environ.get("FASTALPR_OCR_MODEL", "cct-xs-v2-global-model"),
            ocr_device="cpu",
            ocr_providers=["CPUExecutionProvider"],
        )
except Exception:
    write_message(
        {
            "type": "startup_error",
            "message": "Local OCR could not load. Run `uv sync --project ocr-worker` and check that model downloads are available.",
        }
    )
    raise SystemExit(1)

write_message({"type": "ready"})

for raw_line in sys.stdin:
    request_id = None
    try:
        request = json.loads(raw_line)
        request_id = request.get("id")
        encoded = request.get("imageBase64")
        if not isinstance(request_id, str) or not isinstance(encoded, str):
            raise ValueError("Invalid worker request.")

        image_bytes = base64.b64decode(encoded, validate=True)
        if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
            raise ValueError("Invalid image size.")

        image_array = np.frombuffer(image_bytes, dtype=np.uint8)
        image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("Image decode failed.")

        with redirect_stdout(sys.stderr):
            results = alpr.predict(image)

        height, width = image.shape[:2]
        candidates: list[dict[str, object]] = []
        for result in results[:8]:
            ocr = result.ocr
            if ocr is None or not isinstance(ocr.text, str):
                continue

            box = result.detection.bounding_box
            confidence_value = ocr.confidence
            confidence = mean(confidence_value) if isinstance(confidence_value, list) and confidence_value else confidence_value
            candidates.append(
                {
                    "plate": ocr.text,
                    "confidence": confidence,
                    "boundingBox": {
                        "x": box.x1 / width,
                        "y": box.y1 / height,
                        "width": (box.x2 - box.x1) / width,
                        "height": (box.y2 - box.y1) / height,
                    },
                }
            )

        write_message({"type": "result", "id": request_id, "candidates": candidates})
    except Exception:
        write_message(
            {
                "type": "error",
                **({"id": request_id} if isinstance(request_id, str) else {}),
                "message": "Local OCR could not process this image.",
            }
        )
