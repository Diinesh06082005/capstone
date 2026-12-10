import React, { useState } from "react";
import { Crosshair, Eye, Layers, Sparkles } from "lucide-react";

export default function VisualDiagnostics({ visual, overlayAlpha, onAlphaChange }) {
  const [showHotspot, setShowHotspot] = useState(true);

  if (!visual || !visual.has_image) {
    return (
      <div className="panel" style={{ textAlign: "center", padding: "32px 20px" }}>
        <Eye size={32} color="#64748b" style={{ marginBottom: 10 }} />
        <h3 style={{ margin: "0 0 6px", fontSize: "0.98rem" }}>
          Visual Diagnostics Inactive (Environmental-Only Mode)
        </h3>
        <p style={{ margin: 0, fontSize: "0.83rem", color: "var(--text-secondary)", maxWidth: 540, marginInline: "auto" }}>
          Upload a satellite or aerial terrain tile above, or select one of the built-in{" "}
          <span className="mono">demo_test_samples</span> tiles to activate MobileNetV2 classification
          and Convolutional Autoencoder spatial anomaly mapping.
        </p>
      </div>
    );
  }

  const [peakX, peakY] = visual.peak_anomaly_xy || [50, 50];

  return (
    <div className="panel">
      <div className="panel-header" style={{ flexWrap: "wrap" }}>
        <div>
          <h3 className="panel-title">
            <Sparkles size={16} color="#22d3ee" />
            Explainable AI Visual Diagnostics (128×128 Inference)
          </h3>
          <p className="panel-subtitle">
            MobileNetV2 visual score + Convolutional Autoencoder reconstruction residual map
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn btn-secondary`}
            style={{ padding: "6px 10px", fontSize: "0.76rem" }}
            onClick={() => setShowHotspot((v) => !v)}
          >
            <Crosshair size={14} color={showHotspot ? "#22d3ee" : "#94a3b8"} />
            {showHotspot ? "Peak Marker: ON" : "Peak Marker: OFF"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 220 }}>
            <Layers size={14} color="#22d3ee" />
            <span style={{ fontSize: "0.76rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
              Heatmap Alpha
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={overlayAlpha}
              onChange={(e) => onAlphaChange(Number(e.target.value))}
              aria-label="Heatmap Overlay Intensity"
            />
            <span className="mono" style={{ fontSize: "0.76rem", color: "#22d3ee", minWidth: 36 }}>
              {overlayAlpha.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      <div className="xai-grid">
        {/* Panel 1: Input Terrain */}
        <div className="xai-card">
          <div className="xai-img-wrap">
            <img src={visual.input_b64} alt="Input Terrain 128x128" />
          </div>
          <div className="xai-caption">
            <span>Input Terrain Image</span>
            <span className="mono" style={{ color: "var(--text-secondary)", fontSize: "0.72rem" }}>
              {visual.original_size ? `${visual.original_size[0]}×${visual.original_size[1]} → 128²` : "128×128"}
            </span>
          </div>
        </div>

        {/* Panel 2: Autoencoder Reconstruction */}
        <div className="xai-card">
          <div className="xai-img-wrap">
            <img src={visual.recon_b64} alt="Autoencoder Reconstruction" />
          </div>
          <div className="xai-caption">
            <span>Autoencoder Reconstruction</span>
            <span className="mono badge badge-indigo">
              CNN {(visual.cnn_prob * 100).toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Panel 3: Live Blended Spatial Anomaly Heatmap */}
        <div className="xai-card">
          <div className="xai-img-wrap">
            <img src={visual.input_b64} alt="Base Terrain" />
            <img
              src={visual.heatmap_b64}
              alt="Spatial Anomaly Heatmap"
              style={{
                position: "absolute",
                inset: 0,
                opacity: overlayAlpha,
                transition: "opacity 0.08s linear",
              }}
            />
            {showHotspot && (
              <div
                title={`Peak Anomaly (${peakX}%, ${peakY}%)`}
                style={{
                  position: "absolute",
                  left: `${peakX}%`,
                  top: `${peakY}%`,
                  width: 22,
                  height: 22,
                  transform: "translate(-50%, -50%)",
                  borderRadius: "50%",
                  border: "2px solid #ffffff",
                  boxShadow: "0 0 0 2px rgba(239,68,68,0.85), 0 0 12px rgba(239,68,68,0.9)",
                  pointerEvents: "none",
                }}
              />
            )}
          </div>
          <div className="xai-caption">
            <span>Spatial Anomaly Heatmap</span>
            <span className="mono badge badge-amber">
              MSE {visual.mean_mse.toFixed(4)}
            </span>
          </div>
        </div>
      </div>

      {/* Colorbar & Spatial Telemetry */}
      <div
        style={{
          marginTop: 14,
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: 18,
          alignItems: "center",
        }}
      >
        <div>
          <div className="colorbar" />
          <div className="colorbar-labels">
            <span>0.00 (Normal Reconstruction)</span>
            <span>0.125 (Moderate Residual)</span>
            <span>&ge;0.25 (High Anomaly)</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <span className="badge badge-cyan mono">
            Max Err: {visual.max_err?.toFixed(4)}
          </span>
          <span className="badge badge-indigo mono">
            P95 Err: {visual.p95_err?.toFixed(4)}
          </span>
          <span className="badge badge-amber mono">
            Anomaly Area (&gt;0.05): {visual.anomaly_coverage_pct?.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
}
