import os
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import numpy as np
import pandas as pd
import streamlit as st
import tensorflow as tf
import matplotlib.pyplot as plt
from PIL import Image

APP_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.abspath(os.path.join(APP_DIR, ".."))

st.set_page_config(page_title="Tri-Modal Landslide Risk & Explainability System", page_icon="⛰️", layout="wide")

@st.cache_resource
def load_tabular_model():
    return tf.keras.models.load_model(os.path.join(APP_DIR, "tabular_model.keras"))

@st.cache_resource
def load_visual_models():
    cnn = tf.keras.models.load_model(os.path.join(PROJECT_DIR, "cnn_model.keras"))
    ae = tf.keras.models.load_model(os.path.join(PROJECT_DIR, "autoencoder_model.keras"))
    return cnn, ae

tabular_model = load_tabular_model()

st.title("⛰️ Tri-Modal Landslide Detection & Explainable Risk System")
st.markdown(
    "Fuses **MobileNetV2 Visual Classification** and **Convolutional Autoencoder Anomaly Maps** "
    "with a **Sequentially Trained Hydro-Topographic Neural Network** (`tabular_model.keras`)."
)

# --- SIDEBAR: ENVIRONMENTAL TELEMETRY & CONTINUAL LEARNING ---
with st.sidebar:
    st.header("1. Environmental Telemetry")
    preset = st.selectbox(
        "Scenario Preset",
        ["Custom Input", "Dry Slope (Low Trigger)", "Monsoon Cloudburst & Steep Slope (High Trigger)"]
    )
    if preset == "Dry Slope (Low Trigger)":
        d_rain, d_slope, d_sat = 12, 14, 25
    elif preset == "Monsoon Cloudburst & Steep Slope (High Trigger)":
        d_rain, d_slope, d_sat = 195, 38, 86
    else:
        d_rain, d_slope, d_sat = 110, 30, 65

    rain_mm = st.slider("24-Hour Rainfall (mm)", 0, 300, d_rain, 5)
    slope_deg = st.slider("Terrain Slope Angle (°)", 0, 60, d_slope, 1)
    sat_pct = st.slider("Soil Saturation (%)", 0, 100, d_sat, 1)

    st.divider()
    st.header("2. Store & Retrain (Continual Learning)")
    verified_label = st.radio("Ground-Truth Outcome for Current Reading:", [0, 1], format_func=lambda x: "0 — Safe Terrain" if x == 0 else "1 — Confirmed Landslide")
    if st.button("Log Reading & Fine-Tune Tabular Model"):
        row = pd.DataFrame([{
            "rain_norm": np.clip(rain_mm / 300.0, 0.0, 1.0),
            "slope_norm": np.clip(slope_deg / 90.0, 0.0, 1.0),
            "sat_norm": np.clip(sat_pct / 100.0, 0.0, 1.0),
            "label": float(verified_label)
        }])
        log_path = os.path.join(APP_DIR, "live_feedback_log.csv")
        row.to_csv(log_path, mode="a", header=not os.path.exists(log_path), index=False)

        # Mix logged samples with replay buffer to prevent forgetting
        df_log = pd.read_csv(log_path)
        X_new = df_log[["rain_norm", "slope_norm", "sat_norm"]].to_numpy(dtype=np.float32)
        y_new = df_log["label"].to_numpy(dtype=np.float32)

        replay_path = os.path.join(APP_DIR, "replay_buffer.npz")
        if os.path.exists(replay_path):
            rep = np.load(replay_path)
            X_fit = np.concatenate([rep["X_rep"][:120], X_new], axis=0)
            y_fit = np.concatenate([rep["y_rep"][:120], y_new], axis=0)
        else:
            X_fit, y_fit = X_new, y_new

        tabular_model.compile(optimizer=tf.keras.optimizers.Adam(1e-4), loss="binary_crossentropy")
        tabular_model.fit(X_fit, y_fit, epochs=8, batch_size=16, shuffle=True, verbose=0)
        tabular_model.save(os.path.join(APP_DIR, "tabular_model.keras"))
        st.cache_resource.clear()
        st.success(f"Logged & retrained on {len(df_log)} stored sample(s)!")
        st.rerun()

    st.divider()
    overlay_alpha = st.slider("Heatmap Overlay Intensity", 0.0, 1.0, 0.45, 0.05)

# --- IMAGE INPUT (UPLOAD OR BUILT-IN UNSEEN TEST SAMPLE) ---
col_up, col_sample = st.columns([2, 1])
with col_up:
    uploaded_file = st.file_uploader("Upload Satellite / Aerial Image", type=["png", "jpg", "jpeg", "tif", "tiff"])
