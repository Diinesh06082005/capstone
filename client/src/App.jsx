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
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  Mountain,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import RiskGauge from "./components/RiskGauge.jsx";
import VisualDiagnostics from "./components/VisualDiagnostics.jsx";
import FeatureAttribution from "./components/FeatureAttribution.jsx";
import ModelArchitectureView from "./components/ModelArchitectureView.jsx";
import BatchSweepPanel from "./components/BatchSweepPanel.jsx";
import OperationsBoard from "./components/OperationsBoard.jsx";
import PeoplePortal from "./components/PeoplePortal.jsx";

const ROLE_META = {
  admin: {
    id: "admin",
    label: "Admin",
    fullName: "Command Admin",
    icon: Shield,
    badgeClass: "badge-cyan",
    subtitle: "Full ML continual learning, Keras inspector, alert broadcast & rescue triage",
    defaultTab: "dashboard",
  },
  ngo_rescue: {
    id: "ngo_rescue",
    label: "NGO / Rescue",
    fullName: "NGOs & Rescue Team",
    icon: HeartHandshake,
    badgeClass: "badge-amber",
    subtitle: "Field dispatch, SOS incident response, relief camp logistics & terrain assessment",
    defaultTab: "operations",
  },
  people: {
    id: "people",
    label: "People",
    fullName: "People / Citizens",
    icon: Users,
    badgeClass: "badge-emerald",
    subtitle: "Community safety status, active warnings, shelter finder & emergency SOS reporting",
    defaultTab: "people",
  },
};

