import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  HeartHandshake,
  MapPin,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import RiskGauge from "./RiskGauge.jsx";

const SAFETY_GUIDANCE = {
  HIGH: [
    "Evacuate steep slopes, river valleys, and crack-prone hillsides immediately.",
    "Move to the nearest marked NGO Relief Shelter listed below.",
    "Avoid NH/hillside roads; watch for falling boulders and muddy runoff.",
    "Use the Emergency SOS form on this page if anyone is stranded.",
  ],
  MODERATE_HIGH: [
    "Stay alert during heavy rainfall; keep an emergency go-bag and torch ready.",
    "Inspect nearby retaining walls, culverts, and hillside ground for fresh cracks.",
    "Avoid unnecessary travel on steep ghat roads after dusk.",
  ],
  LOW: [
    "Conditions are currently stable in your monitored sector.",
    "Keep drainage channels clear around homes before the next rainfall band.",
    "Save the NGO & Disaster Helpline numbers below for quick access.",
  ],
};

export default function PeoplePortal({
  prediction,
  presets = [],
  selectedPreset,
  onSelectPreset,
  uploadedFile,
  uploadedPreview,
  onFileChosen,
  onClearImage,
  alerts = [],
  incidents = [],
  resources = [],
  onSubmitIncident,
}) {
  const fileRef = useRef(null);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [severity, setSeverity] = useState("HIGH");
  const [peopleAffected, setPeopleAffected] = useState(1);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState(null);

  const risk = prediction?.fused_risk ?? 0;
  const riskLevel = prediction?.risk_level ?? "LOW";
  const checklist = SAFETY_GUIDANCE[riskLevel] || SAFETY_GUIDANCE.LOW;

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !location.trim()) return;
    setSubmitting(true);
    setSubmittedMsg(null);
    try {
      const created = await onSubmitIncident({
        title,
        location,
        reporter_name: reporterName || "Local Resident",
        severity,
        people_affected: Number(peopleAffected) || 0,
        notes,
      });
      setSubmittedMsg(`SOS / Report ${created.id} sent to NGO Rescue & Command Admin.`);
      setTitle("");
      setLocation("");
      setNotes("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Citizen Safety Banner */}
      <div className={`alert-banner ${riskLevel} animate-in`}>
        <div>
          <div className="alert-title">
            {riskLevel === "HIGH" ? (
              <ShieldAlert size={22} />
            ) : riskLevel === "MODERATE_HIGH" ? (
              <AlertTriangle size={22} />
            ) : (
              <ShieldCheck size={22} />
            )}
            {riskLevel === "HIGH"
              ? "DANGER — High Landslide Risk · Evacuate Unsafe Slopes"
              : riskLevel === "MODERATE_HIGH"
              ? "CAUTION — Elevated Slope Susceptibility · Stay Alert"
              : "SAFE — Low Landslide Risk in Selected Area"}
          </div>
          <div className="alert-desc">
            Real-time public guidance powered by TerraGuard environmental + terrain AI.
          </div>
        </div>
        <div className="mono" style={{ fontSize: "1.35rem", fontWeight: 700 }}>
          {(risk * 100).toFixed(0)}% Risk
        </div>
      </div>

      {/* Gauge + What To Do Now + Quick Area Check */}
      <div className="hero-grid animate-in delay-1">
        <RiskGauge
          risk={risk}
          riskLevel={riskLevel}
          mode={prediction?.mode || "environmental_only"}
        />

        <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <h3 className="panel-title">
              <CheckCircle2 size={16} color="#34d399" />
              What You Should Do Now
            </h3>
            <ul className="safety-list">
              {checklist.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 8 }}>
              Check Weather Condition or Upload Slope Photo
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`btn ${
                    selectedPreset === p.id ? "btn-primary" : "btn-secondary"
                  }`}
                  style={{ width: "auto", padding: "7px 11px", fontSize: "0.76rem" }}
                  onClick={() => onSelectPreset(p)}
                >
                  {p.region.split("·")[0].trim()} ({p.rain_mm}mm)
                </button>
              ))}

              <input
                ref={fileRef}
                type="file"
                accept=".png,.jpg,.jpeg,image/*"
                style={{ display: "none" }}
                onChange={(e) => onFileChosen(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: "7px 11px", fontSize: "0.76rem" }}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={13} />
                {uploadedFile ? "Change Slope Photo" : "Upload Nearby Slope Photo"}
              </button>
              {uploadedPreview && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: "7px 10px", fontSize: "0.74rem" }}
                  onClick={onClearImage}
                >
                  Clear Photo
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Report Hazard / SOS + Official Alerts */}
      <div className="two-col">
        <section className="panel animate-in delay-2">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                <Send size={16} color="#f87171" />
                Report Landslide / Send Emergency SOS
              </h3>
              <p className="panel-subtitle">
                Reports go directly to Command Admin &amp; NGO Rescue Teams
              </p>
            </div>
            <span className="badge badge-red">24/7 Dispatch</span>
          </div>

          <form onSubmit={handleReportSubmit} className="ops-form">
            <input
              type="text"
              className="input-ctrl"
              placeholder="What happened? (e.g. Ground crack near house, blocked road)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <div className="ops-form-grid">
              <input
                type="text"
                className="input-ctrl"
                placeholder="Village / Ward / Landmark"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
              />
              <input
                type="text"
                className="input-ctrl"
                placeholder="Your Name / Phone"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
              />
            </div>
            <div className="ops-form-grid">
              <select
                className="input-ctrl"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
              >
                <option value="HIGH">Urgent SOS / Immediate Danger</option>
                <option value="MODERATE_HIGH">Warning — Ground Crack / Mudflow</option>
                <option value="LOW">Minor Observation</option>
              </select>
              <input
                type="number"
                min="0"
                max="5000"
                className="input-ctrl"
                placeholder="People nearby / affected"
                value={peopleAffected}
                onChange={(e) => setPeopleAffected(e.target.value)}
              />
            </div>
            <textarea
              className="input-ctrl"
              rows="2"
              placeholder="Any details for rescue teams (road access, injuries, landmarks)..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={15} />
              {submitting ? "Sending Report..." : "Submit Report to Rescue Teams"}
            </button>
          </form>

          {submittedMsg && <div className="toast success">{submittedMsg}</div>}
        </section>

        {/* Live Public Alerts & Community Incident Status */}
        <section className="panel animate-in delay-2">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                <Bell size={16} color="#fbbf24" />
                Active Public Alerts &amp; Response Tracker
              </h3>
              <p className="panel-subtitle">Live official warnings &amp; rescue team status</p>
            </div>
          </div>

          <div className="ops-list" style={{ maxHeight: 330, overflowY: "auto" }}>
            {alerts.map((a) => (
              <div className="ops-item" key={a.id}>
                <div className="ops-item-top">
                  <span
                    className={`badge ${
                      a.severity === "HIGH"
                        ? "badge-red"
                        : a.severity === "MODERATE_HIGH"
                        ? "badge-amber"
                        : "badge-emerald"
                    }`}
                  >
                    {a.severity.replace("_", "-")}
                  </span>
                  <span className="mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    {a.sector}
                  </span>
                </div>
                <div style={{ fontSize: "0.8rem", marginTop: 6 }}>{a.message}</div>
              </div>
            ))}

            {incidents.slice(0, 5).map((inc) => (
              <div className="ops-item" key={inc.id}>
                <div className="ops-item-top">
                  <span className="mono badge badge-indigo">{inc.id}</span>
                  <span className="badge badge-cyan">{inc.status}</span>
                </div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginTop: 5 }}>
                  {inc.title}
                </div>
                <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)", marginTop: 2 }}>
                  <MapPin size={11} style={{ verticalAlign: "middle", marginRight: 3 }} />
                  {inc.location} · Team: <strong>{inc.assigned_team}</strong>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Nearby NGO Shelters & Helplines */}
      <section className="panel animate-in delay-3">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              <HeartHandshake size={16} color="#34d399" />
              Nearby NGO Relief Camps, Shelters &amp; Helplines
            </h3>
            <p className="panel-subtitle">Verified rescue &amp; shelter hubs currently active</p>
          </div>
          <span className="badge badge-emerald">National Helpline: 112 / 1070</span>
        </div>

        <div className="resource-grid">
          {resources.map((r) => (
            <div className="resource-card" key={r.id}>
              <div className="ops-item-top">
                <span className="badge badge-indigo">{r.type}</span>
                <span className={`badge ${r.available ? "badge-emerald" : "badge-amber"}`}>
                  {r.available ? "OPEN / READY" : "AT CAPACITY"}
                </span>
              </div>
              <div style={{ fontWeight: 600, fontSize: "0.86rem", marginTop: 8 }}>{r.org}</div>
              <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", marginTop: 3 }}>
                <MapPin size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                {r.location}
              </div>
              <div style={{ fontSize: "0.75rem", marginTop: 6 }}>{r.capacity}</div>
              <div className="mono" style={{ fontSize: "0.76rem", color: "#22d3ee", marginTop: 8 }}>
                <PhoneCall size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
                {r.contact}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