with col_sample:
    demo_dirs = [
        os.path.join(APP_DIR, "demo_test_samples"),
        os.path.join(APP_DIR, "test web img"),
        os.path.join(PROJECT_DIR, "demo_test_samples")
    ]
    demo_files = {}
    for demo_dir in demo_dirs:
        if os.path.isdir(demo_dir):
            for file_name in sorted(os.listdir(demo_dir)):
                if file_name.lower().endswith((".png", ".jpg", ".jpeg", ".tif", ".tiff")):
                    demo_files.setdefault(file_name, os.path.join(demo_dir, file_name))

    built_in = ["None (Use Upload)"] + list(demo_files)
    chosen_sample = st.selectbox("Or Pick an Unseen Test Tile", built_in)

raw_img = None
if uploaded_file is not None:
    raw_img = Image.open(uploaded_file).convert("RGB")
elif chosen_sample != "None (Use Upload)":
    raw_img = Image.open(demo_files[chosen_sample]).convert("RGB")

# Tabular risk and feature attribution work with or without an image.
x_tab = np.array([[
    np.clip(rain_mm / 300.0, 0.0, 1.0),
    np.clip(slope_deg / 90.0, 0.0, 1.0),
    np.clip(sat_pct / 100.0, 0.0, 1.0)
]], dtype=np.float32)
x_tensor = tf.convert_to_tensor(x_tab)

with tf.GradientTape() as tape:
    tape.watch(x_tensor)
    tab_pred = tabular_model(x_tensor, training=False)

tab_prob = float(tab_pred.numpy()[0][0])
grads = tf.abs(tape.gradient(tab_pred, x_tensor)).numpy().ravel()
raw_attr = grads * x_tab.ravel()
if np.sum(raw_attr) < 1e-8:
    raw_attr = grads + 1e-8
attr_pct = (raw_attr / np.sum(raw_attr)) * 100.0

if raw_img is not None:
    resized = raw_img.resize((128, 128))
    img_arr = np.asarray(resized, dtype=np.float32) / 255.0
    batch = np.expand_dims(img_arr, axis=0)
    cnn_model, autoencoder = load_visual_models()

    cnn_prob = float(cnn_model.predict(batch, verbose=0)[0][0])
    recon = autoencoder.predict(batch, verbose=0)[0]
    err_map = np.mean(np.abs(img_arr - recon), axis=-1)
    mean_mse = float(np.mean(err_map))
    ae_boost = float(np.clip((mean_mse - 0.015) * 3.0, 0.0, 0.15))
    visual_risk = float(np.clip(cnn_prob + ae_boost, 0.0, 1.0))
    risk = float(np.clip(max(visual_risk, 0.50 * visual_risk + 0.50 * tab_prob), 0.0, 1.0))

    st.subheader("Fused Risk Assessment")
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Visual CNN + AE Score", f"{visual_risk * 100:.2f}%", delta=f"+{ae_boost * 100:.1f}% AE boost" if ae_boost > 0 else None)
    m2.metric("Autoencoder MSE", f"{mean_mse:.4f}")
    m3.metric("Tabular Neural Risk", f"{tab_prob * 100:.2f}%")
    m4.metric("Fused Landslide Risk", f"{risk * 100:.2f}%")
else:
    risk = tab_prob
    st.subheader("Environmental Risk Assessment")
    st.metric("Tabular Landslide Risk", f"{risk * 100:.2f}%")
    st.info("This assessment uses the rainfall, slope, and soil saturation inputs. Add an image above to include visual analysis.")

if risk >= 0.65:
    st.error("🚨 HIGH RISK — Critical Slope Failure / Landslide Hazard")
elif risk >= 0.35:
    st.warning("⚠️ MODERATE-HIGH RISK — Elevated Susceptibility")
else:
    st.success("✅ LOW RISK — Stable Safe Terrain")
st.progress(risk)

st.subheader("Explainable AI Diagnostics")
if raw_img is not None:
    norm_err = np.clip(err_map / 0.25, 0.0, 1.0)
    heatmap_rgb = plt.get_cmap("jet")(norm_err)[:, :, :3].astype(np.float32)
    blended = np.clip((1.0 - overlay_alpha) * img_arr + overlay_alpha * heatmap_rgb, 0.0, 1.0)
    c1, c2, c3 = st.columns(3)
    with c1:
        st.image(raw_img, caption="Input Terrain Image", use_container_width=True)
    with c2:
        st.image(recon, caption="Autoencoder Reconstruction", use_container_width=True)
    with c3:
        st.image(blended, caption="Spatial Anomaly Heatmap", use_container_width=True)

st.markdown("**Environmental Feature Attribution (% Influence)**")
attr_df = pd.DataFrame({
    "Feature": ["Rainfall (mm)", "Slope Angle (°)", "Soil Saturation (%)"],
    "Contribution %": np.round(attr_pct, 1)
}).set_index("Feature")
st.bar_chart(attr_df)
