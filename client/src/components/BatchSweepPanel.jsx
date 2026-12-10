import React, { useState } from "react";
import { BarChart3, Play, Sparkles } from "lucide-react";

export default function BatchSweepPanel({ samples = [], rainMm, slopeDeg, satPct, onSelectSample }) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  const runBatchSweep = async () => {
    if (!samples.length) return;
    setRunning(true);
    setError(null);
    try {
      const items = samples.map((s) => ({
        label: s.name,
        sample_name: s.name,
        rain_mm: rainMm,
        slope_deg: slopeDeg,
        sat_pct: satPct,
      }));
      const res = await fetch("/api/predict/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Batch prediction failed");
      setResults(data.results || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="panel animate-in delay-4">
      <div className="panel-header" style={{ flexWrap: "wrap" }}>
        <div>
          <h3 className="panel-title">
            <BarChart3 size={16} color="#22d3ee" />
            Multi-Tile Batch Risk Sweep
          </h3>
          <p className="panel-subtitle">
            Evaluate all {samples.length} unseen terrain tiles simultaneously via{" "}
            <span className="mono">POST /api/predict/batch</span>
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={runBatchSweep}
          disabled={running || samples.length === 0}
          style={{ padding: "8px 14px", fontSize: "0.78rem" }}
        >
          {running ? (
            <>
              <Sparkles size={14} className="spin" /> Sweeping {samples.length} Tiles...
            </>
          ) : (
            <>
              <Play size={14} color="#22d3ee" /> Compare All Demo Tiles
            </>
          )}
        </button>
      </div>

      {error && <div className="toast error">{error}</div>}

      {results ? (
        <div className="batch-grid">
          {results.map((r, i) => {
            const pct = (r.fused_risk * 100).toFixed(1);
            const badgeClass =
              r.risk_level === "HIGH"
                ? "badge-red"
                : r.risk_level === "MODERATE_HIGH"
                ? "badge-amber"
                : "badge-emerald";
            const barColor =
              r.risk_level === "HIGH"
                ? "#ef4444"
                : r.risk_level === "MODERATE_HIGH"
                ? "#f59e0b"
                : "#10b981";
            return (
              <button
                key={r.sample_name || i}
                type="button"
                className="batch-card"
                onClick={() => r.sample_name && onSelectSample?.(r.sample_name)}
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <div className="batch-head">
                  <span className="batch-title" title={r.label}>
                    {r.label}
                  </span>
                  <span className={`badge ${badgeClass} mono`}>{pct}%</span>
                </div>
                <div className="attr-track" style={{ height: 7, margin: "8px 0" }}>
                  <div
                    className="attr-fill"
                    style={{
                      width: `${Math.max(4, r.fused_risk * 100)}%`,
                      background: barColor,
                    }}
                  />
                </div>
                <div className="batch-meta mono">
                  <span>CNN {(r.cnn_prob * 100).toFixed(1)}%</span>
                  <span>MSE {r.mean_mse?.toFixed(4)}</span>
                  <span>{r.inference_ms}ms</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="batch-empty">
          Click <strong>Compare All Demo Tiles</strong> to score every terrain tile in{" "}
          <span className="mono">demo_test_samples/</span> under the active{" "}
          <span className="mono">
            ({rainMm}mm · {slopeDeg}° · {satPct}%)
          </span>{" "}
          telemetry.
        </div>
      )}
    </section>
  );
}
