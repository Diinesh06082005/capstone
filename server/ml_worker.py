import os
import sys
import io
import json
import base64
import time
import contextlib

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["KERAS_BACKEND"] = "tensorflow"

import numpy as np
import pandas as pd
from PIL import Image

# Keep a clean handle to the real stdout for JSON-RPC responses
REAL_STDOUT = sys.stdout
sys.stdout = sys.stderr

import tensorflow as tf

PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TABULAR_PATH = os.path.join(PROJECT_DIR, "tabular_model.keras")
CNN_PATH = os.path.join(PROJECT_DIR, "cnn_model.keras")
AE_PATH = os.path.join(PROJECT_DIR, "autoencoder_model.keras")
LOG_PATH = os.path.join(PROJECT_DIR, "live_feedback_log.csv")
REPLAY_PATH = os.path.join(PROJECT_DIR, "replay_buffer.npz")
DEMO_DIR = os.path.join(PROJECT_DIR, "demo_test_samples")


def jet_colormap(values: np.ndarray) -> np.ndarray:
    """Apply classic matplotlib 'jet' colormap to float array in [0, 1], returning uint8 RGB."""
    v = np.clip(values, 0.0, 1.0)
    r = np.clip(1.5 - np.abs(4.0 * v - 3.0), 0.0, 1.0)
    g = np.clip(1.5 - np.abs(4.0 * v - 2.0), 0.0, 1.0)
    b = np.clip(1.5 - np.abs(4.0 * v - 1.0), 0.0, 1.0)
    rgb = np.stack([r, g, b], axis=-1)
    return (rgb * 255.0).astype(np.uint8)


def encode_png_b64(uint8_rgb: np.ndarray) -> str:
    buf = io.BytesIO()
    Image.fromarray(uint8_rgb, mode="RGB").save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def summarize_model(model: tf.keras.Model, filename: str) -> dict:
    layers = []
    for layer in model.layers:
        info = {
            "name": layer.name,
            "type": layer.__class__.__name__,
            "params": int(layer.count_params()),
        }
        if hasattr(layer, "output_shape"):
            info["output_shape"] = str(layer.output_shape)
        layers.append(info)
    return {
        "file": filename,
        "name": model.name,
        "total_params": int(model.count_params()),
        "layer_count": len(model.layers),
        "layers": layers,
    }


def read_feedback_history() -> list:
    if not os.path.exists(LOG_PATH):
        return []
    df = pd.read_csv(LOG_PATH)
    rows = []
    for idx, r in df.iterrows():
        rain_norm = float(r["rain_norm"])
        slope_norm = float(r["slope_norm"])
        sat_norm = float(r["sat_norm"])
        label = int(round(float(r["label"])))
        rows.append({
            "id": int(idx + 1),
            "rain_norm": round(rain_norm, 4),
            "slope_norm": round(slope_norm, 4),
            "sat_norm": round(sat_norm, 4),
            "rain_mm": round(rain_norm * 300.0, 1),
            "slope_deg": round(slope_norm * 90.0, 1),
            "sat_pct": round(sat_norm * 100.0, 1),
            "label": label,
        })
    return rows


def read_replay_stats() -> dict:
    if not os.path.exists(REPLAY_PATH):
        return {"exists": False, "total": 0, "positive": 0, "negative": 0}
    rep = np.load(REPLAY_PATH)
    y = rep["y_rep"]
    pos = int(np.sum(y >= 0.5))
    neg = int(len(y) - pos)
    return {
        "exists": True,
        "total": int(len(y)),
        "positive": pos,
        "negative": neg,
        "sample_window": 120,
    }


