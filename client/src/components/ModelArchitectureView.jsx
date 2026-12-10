import React from "react";
import { Cpu, Database, GitMerge, Layers } from "lucide-react";

export default function ModelArchitectureView({ modelInfo, feedbackHistory }) {
  if (!modelInfo) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: "center" }}>
        Loading model inspection telemetry...
      </div>
    );
  }

  const models = [
    {
      key: "cnn",
      title: "Visual Classifier (CNN)",
      subtitle: "MobileNetV2 Transfer Learning",
      accent: "badge-cyan",
      data: modelInfo.models?.cnn,
    },
    {
      key: "autoencoder",
      title: "Spatial Anomaly Detector",
      subtitle: "Convolutional Autoencoder",
      accent: "badge-amber",
      data: modelInfo.models?.autoencoder,
    },
    {
      key: "tabular",
      title: "Environmental Network",
      subtitle: "Continual-Learning MLP",
      accent: "badge-indigo",
      data: modelInfo.models?.tabular,
    },
  ];

  const rep = modelInfo.replay_buffer || {};

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Fusion & Replay Buffer Overview */}
      <div className="two-col">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <GitMerge size={16} color="#22d3ee" />
              Tri-Modal Fusion Pipeline
            </h3>
            <span className="badge badge-cyan mono">TF {modelInfo.tf_version}</span>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              fontSize: "0.82rem",
              color: "var(--text-secondary)",
            }}
          >
            <div style={{ padding: 12, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
              <strong style={{ color: "var(--text-primary)" }}>1. Visual Risk Score</strong>
              <div className="mono" style={{ marginTop: 4, color: "#22d3ee", fontSize: "0.78rem" }}>
                ae_boost = clip((mean_mse - 0.015) * 3.0, 0.0, 0.15)
                <br />
                visual_risk = clip(cnn_prob + ae_boost, 0.0, 1.0)
              </div>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
              <strong style={{ color: "var(--text-primary)" }}>2. Multi-Modal Risk Fusion</strong>
              <div className="mono" style={{ marginTop: 4, color: "#a5b4fc", fontSize: "0.78rem" }}>
                fused_risk = max(visual_risk, 0.50 * visual_risk + 0.50 * tab_prob)
              </div>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
              <strong style={{ color: "var(--text-primary)" }}>3. Tabular Continual Learning</strong>
              <div className="mono" style={{ marginTop: 4, color: "#6ee7b7", fontSize: "0.78rem" }}>
                Adam(lr=1e-4) · binary_crossentropy · 8 epochs · batch 16
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Database size={16} color="#34d399" />
              Experience Replay Buffer & Live Feedback
            </h3>
            <span className="badge badge-emerald mono">replay_buffer.npz</span>
          </div>

          <div className="kpi-grid" style={{ marginBottom: 14 }}>
            <div className="kpi-card">
              <div className="kpi-label">Replay Buffer Samples</div>
              <div className="kpi-value">{rep.total ?? 0}</div>
              <div className="kpi-foot">Mixes {rep.sample_window ?? 120} samples per update</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Live Ground-Truth Logs</div>
              <div className="kpi-value">{feedbackHistory.length}</div>
              <div className="kpi-foot">Stored in live_feedback_log.csv</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Buffer Positive (Landslide)</div>
              <div className="kpi-value" style={{ color: "#f87171" }}>
                {rep.positive ?? 0}
              </div>
              <div className="kpi-foot">
                {rep.total ? `${((rep.positive / rep.total) * 100).toFixed(1)}% of buffer` : "—"}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Buffer Negative (Safe)</div>
              <div className="kpi-value" style={{ color: "#34d399" }}>
                {rep.negative ?? 0}
              </div>
              <div className="kpi-foot">
                {rep.total ? `${((rep.negative / rep.total) * 100).toFixed(1)}% of buffer` : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3 Pre-installed Keras Model Inspector Cards */}
      <div className="arch-grid">
        {models.map((m) => (
          <div className="panel" key={m.key}>
            <div className="panel-header">
              <div>
                <h3 className="panel-title">
                  <Cpu size={16} color="#22d3ee" />
                  {m.title}
                </h3>
                <p className="panel-subtitle">{m.subtitle}</p>
              </div>
              <span className={`badge ${m.accent} mono`}>{m.data?.file}</span>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
              <span className="badge badge-indigo mono">
                <Layers size={12} /> {m.data?.layer_count ?? 0} layers
              </span>
              <span className="badge badge-cyan mono">
                {(m.data?.total_params ?? 0).toLocaleString()} params
              </span>
            </div>

            <div className="layer-list">
              {(m.data?.layers || []).map((layer, idx) => (
                <div className="layer-item" key={`${layer.name}_${idx}`}>
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                      {layer.type}
                    </div>
                    <div className="mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                      {layer.name}
                    </div>
                  </div>
                  <div className="mono" style={{ textAlign: "right", color: "var(--text-secondary)" }}>
                    {layer.params.toLocaleString()} p
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