export default function App() {
  const [role, setRole] = useState("admin");
  const [authToken, setAuthToken] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileControlsOpen, setMobileControlsOpen] = useState(true);

  // System & metadata state
  const [health, setHealth] = useState({ ok: false, ml_ready: false });
  const [modelInfo, setModelInfo] = useState(null);
  const [samples, setSamples] = useState([]);
  const [presets, setPresets] = useState([]);
  const [feedbackHistory, setFeedbackHistory] = useState([]);

  // Role-based operations state
  const [alerts, setAlerts] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [resources, setResources] = useState([]);

  // Telemetry inputs
  const [selectedPreset, setSelectedPreset] = useState("custom");
  const [rainMm, setRainMm] = useState(110);
  const [slopeDeg, setSlopeDeg] = useState(30);
  const [satPct, setSatPct] = useState(65);
  const [overlayAlpha, setOverlayAlpha] = useState(0.45);

  // Image input state
  const [selectedSample, setSelectedSample] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploadedPreview, setUploadedPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // Prediction output state
  const [prediction, setPrediction] = useState(null);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState(null);

  // Continual learning state (Admin only)
  const [verifiedLabel, setVerifiedLabel] = useState(0);
  const [retraining, setRetraining] = useState(false);
  const [retrainResult, setRetrainResult] = useState(null);
  const [retrainError, setRetrainError] = useState(null);

  const authHeaders = useCallback(
    (extra = {}) => ({
      ...extra,
      "X-User-Role": role,
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [role, authToken]
  );

  const loginRole = useCallback(async (targetRole) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: targetRole }),
      });
      if (res.ok) {
        const data = await res.json();
        setAuthToken(data.token);
      }
    } catch {
      // Fallback to X-User-Role header
    }
    setRole(targetRole);
    setActiveTab(ROLE_META[targetRole].defaultTab);
  }, []);

  const loadOperationsData = useCallback(async () => {
    try {
      const [aRes, iRes, rRes] = await Promise.all([
        fetch("/api/alerts"),
        fetch("/api/incidents"),
        fetch("/api/resources"),
      ]);
      if (aRes.ok) setAlerts((await aRes.json()).alerts || []);
      if (iRes.ok) setIncidents((await iRes.json()).incidents || []);
      if (rRes.ok) setResources((await rRes.json()).resources || []);
    } catch {
      // ignore transient startup poll error
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const [hRes, infoRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/model-info", { headers: authHeaders() }),
      ]);
      const hData = await hRes.json();
      setHealth(hData);
      if (infoRes.ok) {
        const infoData = await infoRes.json();
        setModelInfo(infoData);
        setSamples(infoData.samples || []);
        setPresets(infoData.presets || []);
        if (infoData.feedback_history) {
          setFeedbackHistory(infoData.feedback_history);
        }
        if ((infoData.samples || []).length > 0) {
          setSelectedSample((prev) => prev || infoData.samples[0].name);
        }
      }
    } catch (err) {
      setHealth({ ok: false, ml_ready: false, error: err.message });
    }
  }, [authHeaders]);

  useEffect(() => {
    loginRole("admin");
  }, [loginRole]);

  useEffect(() => {
    loadBootstrap();
    loadOperationsData();
  }, [loadBootstrap, loadOperationsData]);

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
        res = await fetch("/api/predict", {
          method: "POST",
          headers: authHeaders(),
          body: form,
        });
      } else {
        res = await fetch("/api/predict", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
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
  }, [rainMm, slopeDeg, satPct, selectedSample, uploadedFile, authHeaders]);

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
        headers: authHeaders({ "Content-Type": "application/json" }),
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

  // Operations actions
  const handleCreateAlert = async (payload) => {
    const res = await fetch("/api/alerts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to create alert");
    setAlerts(data.alerts || []);
  };

  const handleDeleteAlert = async (id) => {
    const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    const data = await res.json();
    if (res.ok) setAlerts(data.alerts || []);
  };

  const handleSubmitIncident = async (payload) => {
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to submit report");
    setIncidents(data.incidents || []);
    return data.incident;
  };

  const handleUpdateIncident = async (id, patch) => {
    const res = await fetch(`/api/incidents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok) setIncidents(data.incidents || []);
  };

  const handleCreateResource = async (payload) => {
    const res = await fetch("/api/resources", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) setResources(data.resources || []);
  };

  const handleToggleResource = async (id, available) => {
    const res = await fetch(`/api/resources/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ available }),
    });
    const data = await res.json();
    if (res.ok) setResources(data.resources || []);
  };

  const handleExportCsv = async () => {
    const res = await fetch("/api/feedback/export", { headers: authHeaders() });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "live_feedback_log.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const risk = prediction?.fused_risk ?? 0;
  const riskLevel = prediction?.risk_level ?? "LOW";
  const visual = prediction?.visual;
  const isTriModal = prediction?.mode === "tri_modal";
  const currentRoleMeta = ROLE_META[role];
  const openIncidentsCount = incidents.filter((i) => i.status !== "RESOLVED").length;

  // Tabs available per role
  const roleTabs =
    role === "admin"
      ? [
          { id: "dashboard", label: "Risk & AI Command", icon: Activity },
          { id: "operations", label: `Operations & Dispatch (${openIncidentsCount})`, icon: Radio },
          { id: "architecture", label: "Models & Replay Buffer", icon: Cpu },
        ]
      : role === "ngo_rescue"
      ? [
          { id: "operations", label: `Rescue & Relief Ops (${openIncidentsCount})`, icon: HeartHandshake },
          { id: "dashboard", label: "Field Terrain Assessment", icon: Activity },
        ]
      : [{ id: "people", label: "Community Safety Portal", icon: Users }];

  return (
    <div>
      {/* Top Navigation & Role Switcher Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Mountain size={20} />
          </div>
          <div>
            <div className="brand-title">
              TerraGuard AI
              <span className={`badge ${currentRoleMeta.badgeClass}`}>
                {currentRoleMeta.label}
              </span>
            </div>
            <div className="brand-sub">
              Role-Based Landslide Early Warning, Rescue &amp; Community Safety System
            </div>
          </div>
        </div>

        <div className="topbar-right">
          {/* 3-Role Switcher */}
          <div className="role-switcher" role="group" aria-label="Select Role">
            {Object.values(ROLE_META).map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`role-pill ${role === r.id ? `active-${r.id}` : ""}`}
                  onClick={() => loginRole(r.id)}
                >
                  <Icon size={13} />
                  {r.label}
                </button>
              );
            })}
          </div>

          {activeTab === "dashboard" && role !== "people" && (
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
            {roleTabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`nav-tab ${activeTab === t.id ? "active" : ""}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  <Icon size={14} /> {t.label}
                </button>
              );
            })}
          </div>

          <div className="status-pill">
            <span
              className={`status-dot ${
                !health.ok ? (health.error ? "error" : "loading") : ""
              }`}
            />
            {health.ml_ready
              ? `TF ${health.tf_version} · Ready`
              : health.error
              ? "ML Engine Offline"
              : "Loading Models..."}
            {prediction?.inference_ms != null && (
              <span className="mono" style={{ color: "#22d3ee" }}>
                · {prediction.inference_ms}ms
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Active Role Context Strip */}
      <div className="role-context-banner">
        <div className="role-context-card">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className={`badge ${currentRoleMeta.badgeClass}`}>
              ACTIVE ROLE: {currentRoleMeta.fullName.toUpperCase()}
            </span>
            <span style={{ color: "var(--text-secondary)" }}>{currentRoleMeta.subtitle}</span>
          </div>
          <div className="mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
            Alerts: {alerts.length} · Open SOS: {openIncidentsCount} · Shelters/Units:{" "}
            {resources.filter((r) => r.available).length}/{resources.length}
          </div>
        </div>
      </div>

      {/* VIEW 1: PEOPLE / CITIZENS PORTAL */}
      {role === "people" || activeTab === "people" ? (
        <main className="shell full animate-in">
          <PeoplePortal
            prediction={prediction}
            presets={presets}
            selectedPreset={selectedPreset}
            onSelectPreset={handlePresetSelect}
            uploadedFile={uploadedFile}
            uploadedPreview={uploadedPreview}
            onFileChosen={handleFileChosen}
            onClearImage={handleClearImage}
            alerts={alerts}
            incidents={incidents}
            resources={resources}
            onSubmitIncident={handleSubmitIncident}
          />
        </main>
      ) : activeTab === "operations" ? (
        /* VIEW 2: OPERATIONS & RESCUE BOARD (ADMIN + NGO_RESCUE) */
        <main className="shell full animate-in">
          <OperationsBoard
            role={role}
            currentRisk={risk}
            alerts={alerts}
            incidents={incidents}
            resources={resources}
            onCreateAlert={handleCreateAlert}
            onDeleteAlert={handleDeleteAlert}
            onUpdateIncident={handleUpdateIncident}
            onCreateResource={handleCreateResource}
            onToggleResource={handleToggleResource}
          />
        </main>
      ) : activeTab === "architecture" && role === "admin" ? (
        /* VIEW 3: KERAS MODEL ARCHITECTURE INSPECTOR (ADMIN ONLY) */
        <main className="shell full animate-in">
          <ModelArchitectureView
            modelInfo={modelInfo}
            feedbackHistory={feedbackHistory}
          />
        </main>
      ) : (
        /* VIEW 4: TRI-MODAL RISK & XAI COMMAND CENTER (ADMIN & FIELD NGO) */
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

            {/* 2. Store & Retrain (Admin Only) vs Field Escalation (NGO Rescue) */}
            {role === "admin" ? (
              <section className="panel animate-in delay-1">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">
                      <Brain size={16} color="#34d399" />
                      2. Store &amp; Retrain (Admin)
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
            ) : (
              <section className="panel animate-in delay-1">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">
                      <HeartHandshake size={16} color="#fbbf24" />
                      Field Rescue Escalation
                    </h2>
                    <p className="panel-subtitle">
                      Switch to Rescue &amp; Relief Ops to dispatch squads
                    </p>
                  </div>
                </div>
                <p style={{ fontSize: "0.78rem", color: "var(--text-secondary)", margin: "0 0 12px" }}>
                  As an NGO / Rescue Team operator, you can evaluate field drone imagery here and
                  coordinate live deployments or public advisories in the Operations tab.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: "100%" }}
                  onClick={() => setActiveTab("operations")}
                >
                  <Radio size={15} color="#fbbf24" /> Open Rescue Dispatch Board
                </button>
              </section>
            )}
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

            {/* Terrain Imagery Selection */}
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

            {/* Batch Multi-Tile Comparison (Admin & NGO) */}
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

              {role === "admin" ? (
                <section className="panel">
                  <div className="panel-header" style={{ flexWrap: "wrap" }}>
                    <div>
                      <h3 className="panel-title">
                        <Layers size={16} color="#34d399" />
                        Continual Learning Feedback Log
                      </h3>
                      <p className="panel-subtitle">
                        Recent field labels stored in{" "}
                        <span className="mono">live_feedback_log.csv</span>
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="badge badge-emerald mono">
                        {feedbackHistory.length} total
                      </span>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="btn btn-secondary"
                        style={{ padding: "5px 9px", fontSize: "0.72rem" }}
                      >
                        <Download size={12} /> CSV
                      </button>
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
              ) : (
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">
                        <Radio size={16} color="#fbbf24" />
                        Active Field Alerts
                      </h3>
                      <p className="panel-subtitle">
                        Latest regional warnings for rescue units
                      </p>
                    </div>
                    <span className="badge badge-amber mono">{alerts.length} alerts</span>
                  </div>
                  <div className="ops-list" style={{ maxHeight: 230, overflowY: "auto" }}>
                    {alerts.map((a) => (
                      <div className="ops-item" key={a.id}>
                        <div className="ops-item-top">
                          <strong style={{ fontSize: "0.8rem" }}>{a.sector}</strong>
                          <span
                            className={`badge ${
                              a.severity === "HIGH" ? "badge-red" : "badge-amber"
                            }`}
                          >
                            {a.severity.replace("_", "-")}
                          </span>
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: 4 }}>
                          {a.message}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
