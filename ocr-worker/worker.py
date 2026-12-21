from __future__ import annotations

import base64
import json
import os
import re
import sys
from contextlib import redirect_stdout
from statistics import mean

MAX_IMAGE_BYTES = 8 * 1024 * 1024


def safe_diagnostic(error: Exception) -> str:
    detail = f"{type(error).__name__}: {error}"
    detail = re.sub(r"https?://\S+", "[remote URL]", detail)
    detail = re.sub(
        r"(?i)(token|password|secret|api[_-]?key)(\s*[=:]\s*)[^\s,;]+",
        r"\1\2[redacted]",
        detail,
    )
    return detail[:500]


def write_message(payload: dict[str, object]) -> None:
    sys.stdout.write(json.dumps(payload, separators=(",", ":")) + "\n")
    sys.stdout.flush()


try:
    with redirect_stdout(sys.stderr):
        import cv2
        import numpy as np
        from fast_alpr import ALPR
        from fast_alpr.default_detector import DefaultDetector
        from fast_alpr.default_ocr import DefaultOCR

        detector = None
        if os.environ.get("OCR_PROVIDER") in ("fastalpr", "nvidia"):
            detector = DefaultDetector(
                model_name=os.environ.get(
                    "FASTALPR_DETECTOR_MODEL", "yolo-v9-t-384-license-plate-end2end"
                ),
                providers=["CPUExecutionProvider"],
            )
        alpr = None
        document_ocr = None
        if os.environ.get("OCR_PROVIDER") == "fastalpr":
            ocr = DefaultOCR(
                hub_ocr_model=os.environ.get("FASTALPR_OCR_MODEL", "cct-xs-v2-global-model"),
                device="cpu",
                providers=["CPUExecutionProvider"],
            )
            alpr = ALPR(detector=detector, ocr=ocr)
except Exception as error:
    write_message(
        {
            "type": "startup_error",
            "message": "Local OCR could not load. Run `uv sync --project ocr-worker` and check that model downloads are available.",
            "diagnostic": safe_diagnostic(error),
        }
    )
    raise SystemExit(1)

write_message({"type": "ready"})

for raw_line in sys.stdin:
    request_id = None
    try:
        request = json.loads(raw_line)
        request_id = request.get("id")
        task = request.get("task", "recognize")
        if not isinstance(request_id, str) or task not in ("recognize", "recognize_crop", "detect", "document", "warm_document"):
            raise ValueError("Invalid worker request.")

        if task == "warm_document":
            with redirect_stdout(sys.stderr):
                if document_ocr is None:
                    from paddleocr import PaddleOCR

                    document_ocr = PaddleOCR(
                        lang="en",
                        ocr_version="PP-OCRv5",
                        text_detection_model_name="PP-OCRv5_mobile_det",
                        text_recognition_model_name="PP-OCRv5_mobile_rec",
                        device="cpu",
                        use_doc_orientation_classify=False,
                        use_doc_unwarping=False,
                        use_textline_orientation=False,
                    )
            write_message({"type": "result", "id": request_id, "task": task, "lines": []})
            continue

        encoded = request.get("imageBase64")
        if not isinstance(encoded, str) or task not in ("recognize", "recognize_crop", "detect", "document"):
            raise ValueError("Invalid worker request.")

        image_bytes = base64.b64decode(encoded, validate=True)
        if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
            raise ValueError("Invalid image size.")

        image_array = np.frombuffer(image_bytes, dtype=np.uint8)
        image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("Image decode failed.")

        height, width = image.shape[:2]
        if task == "document":
            document_type = request.get("documentType")
            if document_type not in ("NATIONAL_ID", "PASSPORT"):
                raise ValueError("Invalid document type.")
            with redirect_stdout(sys.stderr):
                if document_ocr is None:
                    from paddleocr import PaddleOCR

                    document_ocr = PaddleOCR(
                        lang="en",
                        ocr_version="PP-OCRv5",
                        text_detection_model_name="PP-OCRv5_mobile_det",
                        text_recognition_model_name="PP-OCRv5_mobile_rec",
                        device="cpu",
                        use_doc_orientation_classify=False,
                        use_doc_unwarping=False,
                        use_textline_orientation=False,
                    )
                results = document_ocr.predict(image)
            lines: list[str] = []
            for result in results[:1]:
                output = getattr(result, "json", None)
                if not isinstance(output, dict):
                    continue
                details = output.get("res", output)
                if not isinstance(details, dict):
                    continue
                text_lines = details.get("rec_texts", [])
                if isinstance(text_lines, list):
                    lines = [item.strip()[:200] for item in text_lines if isinstance(item, str) and item.strip()][:150]
            write_message({"type": "result", "id": request_id, "task": task, "lines": lines})
            continue
        if task == "detect":
            if detector is None:
                raise ValueError("Local plate detection is not enabled.")
            with redirect_stdout(sys.stderr):
                detections = detector.predict(image)
            regions: list[dict[str, object]] = []
            for detection in detections[:8]:
                box = detection.bounding_box
                regions.append(
                    {
                        "confidence": detection.confidence,
                        "boundingBox": {
                            "x": box.x1 / width,
                            "y": box.y1 / height,
                            "width": (box.x2 - box.x1) / width,
                            "height": (box.y2 - box.y1) / height,
                        },
                    }
                )
            write_message({"type": "result", "id": request_id, "task": task, "regions": regions})
            continue

        with redirect_stdout(sys.stderr):
            if alpr is None:
                if detector is None:
                    raise ValueError("Local plate recognition is not enabled.")
                ocr = DefaultOCR(
                    hub_ocr_model=os.environ.get("FASTALPR_OCR_MODEL", "cct-xs-v2-global-model"),
                    device="cpu",
                    providers=["CPUExecutionProvider"],
                )
                alpr = ALPR(detector=detector, ocr=ocr)
            if task == "recognize_crop":
                crop_result = alpr.ocr.predict(image)
                if crop_result is not None and isinstance(crop_result.text, str):
                    confidence_value = crop_result.confidence
                    confidence = mean(confidence_value) if isinstance(confidence_value, list) and confidence_value else confidence_value
                    candidates = [{
                        "plate": crop_result.text,
                        "confidence": confidence,
                        "boundingBox": {"x": 0, "y": 0, "width": 1, "height": 1},
                    }]
                else:
                    candidates = []
                write_message({"type": "result", "id": request_id, "task": task, "candidates": candidates})
                continue
            results = alpr.predict(image)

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

        write_message({"type": "result", "id": request_id, "task": task, "candidates": candidates})
    except Exception as error:
        write_message(
            {
                "type": "error",
                **({"id": request_id} if isinstance(request_id, str) else {}),
                "message": "Local OCR could not process this image.",
                **({"diagnostic": safe_diagnostic(error)} if task == "warm_document" else {}),
            }
        )