class TerraGuardEngine:
    def __init__(self):
        t0 = time.time()
        self.tabular_model = tf.keras.models.load_model(TABULAR_PATH)
        self.cnn_model = tf.keras.models.load_model(CNN_PATH)
        self.autoencoder = tf.keras.models.load_model(AE_PATH)
        self.load_time_ms = round((time.time() - t0) * 1000, 1)

    def get_info(self) -> dict:
        feedback = read_feedback_history()
        return {
            "status": "ready",
            "tf_version": tf.__version__,
            "load_time_ms": self.load_time_ms,
            "models": {
                "tabular": summarize_model(self.tabular_model, "tabular_model.keras"),
                "cnn": summarize_model(self.cnn_model, "cnn_model.keras"),
                "autoencoder": summarize_model(self.autoencoder, "autoencoder_model.keras"),
            },
            "replay_buffer": read_replay_stats(),
            "feedback_count": len(feedback),
            "feedback_history": feedback,
        }

    def predict(self, payload: dict) -> dict:
        t0 = time.time()
        rain_mm = float(payload.get("rain_mm", 110.0))
        slope_deg = float(payload.get("slope_deg", 30.0))
        sat_pct = float(payload.get("sat_pct", 65.0))

        rain_norm = float(np.clip(rain_mm / 300.0, 0.0, 1.0))
        slope_norm = float(np.clip(slope_deg / 90.0, 0.0, 1.0))
        sat_norm = float(np.clip(sat_pct / 100.0, 0.0, 1.0))

        x_tab = np.array([[rain_norm, slope_norm, sat_norm]], dtype=np.float32)
        x_tensor = tf.convert_to_tensor(x_tab)

        with tf.GradientTape() as tape:
            tape.watch(x_tensor)
            tab_pred = self.tabular_model(x_tensor, training=False)

        tab_prob = float(tab_pred.numpy()[0][0])
        grads = tf.abs(tape.gradient(tab_pred, x_tensor)).numpy().ravel()
        raw_attr = grads * x_tab.ravel()
        if np.sum(raw_attr) < 1e-8:
            raw_attr = grads + 1e-8
        attr_pct = (raw_attr / np.sum(raw_attr)) * 100.0

        raw_img = None
        sample_name = payload.get("sample_name")
        image_b64 = payload.get("image_base64")

        if image_b64:
            if "," in image_b64:
                image_b64 = image_b64.split(",", 1)[1]
            img_bytes = base64.b64decode(image_b64)
            raw_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        elif sample_name:
            safe_name = os.path.basename(sample_name)
            candidate = os.path.join(DEMO_DIR, safe_name)
            if not os.path.isfile(candidate):
                raise FileNotFoundError(f"Sample tile not found: {safe_name}")
            raw_img = Image.open(candidate).convert("RGB")

        visual = None
        if raw_img is not None:
            orig_w, orig_h = raw_img.size
            resized = raw_img.resize((128, 128))
            img_arr = np.asarray(resized, dtype=np.float32) / 255.0
            batch = np.expand_dims(img_arr, axis=0)

            cnn_prob = float(self.cnn_model.predict(batch, verbose=0)[0][0])
            recon = self.autoencoder.predict(batch, verbose=0)[0]
            err_map = np.mean(np.abs(img_arr - recon), axis=-1)
            mean_mse = float(np.mean(err_map))
            max_err = float(np.max(err_map))
            p95_err = float(np.percentile(err_map, 95))
            anomaly_coverage = float(np.mean(err_map > 0.05) * 100.0)

            ae_boost = float(np.clip((mean_mse - 0.015) * 3.0, 0.0, 0.15))
            visual_risk = float(np.clip(cnn_prob + ae_boost, 0.0, 1.0))
            risk = float(np.clip(max(visual_risk, 0.50 * visual_risk + 0.50 * tab_prob), 0.0, 1.0))

            norm_err = np.clip(err_map / 0.25, 0.0, 1.0)
            heatmap_rgb = jet_colormap(norm_err)
            recon_uint8 = np.clip(recon * 255.0, 0, 255).astype(np.uint8)
            input_uint8 = np.clip(img_arr * 255.0, 0, 255).astype(np.uint8)

            # Compute peak anomaly coordinates (normalized 0..100%)
            peak_y, peak_x = np.unravel_index(np.argmax(err_map), err_map.shape)

            visual = {
                "has_image": True,
                "original_size": [orig_w, orig_h],
                "cnn_prob": round(cnn_prob, 6),
                "mean_mse": round(mean_mse, 6),
                "max_err": round(max_err, 6),
                "p95_err": round(p95_err, 6),
                "anomaly_coverage_pct": round(anomaly_coverage, 2),
                "peak_anomaly_xy": [round(float(peak_x) / 127.0 * 100.0, 1), round(float(peak_y) / 127.0 * 100.0, 1)],
                "ae_boost": round(ae_boost, 6),
                "visual_risk": round(visual_risk, 6),
                "input_b64": encode_png_b64(input_uint8),
                "recon_b64": encode_png_b64(recon_uint8),
                "heatmap_b64": encode_png_b64(heatmap_rgb),
            }
        else:
            risk = tab_prob
            visual = {"has_image": False}

        if risk >= 0.65:
            risk_level = "HIGH"
            risk_label = "Critical Slope Failure / Landslide Hazard"
        elif risk >= 0.35:
            risk_level = "MODERATE_HIGH"
            risk_label = "Elevated Susceptibility"
        else:
            risk_level = "LOW"
            risk_label = "Stable Safe Terrain"

        return {
            "mode": "tri_modal" if raw_img is not None else "environmental_only",
            "inference_ms": round((time.time() - t0) * 1000, 1),
            "inputs": {
                "rain_mm": rain_mm,
                "slope_deg": slope_deg,
                "sat_pct": sat_pct,
                "rain_norm": round(rain_norm, 4),
                "slope_norm": round(slope_norm, 4),
                "sat_norm": round(sat_norm, 4),
            },
            "tab_prob": round(tab_prob, 6),
            "fused_risk": round(risk, 6),
            "risk_level": risk_level,
            "risk_label": risk_label,
            "attribution": [
                {"feature": "Rainfall (mm)", "key": "rain", "pct": round(float(attr_pct[0]), 1), "grad": round(float(grads[0]), 5)},
                {"feature": "Slope Angle (°)", "key": "slope", "pct": round(float(attr_pct[1]), 1), "grad": round(float(grads[1]), 5)},
                {"feature": "Soil Saturation (%)", "key": "sat", "pct": round(float(attr_pct[2]), 1), "grad": round(float(grads[2]), 5)},
            ],
            "visual": visual,
        }

    def feedback(self, payload: dict) -> dict:
        t0 = time.time()
        rain_mm = float(payload.get("rain_mm", 110.0))
        slope_deg = float(payload.get("slope_deg", 30.0))
        sat_pct = float(payload.get("sat_pct", 65.0))
        verified_label = int(payload.get("verified_label", 0))
        if verified_label not in (0, 1):
            raise ValueError("verified_label must be 0 or 1")

        rain_norm = float(np.clip(rain_mm / 300.0, 0.0, 1.0))
        slope_norm = float(np.clip(slope_deg / 90.0, 0.0, 1.0))
        sat_norm = float(np.clip(sat_pct / 100.0, 0.0, 1.0))

        row = pd.DataFrame([{
            "rain_norm": rain_norm,
            "slope_norm": slope_norm,
            "sat_norm": sat_norm,
            "label": float(verified_label),
        }])
        row.to_csv(LOG_PATH, mode="a", header=not os.path.exists(LOG_PATH), index=False)

        df_log = pd.read_csv(LOG_PATH)
        X_new = df_log[["rain_norm", "slope_norm", "sat_norm"]].to_numpy(dtype=np.float32)
        y_new = df_log["label"].to_numpy(dtype=np.float32)

        replay_used = 0
        if os.path.exists(REPLAY_PATH):
            rep = np.load(REPLAY_PATH)
            X_rep = rep["X_rep"][:120]
            y_rep = rep["y_rep"][:120]
            replay_used = int(len(X_rep))
            X_fit = np.concatenate([X_rep, X_new], axis=0)
            y_fit = np.concatenate([y_rep, y_new], axis=0)
        else:
            X_fit, y_fit = X_new, y_new

        self.tabular_model.compile(
            optimizer=tf.keras.optimizers.Adam(1e-4),
            loss="binary_crossentropy",
        )
        history = self.tabular_model.fit(
            X_fit, y_fit, epochs=8, batch_size=16, shuffle=True, verbose=0
        )
        self.tabular_model.save(TABULAR_PATH)
        self.tabular_model = tf.keras.models.load_model(TABULAR_PATH)

        losses = [round(float(v), 5) for v in history.history.get("loss", [])]
        feedback_rows = read_feedback_history()

        return {
            "status": "retrained",
            "duration_ms": round((time.time() - t0) * 1000, 1),
            "logged_count": len(df_log),
            "replay_samples_mixed": replay_used,
            "total_fit_samples": int(len(X_fit)),
            "loss_history": losses,
            "feedback_history": feedback_rows,
        }


