import React from "react";

export default function RiskGauge({ risk = 0, riskLevel = "LOW", mode = "environmental_only" }) {
  const clamped = Math.max(0, Math.min(1, Number(risk) || 0));
  const pct = (clamped * 100).toFixed(1);

  const colorMap = {
    LOW: "#10b981",
    MODERATE_HIGH: "#f59e0b",
    HIGH: "#ef4444",
  };
  const strokeColor = colorMap[riskLevel] || "#10b981";

  // Semicircle gauge: radius = 86, cx = 110, cy = 105
  const r = 86;
  const cx = 110;
  const cy = 105;
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - clamped);

  const angleRad = Math.PI * (1 - clamped);
  const nx = cx + (r - 12) * Math.cos(angleRad);
  const ny = cy - (r - 12) * Math.sin(angleRad);

  return (
    <div
      className="panel"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
      }}
    >
      <div className="panel-header" style={{ width: "100%", marginBottom: 4 }}>
        <h3 className="panel-title">Fused Risk Index</h3>
        <span className={`badge ${mode === "tri_modal" ? "badge-cyan" : "badge-indigo"}`}>
          {mode === "tri_modal" ? "Tri-Modal" : "Tabular Only"}
        </span>
      </div>

      <svg viewBox="0 0 220 130" style={{ width: "100%", maxWidth: 230 }}>
        {/* Background track */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#1e2d44"
          strokeWidth="14"
          strokeLinecap="round"
        />

        {/* Threshold tick markers (35% and 65%) */}
        {[0.35, 0.65].map((t) => {
          const rad = Math.PI * (1 - t);
          const x1 = cx + (r - 10) * Math.cos(rad);
          const y1 = cy - (r - 10) * Math.sin(rad);
          const x2 = cx + (r + 10) * Math.cos(rad);
          const y2 = cy - (r + 10) * Math.sin(rad);
          return (
            <line
              key={t}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#64748b"
              strokeWidth="1.5"
              strokeDasharray="2 2"
            />
          );
        })}

        {/* Active arc */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 0.35s ease, stroke 0.25s ease" }}
        />

        {/* Needle tip dot */}
        <circle
          cx={nx}
          cy={ny}
          r="5"
          fill="#f8fafc"
          stroke={strokeColor}
          strokeWidth="2.5"
          style={{ transition: "all 0.35s ease" }}
        />

        {/* Center score */}
        <text
          x={cx}
          y={cy - 16}
          textAnchor="middle"
          fill="#f1f5f9"
          fontSize="28"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {pct}%
        </text>
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="10"
          fontWeight="600"
        >
          {riskLevel === "HIGH"
            ? "HIGH HAZARD"
            : riskLevel === "MODERATE_HIGH"
            ? "MODERATE-HIGH"
            : "LOW RISK"}
        </text>

        <text x={cx - r} y={cy + 18} textAnchor="middle" fill="#64748b" fontSize="9">
          0%
        </text>
        <text x={cx} y={14} textAnchor="middle" fill="#64748b" fontSize="9">
          50%
        </text>
        <text x={cx + r} y={cy + 18} textAnchor="middle" fill="#64748b" fontSize="9">
          100%
        </text>
      </svg>

      <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)", marginTop: 2 }}>
        Thresholds: <span className="mono">&lt;35%</span> Low ·{" "}
        <span className="mono">35–64%</span> Mod-High ·{" "}
        <span className="mono">&ge;65%</span> High
      </div>
    </div>
  );
}
