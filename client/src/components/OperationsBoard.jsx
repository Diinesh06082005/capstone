import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardList,
  Plus,
  Radio,
  ShieldAlert,
  Trash2,
  Truck,
  Users,
} from "lucide-react";

const STATUS_OPTIONS = ["OPEN", "DISPATCHED", "ON_SITE", "EVACUATING", "RESOLVED"];

export default function OperationsBoard({
  role,
  currentRisk = 0,
  alerts = [],
  incidents = [],
  resources = [],
  onCreateAlert,
  onDeleteAlert,
  onUpdateIncident,
  onCreateResource,
  onToggleResource,
}) {
  // Alert broadcast state
  const [sector, setSector] = useState("NH-10 Corridor · Sikkim");
  const [severity, setSeverity] = useState("HIGH");
  const [alertMsg, setAlertMsg] = useState("");
  const [sendingAlert, setSendingAlert] = useState(false);

  // Resource creation state
  const [resOrg, setResOrg] = useState("");
  const [resType, setResType] = useState("Rescue Squad");
  const [resLocation, setResLocation] = useState("");
  const [resCapacity, setResCapacity] = useState("");
  const [resContact, setResContact] = useState("");
  const [addingRes, setAddingRes] = useState(false);

  // Team draft per incident
  const [teamDrafts, setTeamDrafts] = useState({});

  const openIncidents = incidents.filter((i) => i.status !== "RESOLVED").length;
  const activeResources = resources.filter((r) => r.available).length;

  const handleBroadcast = async (e) => {
    e.preventDefault();
    if (!sector.trim() || !alertMsg.trim()) return;
    setSendingAlert(true);
    try {
      await onCreateAlert({
        sector,
        severity,
        risk_score: currentRisk,
        message: alertMsg,
      });
      setAlertMsg("");
    } finally {
      setSendingAlert(false);
    }
  };

  const handleAddResource = async (e) => {
    e.preventDefault();
    if (!resOrg.trim() || !resLocation.trim() || !resCapacity.trim()) return;
    setAddingRes(true);
    try {
      await onCreateResource({
        org: resOrg,
        type: resType,
        location: resLocation,
        capacity: resCapacity,
        contact: resContact,
      });
      setResOrg("");
      setResLocation("");
      setResCapacity("");
      setResContact("");
    } finally {
      setAddingRes(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Operational KPI Summary */}
      <div className="ops-kpi-row">
        <div className="kpi-card animate-in">
          <div className="kpi-label">
            <span>Active Hazard Alerts</span>
            <Bell size={14} color="#ef4444" />
          </div>
          <div className="kpi-value" style={{ color: "#fca5a5" }}>
            {alerts.length}
          </div>
          <div className="kpi-foot">Live public &amp; field advisories</div>
        </div>

        <div className="kpi-card animate-in delay-1">
          <div className="kpi-label">
            <span>Open SOS / Field Reports</span>
            <ClipboardList size={14} color="#f59e0b" />
          </div>
          <div className="kpi-value" style={{ color: "#fcd34d" }}>
            {openIncidents}
          </div>
          <div className="kpi-foot">{incidents.length} total logged reports</div>
        </div>

        <div className="kpi-card animate-in delay-2">
          <div className="kpi-label">
            <span>Ready NGO Units &amp; Shelters</span>
            <Truck size={14} color="#10b981" />
          </div>
          <div className="kpi-value" style={{ color: "#6ee7b7" }}>
            {activeResources} / {resources.length}
          </div>
          <div className="kpi-foot">Available for immediate deployment</div>
        </div>

        <div className="kpi-card animate-in delay-3">
          <div className="kpi-label">
            <span>Current Model Risk</span>
            <Radio size={14} color="#22d3ee" />
          </div>
          <div className="kpi-value" style={{ color: "#22d3ee" }}>
            {(currentRisk * 100).toFixed(1)}%
          </div>
          <div className="kpi-foot">Linked to latest tri-modal run</div>
        </div>
      </div>

      {/* Incident Dispatch Queue + Broadcast Alert */}
      <div className="two-col">
        {/* SOS & Field Incident Dispatch Board */}
        <section className="panel animate-in delay-1">
          <div className="panel-header" style={{ flexWrap: "wrap" }}>
            <div>
              <h3 className="panel-title">
                <Truck size={16} color="#fbbf24" />
                Rescue Dispatch &amp; Incident Triage
              </h3>
              <p className="panel-subtitle">
                Assign NGO rescue squads and update live response status
              </p>
            </div>
            <span className="badge badge-amber mono">{openIncidents} active</span>
          </div>

          <div className="ops-list">
            {incidents.map((inc) => {
              const sevClass =
                inc.severity === "HIGH"
                  ? "badge-red"
                  : inc.severity === "MODERATE_HIGH"
                  ? "badge-amber"
                  : "badge-emerald";
              const teamValue =
                teamDrafts[inc.id] !== undefined ? teamDrafts[inc.id] : inc.assigned_team;
              return (
                <div className="ops-item" key={inc.id}>
                  <div className="ops-item-top">
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className="mono badge badge-indigo">{inc.id}</span>
                      <span className={`badge ${sevClass}`}>{inc.severity.replace("_", "-")}</span>
                      <span className="badge badge-cyan mono">{inc.status}</span>
                    </div>
                    <span className="mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                      <Users size={11} style={{ verticalAlign: "middle", marginRight: 3 }} />
                      {inc.people_affected} affected
                    </span>
                  </div>

                  <div style={{ fontWeight: 600, fontSize: "0.86rem", marginTop: 6 }}>{inc.title}</div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", marginTop: 2 }}>
                    Location: {inc.location} · Reporter: {inc.reporter_name}
                  </div>
                  {inc.notes && (
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 4 }}>
                      {inc.notes}
                    </div>
                  )}

                  <div className="ops-actions-row">
                    <input
                      type="text"
                      className="input-ctrl"
                      value={teamValue}
                      placeholder="Assign squad / NGO team"
                      onChange={(e) =>
                        setTeamDrafts((prev) => ({ ...prev, [inc.id]: e.target.value }))
                      }
                    />
                    <select
                      className="input-ctrl"
                      value={inc.status}
                      onChange={(e) =>
                        onUpdateIncident(inc.id, {
                          status: e.target.value,
                          assigned_team: teamValue,
                        })
                      }
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: "7px 10px", fontSize: "0.75rem", whiteSpace: "nowrap" }}
                      onClick={() =>
                        onUpdateIncident(inc.id, {
                          assigned_team: teamValue,
                          status: inc.status === "OPEN" ? "DISPATCHED" : inc.status,
                        })
                      }
                    >
                      Save / Dispatch
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Official Alerts Broadcaster & Feed */}
        <section className="panel animate-in delay-2">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                <Bell size={16} color="#ef4444" />
                Hazard Alert Broadcast
              </h3>
              <p className="panel-subtitle">
                {role === "admin"
                  ? "Publish official warnings to NGOs & Citizens"
                  : "Issue field advisories to local residents & responders"}
              </p>
            </div>
          </div>

          <form onSubmit={handleBroadcast} className="ops-form">
            <div className="ops-form-grid">
              <input
                type="text"
                className="input-ctrl"
                placeholder="Sector / Highway / District"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                required
              />
              <select
                className="input-ctrl"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
              >
                <option value="HIGH">HIGH — Critical Hazard</option>
                <option value="MODERATE_HIGH">MODERATE-HIGH — Advisory</option>
                <option value="LOW">LOW — All Clear</option>
              </select>
            </div>
            <textarea
              className="input-ctrl"
              rows="2"
              placeholder="Write clear evacuation, road closure, or safety instruction..."
              value={alertMsg}
              onChange={(e) => setAlertMsg(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary" disabled={sendingAlert}>
              <Radio size={15} />
              {sendingAlert ? "Broadcasting..." : "Broadcast Alert Now"}
            </button>
          </form>

          <div className="ops-list" style={{ marginTop: 14, maxHeight: 280, overflowY: "auto" }}>
            {alerts.map((a) => (
              <div className="ops-item" key={a.id}>
                <div className="ops-item-top">
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <span
                      className={`badge ${
                        a.severity === "HIGH"
                          ? "badge-red"
                          : a.severity === "MODERATE_HIGH"
                          ? "badge-amber"
                          : "badge-emerald"
                      }`}
                    >
                      {a.severity === "HIGH" ? (
                        <ShieldAlert size={11} />
                      ) : a.severity === "MODERATE_HIGH" ? (
                        <AlertTriangle size={11} />
                      ) : (
                        <CheckCircle2 size={11} />
                      )}
                      {a.severity.replace("_", "-")}
                    </span>
                    <strong style={{ fontSize: "0.82rem" }}>{a.sector}</strong>
                  </div>
                  {role === "admin" && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Dismiss Alert (Admin only)"
                      onClick={() => onDeleteAlert(a.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: 5 }}>
                  {a.message}
                </div>
                <div className="mono" style={{ fontSize: "0.69rem", color: "var(--text-muted)", marginTop: 5 }}>
                  By {a.issued_by} · Risk {(a.risk_score * 100).toFixed(0)}%
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* NGO Rescue Units & Shelters Directory */}
      <section className="panel animate-in delay-3">
        <div className="panel-header" style={{ flexWrap: "wrap" }}>
          <div>
            <h3 className="panel-title">
              <Users size={16} color="#34d399" />
              NGO Rescue Teams, Relief Camps &amp; Logistics
            </h3>
            <p className="panel-subtitle">
              Manage active field capacity and toggle live availability for citizens
            </p>
          </div>
        </div>

        <form onSubmit={handleAddResource} className="ops-resource-form">
          <input
            type="text"
            className="input-ctrl"
            placeholder="NGO / Unit Name"
            value={resOrg}
            onChange={(e) => setResOrg(e.target.value)}
            required
          />
          <select
            className="input-ctrl"
            value={resType}
            onChange={(e) => setResType(e.target.value)}
          >
            <option value="Rescue Squad">Rescue Squad</option>
            <option value="Emergency Shelter">Emergency Shelter</option>
            <option value="Medical & Evacuation">Medical &amp; Evacuation</option>
            <option value="Food & Water Supply">Food &amp; Water Supply</option>
          </select>
          <input
            type="text"
            className="input-ctrl"
            placeholder="Location / Hub"
            value={resLocation}
            onChange={(e) => setResLocation(e.target.value)}
            required
          />
          <input
            type="text"
            className="input-ctrl"
            placeholder="Capacity (e.g. 120 beds / 15 crew)"
            value={resCapacity}
            onChange={(e) => setResCapacity(e.target.value)}
            required
          />
          <input
            type="text"
            className="input-ctrl"
            placeholder="Helpline Phone"
            value={resContact}
            onChange={(e) => setResContact(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary" disabled={addingRes}>
            <Plus size={14} /> Add Unit
          </button>
        </form>

        <div className="resource-grid" style={{ marginTop: 14 }}>
          {resources.map((r) => (
            <div className="resource-card" key={r.id}>
              <div className="ops-item-top">
                <span className="badge badge-indigo">{r.type}</span>
                <button
                  type="button"
                  className={`badge ${r.available ? "badge-emerald" : "badge-amber"}`}
                  style={{ cursor: "pointer", border: "1px solid currentColor" }}
                  onClick={() => onToggleResource(r.id, !r.available)}
                >
                  {r.available ? "READY / OPEN" : "DEPLOYED / FULL"}
                </button>
              </div>
              <div style={{ fontWeight: 600, fontSize: "0.86rem", marginTop: 8 }}>{r.org}</div>
              <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", marginTop: 3 }}>
                {r.location}
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-primary)", marginTop: 6 }}>
                {r.capacity}
              </div>
              <div className="mono" style={{ fontSize: "0.72rem", color: "#22d3ee", marginTop: 6 }}>
                Helpline: {r.contact}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
