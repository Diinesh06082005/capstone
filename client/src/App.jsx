import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Cpu,
  Database,
  Download,
  Droplets,
  Image as ImageIcon,
  Layers,
  Mountain,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import RiskGauge from "./components/RiskGauge.jsx";
import VisualDiagnostics from "./components/VisualDiagnostics.jsx";
import FeatureAttribution from "./components/FeatureAttribution.jsx";
import ModelArchitectureView from "./components/ModelArchitectureView.jsx";
import BatchSweepPanel from "./components/BatchSweepPanel.jsx";

export default function App() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileControlsOpen, setMobileControlsOpen] = useState(true);

  // System & metadata state
  const [health, setHealth] = useState({ ok: false, ml_ready: false });
  const [modelInfo, setModelInfo] = useState(null);
  const [samples, setSamples] = useState([]);
  const [presets, setPresets] = useState([]);
  const [feedbackHistory, setFeedbackHistory] = useState([]);

  // Telemetry inputs
  const [selectedPreset, setSelectedPreset] = useState("custom");
  const [rainMm, setRainMm] = useState(110);
  const [slopeDeg, setSlopeDeg] = useState(30);
  const [satPct, setSatPct] = useState(65);
  const [overlayAlpha, setOverlayAlpha] = useState(0.45);

  // Image input state (either built-in sample or uploaded file)
  const [selectedSample, setSelectedSample] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploadedPreview, setUploadedPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // Prediction output state
  const [prediction, setPrediction] = useState(null);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState(null);

  // Continual learning state
  const [verifiedLabel, setVerifiedLabel] = useState(0);
  const [retraining, setRetraining] = useState(false);
  const [retrainResult, setRetrainResult] = useState(null);
  const [retrainError, setRetrainError] = useState(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const [hRes, infoRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/model-info"),
      ]);
      const hData = await hRes.json();
      setHealth(hData);
      if (infoRes.ok) {
        const infoData = await infoRes.json();
        setModelInfo(infoData);
        setSamples(infoData.samples || []);
        setPresets(infoData.presets || []);
        setFeedbackHistory(infoData.feedback_history || []);
        if ((infoData.samples || []).length > 0) {
          setSelectedSample((prev) => prev || infoData.samples[0].name);
        }
      }
    } catch (err) {
      setHealth({ ok: false, ml_ready: false, error: err.message });
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const runPrediction = useCallback(async () => {
    setPredicting(true);
    setPredictError(null);
    try {
      let res;
      if (uploadedFile) {
        const form = new FormData();
        form.append("rain_mm", String(rainMm));
        form.append("slope_deg", String(slopeDeg));
        form.append("sat_pct", String(satPct));
        form.append("image", uploadedFile);
        res = await fetch("/api/predict", { method: "POST", body: form });
      } else {
        res = await fetch("/api/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rain_mm: rainMm,
            slope_deg: slopeDeg,
            sat_pct: satPct,
            sample_name: selectedSample || null,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Prediction failed");
      setPrediction(data);
    } catch (err) {
      setPredictError(err.message);
    } finally {
      setPredicting(false);
    }
  }, [rainMm, slopeDeg, satPct, selectedSample, uploadedFile]);

  // Debounced auto-prediction whenever inputs change
  useEffect(() => {
    const timer = setTimeout(() => {
      runPrediction();
    }, 150);
    return () => clearTimeout(timer);
  }, [runPrediction]);

  const handlePresetSelect = (preset) => {
    setSelectedPreset(preset.id);
    setRainMm(preset.rain_mm);
    setSlopeDeg(preset.slope_deg);
    setSatPct(preset.sat_pct);
  };

  const handleFileChosen = (file) => {
    if (!file) return;
    setUploadedFile(file);
    setSelectedSample(null);
    const reader = new FileReader();
    reader.onload = (e) => setUploadedPreview(e.target.result);
    reader.readAsDataURL(file);
  };

  const handleClearImage = () => {
    setUploadedFile(null);
    setUploadedPreview(null);
    setSelectedSample(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRetrain = async () => {
    setRetraining(true);
    setRetrainError(null);
    setRetrainResult(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rain_mm: rainMm,
          slope_deg: slopeDeg,
          sat_pct: satPct,
          verified_label: verifiedLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Retraining failed");
      setRetrainResult(data);
      setFeedbackHistory(data.feedback_history || []);
      await runPrediction();
    } catch (err) {
      setRetrainError(err.message);
    } finally {
      setRetraining(false);
    }
  };

  const risk = prediction?.fused_risk ?? 0;
  const riskLevel = prediction?.risk_level ?? "LOW";
  const visual = prediction?.visual;
  const isTriModal = prediction?.mode === "tri_modal";

  return (
    <div>
      {/* Top Navigation & Status Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Mountain size={20} />
          </div>
          <div>
            <div className="brand-title">
              TerraGuard AI
              <span className="badge badge-cyan">NE India Geohazard</span>
            </div>
            <div className="brand-sub">
              Tri-Modal Landslide Early Warning &amp; Explainable Risk Dashboard
            </div>
          </div>
        </div>

        <div className="topbar-right">
          {activeTab === "dashboard" && (
            <button
              type="button"
              className="btn btn-secondary mobile-controls-toggle"
              style={{ padding: "6px 10px", fontSize: "0.78rem" }}
              onClick={() => setMobileControlsOpen((v) => !v)}
            >
              <Sliders size={14} />
              Controls
              {mobileControlsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}

          <div className="nav-tabs">
            <button
              type="button"
              className={`nav-tab ${activeTab === "dashboard" ? "active" : ""}`}
              onClick={() => setActiveTab("dashboard")}
            >
              <Activity size={14} /> Risk Command Center
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === "architecture" ? "active" : ""}`}
              onClick={() => setActiveTab("architecture")}
            >
              <Cpu size={14} /> Models &amp; Replay Buffer
            </button>
          </div>

          <div className="status-pill">
            <span
              className={`status-dot ${
                !health.ok ? (health.error ? "error" : "loading") : ""
              }`}
            />
            {health.ml_ready
              ? `TF ${health.tf_version} · 3 Keras Models`
              : health.error
              ? "ML Engine Offline"
              : "Loading Keras Models..."}
            {prediction?.inference_ms != null && (
              <span className="mono" style={{ color: "#22d3ee" }}>
                · {prediction.inference_ms}ms
              </span>
            )}
          </div>
        </div>
      </header>

      {activeTab === "architecture" ? (
        <main className="shell full animate-in">
          <ModelArchitectureView
            modelInfo={modelInfo}
            feedbackHistory={feedbackHistory}
          />
        </main>
      ) : (
        <main className="shell">
          {/* LEFT CONTROL RAIL */}
          <aside className={`sidebar ${mobileControlsOpen ? "" : "mobile-collapsed"}`}>
            {/* 1. Environmental Telemetry */}
            <section className="panel animate-in">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    <Sliders size={16} color="#22d3ee" />
                    1. Environmental Telemetry
                  </h2>
                  <p className="panel-subtitle">Hydro-topographic sensor inputs</p>
                </div>
              </div>

              {/* Sliders */}
              <div className="slider-group">
                <div className="slider-label-row">
                  <span className="slider-label">
                    <CloudRain size={14} color="#22d3ee" /> 24-Hour Rainfall
                  </span>
                  <span className="slider-val">{rainMm} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="300"
                  step="5"
                  value={rainMm}
                  onChange={(e) => {
                    setSelectedPreset("manual");
                    setRainMm(Number(e.target.value));
                  }}
                />
                <div className="slider-norm">
                  <span>0 mm</span>
                  <span className="mono">norm: {(rainMm / 300).toFixed(3)}</span>
                  <span>300 mm</span>
                </div>
              </div>

              <div className="slider-group">
                <div className="slider-label-row">
                  <span className="slider-label">
                    <Mountain size={14} color="#fbbf24" /> Terrain Slope Angle
                  </span>
                  <span className="slider-val">{slopeDeg}°</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="60"
                  step="1"
                  value={slopeDeg}
                  onChange={(e) => {
                    setSelectedPreset("manual");
                    setSlopeDeg(Number(e.target.value));
                  }}
                />
                <div className="slider-norm">
                  <span>0°</span>
                  <span className="mono">norm: {(slopeDeg / 90).toFixed(3)}</span>
                  <span>60°</span>
                </div>
              </div>

              <div className="slider-group">
                <div className="slider-label-row">
                  <span className="slider-label">
                    <Droplets size={14} color="#818cf8" /> Soil Saturation
                  </span>
                  <span className="slider-val">{satPct}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={satPct}
                  onChange={(e) => {
                    setSelectedPreset("manual");
                    setSatPct(Number(e.target.value));
                  }}
                />
                <div className="slider-norm">
                  <span>0%</span>
                  <span className="mono">norm: {(satPct / 100).toFixed(3)}</span>
                  <span>100%</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={runPrediction}
                disabled={predicting}
              >
                <RefreshCw size={15} className={predicting ? "spin" : ""} />
                {predicting ? "Running Models..." : "Run Risk Assessment"}
              </button>
            </section>

            {/* 2. Store & Retrain (Continual Learning) */}
            <section className="panel animate-in delay-1">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    <Brain size={16} color="#34d399" />
                    2. Store &amp; Retrain
                  </h2>
                  <p className="panel-subtitle">
                    Continual learning with replay buffer
                  </p>
                </div>
                <span className="badge badge-emerald mono">
                  {feedbackHistory.length} logs
                </span>
              </div>

              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: 8 }}>
                Ground-Truth Outcome for Current Reading:
              </div>

              <div className="radio-pair">
                <button
                  type="button"
                  className={`radio-card ${verifiedLabel === 0 ? "selected-safe" : ""}`}
                  onClick={() => setVerifiedLabel(0)}
                >
                  <strong>0 — Safe</strong>
                  <span>Stable terrain</span>
                </button>
                <button
                  type="button"
                  className={`radio-card ${verifiedLabel === 1 ? "selected-hazard" : ""}`}
                  onClick={() => setVerifiedLabel(1)}
                >
                  <strong>1 — Landslide</strong>
                  <span>Confirmed event</span>
                </button>
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: "100%" }}
                onClick={handleRetrain}
                disabled={retraining}
              >
                <Database size={15} />
                {retraining
                  ? "Fine-Tuning Tabular NN..."
                  : "Log Reading & Fine-Tune Model"}
              </button>

              {retrainResult && (
                <div className="toast success animate-in">
                  <div>
                    <strong>Model fine-tuned</strong> on {retrainResult.total_fit_samples} samples (
                    {retrainResult.logged_count} live + {retrainResult.replay_samples_mixed} replay) in{" "}
                    <span className="mono">{retrainResult.duration_ms}ms</span>.
                  </div>
                  {retrainResult.loss_history?.length > 0 && (
                    <div className="mono" style={{ fontSize: "0.72rem", marginTop: 4 }}>
                      Loss: {retrainResult.loss_history[0]} →{" "}
                      {retrainResult.loss_history[retrainResult.loss_history.length - 1]}
                    </div>
                  )}
                </div>
              )}

              {retrainError && <div className="toast error">{retrainError}</div>}
            </section>
          </aside>

          {/* MAIN WORKSPACE */}
          <section className="main-col">
            {predictError && (
              <div className="alert-banner HIGH">
                <div className="alert-title">
                  <AlertTriangle size={18} />
                  Inference Error: {predictError}
                </div>
              </div>
            )}

            {/* Animated Scenario Templates Strip */}
            <section className="animate-in">
              <div className="template-strip">
                {presets.map((p) => {
                  const badgeType =
                    p.severity === "high"
                      ? "badge-red"
                      : p.severity === "moderate"
                      ? "badge-amber"
                      : "badge-emerald";
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`template-card ${selectedPreset === p.id ? "active" : ""}`}
                      onClick={() => handlePresetSelect(p)}
                    >
                      <div className="template-top">
                        <span className="template-title">{p.name}</span>
                        <span className={`badge ${badgeType} mono`}>
                          {p.severity?.toUpperCase()}
                        </span>
                      </div>
                      <div className="template-region">{p.region}</div>
                      <div className="template-metrics mono">
                        <span>{p.rain_mm}mm</span>
                        <span>·</span>
                        <span>{p.slope_deg}° slope</span>
                        <span>·</span>
                        <span>{p.sat_pct}% sat</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Live Tri-Modal Pipeline Dataflow Indicator */}
            <div className="pipeline-bar animate-in delay-1">
              <div className={`pipeline-node ${isTriModal ? "on" : "off"}`}>
                <Sparkles size={13} color="#22d3ee" />
                <span>MobileNetV2 CNN</span>
              </div>
              <ArrowRight size={14} className="pipeline-arrow" />
              <div className={`pipeline-node ${isTriModal ? "on" : "off"}`}>
                <Layers size={13} color="#fbbf24" />
                <span>Conv Autoencoder</span>
              </div>
              <ArrowRight size={14} className="pipeline-arrow" />
              <div className="pipeline-node on">
                <Brain size={13} color="#a5b4fc" />
                <span>Tabular MLP + GradTape</span>
              </div>
              <ArrowRight size={14} className="pipeline-arrow" />
              <div className="pipeline-node on">
                <Activity size={13} color="#34d399" />
                <span>
                  {isTriModal ? "Tri-Modal Risk Fusion" : "Tabular Risk Output"}
                </span>
              </div>
            </div>

            {/* Alert Banner */}
            <div className={`alert-banner ${riskLevel} animate-in delay-1`}>
              <div>
                <div className="alert-title">
                  {riskLevel === "HIGH" ? (
                    <ShieldAlert size={20} />
                  ) : riskLevel === "MODERATE_HIGH" ? (
                    <AlertTriangle size={20} />
                  ) : (
                    <CheckCircle2 size={20} />
                  )}
                  {riskLevel === "HIGH"
                    ? "HIGH RISK — Critical Slope Failure / Landslide Hazard"
                    : riskLevel === "MODERATE_HIGH"
                    ? "MODERATE-HIGH RISK — Elevated Susceptibility"
                    : "LOW RISK — Stable Safe Terrain"}
                </div>
                <div className="alert-desc">
                  {isTriModal
                    ? "Fusing MobileNetV2 Visual Classification + Convolutional Autoencoder Anomaly + Tabular Hydro-Topographic NN"
                    : "Environmental-only prediction using Tabular Hydro-Topographic Neural Network (add terrain image for tri-modal fusion)"}
                </div>
              </div>

              <div className="mono" style={{ fontSize: "1.35rem", fontWeight: 700 }}>
                {(risk * 100).toFixed(2)}%
              </div>
            </div>

            {/* Hero Gauge + 4 KPI Cards */}
            <div className="hero-grid animate-in delay-2">
              <RiskGauge
                risk={risk}
                riskLevel={riskLevel}
                mode={prediction?.mode || "environmental_only"}
              />

              <div
                className="panel"
                style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}
              >
                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div className="kpi-label">
                      <span>Visual CNN + AE Score</span>
                      {visual?.has_image && visual.ae_boost > 0 && (
                        <span className="badge badge-amber mono">
                          +{(visual.ae_boost * 100).toFixed(1)}% AE boost
                        </span>
                      )}
                    </div>
                    <div className="kpi-value" style={{ color: "#22d3ee" }}>
                      {visual?.has_image ? `${(visual.visual_risk * 100).toFixed(2)}%` : "—"}
                    </div>
                    <div className="kpi-foot">
                      {visual?.has_image
                        ? `CNN raw prob: ${(visual.cnn_prob * 100).toFixed(2)}%`
                        : "Upload or select terrain tile"}
                    </div>
                  </div>

                  <div className="kpi-card">
                    <div className="kpi-label">
                      <span>Autoencoder MSE</span>
                      <span className="badge badge-indigo">Spatial</span>
                    </div>
                    <div className="kpi-value" style={{ color: "#fbbf24" }}>
                      {visual?.has_image ? visual.mean_mse.toFixed(4) : "—"}
                    </div>
                    <div className="kpi-foot">
                      {visual?.has_image
                        ? `Boost triggers above 0.0150 MSE`
                        : "Awaiting terrain image"}
                    </div>
                  </div>

                  <div className="kpi-card">
                    <div className="kpi-label">
                      <span>Tabular Neural Risk</span>
                      <span className="badge badge-cyan">MLP</span>
                    </div>
                    <div className="kpi-value" style={{ color: "#a5b4fc" }}>
                      {prediction ? `${(prediction.tab_prob * 100).toFixed(2)}%` : "—"}
                    </div>
                    <div className="kpi-foot">
                      Inputs: {rainMm}mm · {slopeDeg}° · {satPct}%
                    </div>
                  </div>

                  <div className="kpi-card">
                    <div className="kpi-label">
                      <span>Fused Landslide Risk</span>
                      <span
                        className={`badge ${
                          riskLevel === "HIGH"
                            ? "badge-red"
                            : riskLevel === "MODERATE_HIGH"
                            ? "badge-amber"
                            : "badge-emerald"
                        }`}
                      >
                        {riskLevel.replace("_", "-")}
                      </span>
                    </div>
                    <div className="kpi-value">
                      {prediction ? `${(risk * 100).toFixed(2)}%` : "—"}
                    </div>
                    <div className="kpi-foot">
                      {isTriModal
                        ? "max(visual, 0.5·visual + 0.5·tab)"
                        : "Direct tabular probability"}
                    </div>
                  </div>
                </div>

                {/* Risk Threshold Progress Bar */}
                <div className="threshold-bar-wrap">
                  <div style={{ position: "relative" }}>
                    <div className="threshold-track" />
                    <div
                      className="threshold-fill"
                      style={{
                        width: `${Math.min(100, Math.max(0, risk * 100))}%`,
                        background:
                          riskLevel === "HIGH"
                            ? "#ef4444"
                            : riskLevel === "MODERATE_HIGH"
                            ? "#f59e0b"
                            : "#10b981",
                      }}
                    />
                  </div>
                  <div className="threshold-ticks">
                    <span>0% Safe</span>
                    <span>35% Moderate-High</span>
                    <span>65% Critical Hazard</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Terrain Imagery Selection (Upload or Unseen Demo Tiles) */}
            <section className="panel animate-in delay-2">
              <div className="panel-header" style={{ flexWrap: "wrap" }}>
                <div>
                  <h3 className="panel-title">
                    <ImageIcon size={16} color="#22d3ee" />
                    Satellite / Aerial Terrain Input
                  </h3>
                  <p className="panel-subtitle">
                    Upload a custom terrain image or choose an unseen sample tile from{" "}
                    <span className="mono">demo_test_samples/</span>
                  </p>
                </div>

                {(selectedSample || uploadedFile) && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "6px 10px", fontSize: "0.76rem" }}
                    onClick={handleClearImage}
                  >
                    <X size={14} /> Clear Image (Tabular-Only)
                  </button>
                )}
              </div>

              <div className="imagery-row">
                <div
                  className={`upload-zone ${dragOver ? "dragover" : ""}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    if (e.dataTransfer.files?.[0]) {
                      handleFileChosen(e.dataTransfer.files[0]);
                    }
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.tif,.tiff,image/*"
                    style={{ display: "none" }}
                    onChange={(e) => handleFileChosen(e.target.files?.[0])}
                  />
                  {uploadedPreview ? (
                    <>
                      <img
                        src={uploadedPreview}
                        alt="Uploaded preview"
                        style={{
                          width: 68,
                          height: 68,
                          objectFit: "cover",
                          borderRadius: 8,
                          border: "1px solid var(--accent-cyan)",
                        }}
                      />
                      <div style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                        {uploadedFile?.name}
                      </div>
                      <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
                        Click or drop to replace
                      </div>
                    </>
                  ) : (
                    <>
                      <Upload size={22} color="#22d3ee" />
                      <div style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                        Drop Satellite / Aerial Tile
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                        PNG, JPG, JPEG, TIF, TIFF
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <div
                    style={{
                      fontSize: "0.76rem",
                      color: "var(--text-secondary)",
                      marginBottom: 8,
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 6,
                    }}
                  >
                    <span>Built-in Unseen Test Tiles ({samples.length})</span>
                    {selectedSample && (
                      <span className="mono" style={{ color: "#22d3ee" }}>
                        Active: {selectedSample}
                      </span>
                    )}
                  </div>
                  <div className="tile-grid">
                    {samples.map((s) => {
                      const active = !uploadedFile && selectedSample === s.name;
                      return (
                        <button
                          key={s.name}
                          type="button"
                          className={`tile-card ${active ? "active" : ""}`}
                          onClick={() => {
                            setUploadedFile(null);
                            setUploadedPreview(null);
                            setSelectedSample(s.name);
                          }}
                        >
                          <img src={s.url} alt={s.name} className="tile-thumb" />
                          <div className="tile-name" title={s.name}>
                            {s.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Explainable AI Visual Diagnostics */}
            <div className="animate-in delay-3">
              <VisualDiagnostics
                visual={visual}
                overlayAlpha={overlayAlpha}
                onAlphaChange={setOverlayAlpha}
              />
            </div>

            {/* Batch Multi-Tile Comparison */}
            <BatchSweepPanel
              samples={samples}
              rainMm={rainMm}
              slopeDeg={slopeDeg}
              satPct={satPct}
              onSelectSample={(name) => {
                setUploadedFile(null);
                setUploadedPreview(null);
                setSelectedSample(name);
              }}
            />

            {/* Bottom Two-Column: Feature Attribution + Live Feedback Log */}
            <div className="two-col animate-in delay-4">
              <FeatureAttribution
                attribution={prediction?.attribution || []}
                inputs={prediction?.inputs || {}}
              />

              <section className="panel">
                <div className="panel-header" style={{ flexWrap: "wrap" }}>
                  <div>
                    <h3 className="panel-title">
                      <Layers size={16} color="#34d399" />
                      Continual Learning Feedback Log
                    </h3>
                    <p className="panel-subtitle">
                      Recent field labels stored in <span className="mono">live_feedback_log.csv</span>
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span className="badge badge-emerald mono">
                      {feedbackHistory.length} total
                    </span>
                    <a
                      href="/api/feedback/export"
                      className="btn btn-secondary"
                      style={{ padding: "5px 9px", fontSize: "0.72rem", textDecoration: "none" }}
                    >
                      <Download size={12} /> CSV
                    </a>
                  </div>
                </div>

                <div className="table-wrap" style={{ maxHeight: 230, overflowY: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Rainfall</th>
                        <th>Slope</th>
                        <th>Saturation</th>
                        <th>Label</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feedbackHistory
                        .slice()
                        .reverse()
                        .slice(0, 12)
                        .map((row) => (
                          <tr key={row.id}>
                            <td className="mono">{row.id}</td>
                            <td className="mono">{row.rain_mm} mm</td>
                            <td className="mono">{row.slope_deg}°</td>
                            <td className="mono">{row.sat_pct}%</td>
                            <td>
                              <span
                                className={`badge ${
                                  row.label === 1 ? "badge-red" : "badge-emerald"
                                }`}
                              >
                                {row.label === 1 ? "1 · Landslide" : "0 · Safe"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      {feedbackHistory.length === 0 && (
                        <tr>
                          <td colSpan="5" style={{ textAlign: "center", color: "var(--text-muted)" }}>
                            No live feedback samples logged yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
