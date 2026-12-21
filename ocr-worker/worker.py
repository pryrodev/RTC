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


def detect_document_crop(image: np.ndarray) -> np.ndarray | None:
    height, width = image.shape[:2]
    scale = min(1.0, 1600 / max(height, width))
    sample = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else image
    gray = cv2.cvtColor(sample, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 45, 135)
    contours, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    sample_area = sample.shape[0] * sample.shape[1]

    for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:40]:
        area = cv2.contourArea(contour)
        if area < sample_area * 0.18 or area > sample_area * 0.98:
            continue
        perimeter = cv2.arcLength(contour, True)
        polygon = cv2.approxPolyDP(contour, 0.025 * perimeter, True)
        if len(polygon) != 4 or not cv2.isContourConvex(polygon):
            continue

        points = polygon.reshape(4, 2).astype(np.float32) / scale
        sums = points.sum(axis=1)
        differences = np.diff(points, axis=1).reshape(-1)
        ordered = np.array([
            points[np.argmin(sums)],
            points[np.argmin(differences)],
            points[np.argmax(sums)],
            points[np.argmax(differences)],
        ], dtype=np.float32)
        top_width = np.linalg.norm(ordered[1] - ordered[0])
        bottom_width = np.linalg.norm(ordered[2] - ordered[3])
        left_height = np.linalg.norm(ordered[3] - ordered[0])
        right_height = np.linalg.norm(ordered[2] - ordered[1])
        output_width = int(max(top_width, bottom_width))
        output_height = int(max(left_height, right_height))
        if output_width < 240 or output_height < 160:
            continue
        ratio = output_width / output_height
        if not 0.45 <= ratio <= 2.5 or output_width * output_height > 16_000_000:
            continue

        target = np.array([
            [0, 0], [output_width - 1, 0],
            [output_width - 1, output_height - 1], [0, output_height - 1],
        ], dtype=np.float32)
        transform = cv2.getPerspectiveTransform(ordered, target)
        crop = cv2.warpPerspective(image, transform, (output_width, output_height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        if min(crop.shape[:2]) < 700:
            factor = min(2.0, 700 / min(crop.shape[:2]), (16_000_000 / (crop.shape[0] * crop.shape[1])) ** 0.5)
            crop = cv2.resize(crop, None, fx=factor, fy=factor, interpolation=cv2.INTER_CUBIC)
        return crop
    return None


def enhance_document_contrast(image: np.ndarray) -> np.ndarray:
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    lightness, channel_a, channel_b = cv2.split(lab)
    enhanced = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(lightness)
    return cv2.cvtColor(cv2.merge((enhanced, channel_a, channel_b)), cv2.COLOR_LAB2BGR)


def prepare_document_image(image: np.ndarray) -> np.ndarray:
    height, width = image.shape[:2]
    longest_side = max(height, width)
    if longest_side < 1600:
        scale = min(1600 / longest_side, (16_000_000 / (height * width)) ** 0.5)
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    return enhance_document_contrast(image)


def national_id_detail_crops(image: np.ndarray) -> list[np.ndarray]:
    """Enlarge small identity fields that OCR misses on a low-resolution ID scan."""
    height, width = image.shape[:2]
    number_row = image[int(height * 0.84):int(height * 0.99), int(width * 0.03):int(width * 0.99)]
    date_row = image[int(height * 0.42):int(height * 0.59), int(width * 0.32):int(width * 0.84)]
    sex_row = image[int(height * 0.56):int(height * 0.74), int(width * 0.32):int(width * 0.62)]
    return [crop for crop in (number_row, date_row, sex_row) if crop.size]


def read_document_lines(document_ocr: object, image: np.ndarray) -> list[dict[str, object]]:
    results = document_ocr.predict(image)
    for result in results[:1]:
        output = getattr(result, "json", None)
        if not isinstance(output, dict):
            continue
        details = output.get("res", output)
        if not isinstance(details, dict):
            continue
        text_lines = details.get("rec_texts", [])
        text_boxes = details.get("rec_boxes", [])
        if isinstance(text_lines, list):
            records: list[dict[str, object]] = []
            for index, item in enumerate(text_lines[:150]):
                if not isinstance(item, str) or not item.strip():
                    continue
                record: dict[str, object] = {"text": item.strip()[:200]}
                if isinstance(text_boxes, (list, np.ndarray)) and index < len(text_boxes):
                    box = text_boxes[index]
                    if hasattr(box, "tolist"):
                        box = box.tolist()
                    if isinstance(box, (list, tuple)) and len(box) >= 4:
                        try:
                            record["box"] = [float(coordinate) for coordinate in box[:4]]
                        except (TypeError, ValueError):
                            pass
                records.append(record)
            return records
    return []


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
        if not isinstance(request_id, str) or task not in ("recognize", "recognize_crop", "detect", "document", "document_original", "warm_document"):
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
                        text_det_limit_side_len=1600,
                        text_det_limit_type="max",
                        device="cpu",
                        use_doc_orientation_classify=False,
                        use_doc_unwarping=False,
                        use_textline_orientation=True,
                    )
            write_message({"type": "result", "id": request_id, "task": task, "lines": []})
            continue

        encoded = request.get("imageBase64")
        if not isinstance(encoded, str) or task not in ("recognize", "recognize_crop", "detect", "document", "document_original"):
            raise ValueError("Invalid worker request.")

        image_bytes = base64.b64decode(encoded, validate=True)
        if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
            raise ValueError("Invalid image size.")

        image_array = np.frombuffer(image_bytes, dtype=np.uint8)
        image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("Image decode failed.")

        height, width = image.shape[:2]
        if task in ("document", "document_original"):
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
                        text_det_limit_side_len=1600,
                        text_det_limit_type="max",
                        device="cpu",
                        use_doc_orientation_classify=False,
                        use_doc_unwarping=False,
                        use_textline_orientation=True,
                    )
                line_sets: list[list[str]] = []
                if task == "document":
                    document_crop = detect_document_crop(image)
                    if document_crop is not None:
                        line_sets.append(read_document_lines(document_ocr, prepare_document_image(document_crop)))
                else:
                    if document_type == "NATIONAL_ID":
                        for detail_crop in national_id_detail_crops(image):
                            line_sets.append(read_document_lines(document_ocr, prepare_document_image(detail_crop)))
                    line_sets.append(read_document_lines(document_ocr, prepare_document_image(image)))
            write_message({"type": "result", "id": request_id, "task": task, "lineSets": line_sets})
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