def emit(obj: dict):
    REAL_STDOUT.write(json.dumps(obj) + "\n")
    REAL_STDOUT.flush()


def main():
    try:
        engine = TerraGuardEngine()
        emit({"id": "__init__", "ok": True, "data": engine.get_info()})
    except Exception as exc:
        emit({"id": "__init__", "ok": False, "error": str(exc)})
        sys.exit(1)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            action = req.get("action")
            payload = req.get("payload") or {}

            if action == "info":
                res = engine.get_info()
            elif action == "predict":
                res = engine.predict(payload)
            elif action == "batch_predict":
                items = payload.get("items") or []
                results = []
                for idx, item in enumerate(items[:20]):
                    pred = engine.predict(item)
                    results.append({
                        "index": idx,
                        "label": item.get("label") or item.get("sample_name") or f"Scenario {idx + 1}",
                        "sample_name": item.get("sample_name"),
                        "fused_risk": pred["fused_risk"],
                        "tab_prob": pred["tab_prob"],
                        "risk_level": pred["risk_level"],
                        "mode": pred["mode"],
                        "visual_risk": pred["visual"].get("visual_risk") if pred["visual"].get("has_image") else None,
                        "cnn_prob": pred["visual"].get("cnn_prob") if pred["visual"].get("has_image") else None,
                        "mean_mse": pred["visual"].get("mean_mse") if pred["visual"].get("has_image") else None,
                        "inference_ms": pred["inference_ms"],
                    })
                res = {"count": len(results), "results": results}
            elif action == "feedback":
                res = engine.feedback(payload)
            elif action == "history":
                res = {"feedback_history": read_feedback_history(), "replay_buffer": read_replay_stats()}
            else:
                raise ValueError(f"Unknown action: {action}")

            emit({"id": req_id, "ok": True, "data": res})
        except Exception as exc:
            emit({"id": req_id, "ok": False, "error": str(exc)})


if __name__ == "__main__":
    main()
