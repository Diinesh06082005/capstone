import React from "react";
import { Activity, CloudRain, Droplets, Mountain } from "lucide-react";

const FEATURE_META = {
  rain: {
    icon: CloudRain,
    color: "#06b6d4",
    gradient: "linear-gradient(90deg, #0891b2, #22d3ee)",
  },
  slope: {
    icon: Mountain,
    color: "#f59e0b",
    gradient: "linear-gradient(90deg, #d97706, #fbbf24)",
  },
  sat: {
    icon: Droplets,
    color: "#6366f1",
    gradient: "linear-gradient(90deg, #4f46e5, #818cf8)",
  },
};

export default function FeatureAttribution({ attribution = [], inputs = {} }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">
            <Activity size={16} color="#22d3ee" />
            Environmental Feature Attribution (% Influence)
          </h3>
          <p className="panel-subtitle">
            GradientTape sensitivity <span className="mono">|∂ŷ/∂x| · x</span> on{" "}
            <span className="mono">tabular_model.keras</span>
          </p>
        </div>
        <span className="badge badge-indigo">Explainable AI</span>
      </div>

      <div style={{ marginTop: 8 }}>
        {attribution.map((item) => {
          const meta = FEATURE_META[item.key] || FEATURE_META.rain;
          const Icon = meta.icon;
          return (
            <div className="attr-row" key={item.key}>
              <div className="attr-head">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 500 }}>
                  <Icon size={14} color={meta.color} />
                  {item.feature}
                </span>
                <span className="mono" style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                    |∇|={item.grad}
                  </span>
                  <strong style={{ color: "var(--text-primary)" }}>{item.pct.toFixed(1)}%</strong>
                </span>
              </div>
              <div className="attr-track">
                <div
                  className="attr-fill"
                  style={{
                    width: `${Math.max(2, Math.min(100, item.pct))}%`,
                    background: meta.gradient,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 14,
          padding: "10px 12px",
          borderRadius: 10,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border)",
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
          fontSize: "0.74rem",
          color: "var(--text-secondary)",
        }}
      >
        <span>Normalized Tensor Input:</span>
        <span className="mono" style={{ color: "#22d3ee" }}>
          [{inputs.rain_norm ?? "0.00"}, {inputs.slope_norm ?? "0.00"}, {inputs.sat_norm ?? "0.00"}]
        </span>
      </div>
    </div>
  );
}
