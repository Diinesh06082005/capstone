const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");
const readline = require("readline");

const ROOT_DIR = path.resolve(__dirname, "..");
const DEMO_DIR = path.join(ROOT_DIR, "demo_test_samples");
const LOG_PATH = path.join(ROOT_DIR, "live_feedback_log.csv");
const OPS_STORE_PATH = path.join(__dirname, "ops_store.json");
const CLIENT_DIST = path.join(ROOT_DIR, "client", "dist");
const PORT = Number(process.env.PORT || 5000);
const STARTED_AT = Date.now();

const ROLES = {
  admin: {
    id: "admin",
    name: "Command Admin",
    badge: "ADMIN",
    title: "Geohazard Command & ML Operations",
    description:
      "Full control over tri-modal Keras models, continual-learning retraining, alert broadcasts, and incident triage.",
    defaultUser: { name: "Dr. A. Sharma (NDMA Command)", org: "State Disaster Control Room" },
    permissions: [
      "tri_modal_inference",
      "batch_sweep",
      "continual_learning",
      "model_inspector",
      "broadcast_alerts",
      "dispatch_rescue",
      "manage_resources",
      "report_incident",
    ],
  },
  ngo_rescue: {
    id: "ngo_rescue",
    name: "NGOs & Rescue Team",
    badge: "NGO / RESCUE",
    title: "Field Rescue & Relief Operations",
    description:
      "Coordinate emergency deployments, verify terrain anomalies, update SOS incident statuses, and manage shelter resources.",
    defaultUser: { name: "NE Rapid Relief Corps", org: "NDRF / Himalayan Aid NGO" },
    permissions: [
      "tri_modal_inference",
      "batch_sweep",
      "broadcast_alerts",
      "dispatch_rescue",
      "manage_resources",
      "report_incident",
    ],
  },
  people: {
    id: "people",
    name: "People / Citizens",
    badge: "PUBLIC",
    title: "Community Safety & Early Warning",
    description:
      "Check local landslide safety status, view official alerts and shelters, and submit emergency SOS or slope crack reports.",
    defaultUser: { name: "Local Resident", org: "North-East Community Portal" },
    permissions: ["tri_modal_inference", "report_incident", "view_alerts", "view_resources"],
  },
};

const PRESETS = [
  {
    id: "dry_slope",
    name: "Dry Slope (Low Trigger)",
    region: "Shillong Plateau · Dry Season",
    severity: "low",
    rain_mm: 12,
    slope_deg: 14,
    sat_pct: 25,
    description: "Minimal 24h precipitation, gentle gradient, low pore-water pressure.",
  },
  {
    id: "custom",
    name: "Custom Input",
    region: "Meghalaya Foothill Baseline",
    severity: "moderate",
    rain_mm: 110,
    slope_deg: 30,
    sat_pct: 65,
    description: "Balanced mid-monsoon rainfall with moderate terrain gradient.",
  },
  {
    id: "monsoon_cloudburst",
    name: "Monsoon Cloudburst & Steep Slope (High Trigger)",
    region: "Sikkim / Arunachal Steep Corridor",
    severity: "high",
    rain_mm: 195,
    slope_deg: 38,
    sat_pct: 86,
    description: "Extreme 24h cloudburst event on saturated steep escarpment.",
  },
  {
    id: "saturated_valley",
    name: "Persistent Monsoon Saturation",
    region: "Kohima — Nagaland Ridge",
    severity: "high",
    rain_mm: 245,
    slope_deg: 44,
    sat_pct: 94,
    description: "Multi-day monsoon saturation with acute slope instability.",
  },
];

const DEFAULT_OPS_STORE = {
  alerts: [
    {
      id: "ALT-101",
      sector: "NH-10 Corridor · Gangtok–Rangpo",
      severity: "HIGH",
      risk_score: 0.84,
      message: "Heavy monsoon cloudburst & elevated autoencoder terrain anomaly detected. Avoid valley road travel.",
      issued_by: "Command Admin",
      issued_role: "admin",
      created_at: "2026-12-10T13:20:00.000Z",
    },
    {
      id: "ALT-102",
      sector: "Cherrapunji Escarpment · East Khasi Hills",
      severity: "MODERATE_HIGH",
      risk_score: 0.52,
      message: "Soil saturation above 65%. Field NGOs advised to keep drainage teams on standby.",
      issued_by: "NE Rapid Relief Corps",
      issued_role: "ngo_rescue",
      created_at: "2026-12-10T14:05:00.000Z",
    },
  ],
  incidents: [
    {
      id: "INC-201",
      title: "Surface tension cracks near hillside retaining wall",
      location: "Mawlynnong Feeder Road, Meghalaya",
      reporter_name: "R. Khongwir",
      reporter_role: "people",
      severity: "HIGH",
      people_affected: 18,
      status: "DISPATCHED",
      assigned_team: "Alpha Rescue Squad (NE Relief NGO)",
      notes: "2-meter crack widening after morning rain.",
      created_at: "2026-12-10T13:45:00.000Z",
      updated_at: "2026-12-10T14:10:00.000Z",
    },
    {
      id: "INC-202",
      title: "Mudflow debris partially blocking culvert",
      location: "Tawang Approach Km 14, Arunachal Pradesh",
      reporter_name: "L. Dorjee",
      reporter_role: "people",
      severity: "MODERATE_HIGH",
      people_affected: 6,
      status: "OPEN",
      assigned_team: "Unassigned",
      notes: "Traffic moving single-lane; needs earthmover clearance.",
      created_at: "2026-12-10T14:30:00.000Z",
      updated_at: "2026-12-10T14:30:00.000Z",
    },
  ],
  resources: [
    {
      id: "RES-301",
      org: "Himalayan Rapid Aid NGO",
      type: "Rescue Squad",
      location: "Gangtok Sector Hub",
      capacity: "24 personnel · 2 JCBs · Drone unit",
      available: true,
      contact: "+91-1070-2211",
      updated_at: "2026-12-10T12:00:00.000Z",
    },
    {
      id: "RES-302",
      org: "Khasi Hills Community Shelter",
      type: "Emergency Shelter",
      location: "Sohra High School Relief Camp",
      capacity: "140 / 200 beds open · Food & First Aid",
      available: true,
      contact: "+91-1077-4490",
      updated_at: "2026-12-10T12:30:00.000Z",
    },
    {
      id: "RES-303",
      org: "North-East MedRelief Trust",
      type: "Medical & Evacuation",
      location: "Kohima Ridge Base",
      capacity: "4 Ambulances · Trauma & Oxygen kits",
      available: true,
      contact: "+91-108-8820",
      updated_at: "2026-12-10T13:00:00.000Z",
    },
  ],
};

function readOpsStore() {
  if (!fs.existsSync(OPS_STORE_PATH)) {
    fs.writeFileSync(OPS_STORE_PATH, JSON.stringify(DEFAULT_OPS_STORE, null, 2));
    return JSON.parse(JSON.stringify(DEFAULT_OPS_STORE));
  }
  try {
    return JSON.parse(fs.readFileSync(OPS_STORE_PATH, "utf8"));
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_OPS_STORE));
  }
}

function writeOpsStore(store) {
  fs.writeFileSync(OPS_STORE_PATH, JSON.stringify(store, null, 2));
}

// In-memory session tokens mapped to roles
const sessions = new Map();

function extractRole(req) {
  const auth = req.headers.authorization || "";
  if (auth.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    const sess = sessions.get(token);
    if (sess && ROLES[sess.role]) {
      return sess.role;
    }
  }
  const headerRole = String(req.headers["x-user-role"] || "").toLowerCase();
  if (ROLES[headerRole]) {
    return headerRole;
  }
  return "admin";
}

function requireRole(...allowed) {
  return (req, res, next) => {
    const role = extractRole(req);
    if (!allowed.includes(role)) {
      return res.status(403).json({
        error: `Access denied for role '${role}'. Required: ${allowed.join(" or ")}.`,
        role,
        required: allowed,
      });
    }
    req.userRole = role;
    return next();
  };
}

// function resolvePythonExecutable() {
//   const candidates = [
//     path.join(ROOT_DIR, ".venv", "Scripts", "python.exe"),
//     path.join(ROOT_DIR, ".venv", "bin", "python"),
//     "python",
//   ];
//   for (const candidate of candidates) {
//     if (candidate === "python" || fs.existsSync(candidate)) {
//       return candidate;
//     }
//   }
//   return "python";
// }


function resolvePythonExecutable() {
  const candidates = [
    path.join(ROOT_DIR, ".venv", "Scripts", "python.exe"),
    path.join(ROOT_DIR, ".venv", "bin", "python"),
    path.join(ROOT_DIR, "venv", "Scripts", "python.exe"),
    path.join(ROOT_DIR, "venv", "bin", "python"),
    "python",
  ];

  for (const candidate of candidates) {
    if (candidate === "python" || fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return "python";
}


class MlWorkerClient {
  constructor() {
    this.proc = null;
    this.ready = false;
    this.initError = null;
    this.initData = null;
    this.seq = 0;
    this.pending = new Map();
    this.readyPromise = null;
  }

  start() {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve, reject) => {
      const pyBin = resolvePythonExecutable();
      const workerScript = path.join(__dirname, "ml_worker.py");
      console.log(`[ML Worker] Launching ${pyBin} ${workerScript}`);

      this.proc = spawn(pyBin, [workerScript], {
        cwd: ROOT_DIR,
        stdio: ["pipe", "pipe", "pipe"],
      });

      const rl = readline.createInterface({ input: this.proc.stdout });

      rl.on("line", (line) => {
        if (!line.trim()) return;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch (err) {
          console.error("[ML Worker] Non-JSON stdout:", line);
          return;
        }

        if (msg.id === "__init__") {
          if (msg.ok) {
            this.ready = true;
            this.initError = null;
            this.initData = msg.data;
            console.log(
              `[ML Worker] Ready in ${msg.data.load_time_ms}ms (TF ${msg.data.tf_version})`
            );
            resolve(msg.data);
          } else {
            this.initError = msg.error;
            reject(new Error(msg.error));
          }
          return;
        }

        const handler = this.pending.get(msg.id);
        if (handler) {
          this.pending.delete(msg.id);
          if (msg.ok) handler.resolve(msg.data);
          else handler.reject(new Error(msg.error || "ML worker error"));
        }
      });

      this.proc.stderr.on("data", (chunk) => {
        const text = chunk.toString().trim();
        if (text) console.log(`[ML Worker stderr] ${text}`);
      });

      this.proc.on("exit", (code, signal) => {
        console.error(`[ML Worker] Exited (code=${code}, signal=${signal})`);
        this.ready = false;
        for (const [, handler] of this.pending) {
          handler.reject(new Error("ML worker process exited unexpectedly"));
        }
        this.pending.clear();
        this.readyPromise = null;
        if (!this.initData) {
          reject(new Error(`ML worker exited before init (code=${code})`));
        }
      });
    });

    return this.readyPromise;
  }

  async call(action, payload = {}) {
    if (!this.ready) {
      await this.start();
    }
    return new Promise((resolve, reject) => {
      const id = `req_${++this.seq}`;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`ML worker timed out for action '${action}'`));
        }
      }, 60000);

      this.pending.set(id, {
        resolve: (data) => {
          clearTimeout(timer);
          resolve(data);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });

      this.proc.stdin.write(JSON.stringify({ id, action, payload }) + "\n");
    });
  }
}

const mlWorker = new MlWorkerClient();
const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json({ limit: "25mb" }));

function listDemoSamples() {
  if (!fs.existsSync(DEMO_DIR)) return [];
  const allowed = new Set([".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp"]);
  return fs
    .readdirSync(DEMO_DIR)
    .filter((f) => allowed.has(path.extname(f).toLowerCase()))
    .sort()
    .map((filename) => {
      const stats = fs.statSync(path.join(DEMO_DIR, filename));
      return {
        name: filename,
        size_bytes: stats.size,
        url: `/api/samples/${encodeURIComponent(filename)}`,
      };
    });
}

function validateTelemetry(body = {}) {
  const rain_mm = Number(body.rain_mm ?? 110);
  const slope_deg = Number(body.slope_deg ?? 30);
  const sat_pct = Number(body.sat_pct ?? 65);

  if (!Number.isFinite(rain_mm) || rain_mm < 0 || rain_mm > 300) {
    return { error: "rain_mm must be a number between 0 and 300" };
  }
  if (!Number.isFinite(slope_deg) || slope_deg < 0 || slope_deg > 60) {
    return { error: "slope_deg must be a number between 0 and 60" };
  }
  if (!Number.isFinite(sat_pct) || sat_pct < 0 || sat_pct > 100) {
    return { error: "sat_pct must be a number between 0 and 100" };
  }
  return { rain_mm, slope_deg, sat_pct };
}

// --- API Directory & Auth/Roles ---
app.get("/api", (_req, res) => {
  res.json({
    service: "TerraGuard-Landslide Role-Based Node.js API",
    version: "2.0.0",
    roles: Object.keys(ROLES),
    endpoints: [
      { method: "GET", path: "/api/roles", description: "Role definitions and permissions matrix" },
      { method: "POST", path: "/api/auth/login", description: "Issue role session token" },
      { method: "GET", path: "/api/health", description: "Server & ML worker readiness check" },
      { method: "GET", path: "/api/model-info", description: "Keras metadata, samples, presets, feedback log" },
      { method: "GET", path: "/api/models", description: "[ADMIN] Keras model layer architectures" },
      { method: "GET", path: "/api/presets", description: "Environmental telemetry scenario templates" },
      { method: "GET", path: "/api/samples", description: "List built-in unseen terrain sample tiles" },
      { method: "GET", path: "/api/samples/:name", description: "Serve a built-in sample tile image" },
      { method: "POST", path: "/api/predict", description: "Run tri-modal or tabular-only landslide risk inference" },
      { method: "POST", path: "/api/predict/batch", description: "[ADMIN/NGO] Batch evaluate scenarios or tiles" },
      { method: "GET", path: "/api/feedback", description: "Read continual-learning ground-truth log" },
      { method: "POST", path: "/api/feedback", description: "[ADMIN] Log verified reading & fine-tune tabular model" },
      { method: "GET", path: "/api/feedback/export", description: "[ADMIN] Download live_feedback_log.csv" },
      { method: "GET", path: "/api/alerts", description: "List official hazard alerts" },
      { method: "POST", path: "/api/alerts", description: "[ADMIN/NGO] Broadcast hazard alert" },
      { method: "DELETE", path: "/api/alerts/:id", description: "[ADMIN] Dismiss an alert" },
      { method: "GET", path: "/api/incidents", description: "List SOS & slope hazard reports" },
      { method: "POST", path: "/api/incidents", description: "Submit SOS / terrain hazard report" },
      { method: "PATCH", path: "/api/incidents/:id", description: "[ADMIN/NGO] Dispatch team or update incident status" },
      { method: "GET", path: "/api/resources", description: "List NGO rescue squads, shelters & helplines" },
      { method: "POST", path: "/api/resources", description: "[ADMIN/NGO] Register rescue unit or shelter resource" },
      { method: "PATCH", path: "/api/resources/:id", description: "[ADMIN/NGO] Toggle resource availability/capacity" },
    ],
  });
});

app.get("/api/roles", (_req, res) => {
  res.json({ roles: Object.values(ROLES) });
});

app.post("/api/auth/login", (req, res) => {
  const roleId = String(req.body?.role || "").toLowerCase();
  const roleDef = ROLES[roleId];
  if (!roleDef) {
    return res.status(400).json({ error: "Invalid role. Choose admin, ngo_rescue, or people." });
  }
  const token = crypto.randomBytes(20).toString("hex");
  const user = {
    name: req.body?.name?.trim() || roleDef.defaultUser.name,
    org: req.body?.org?.trim() || roleDef.defaultUser.org,
  };
  sessions.set(token, { role: roleId, user, created_at: Date.now() });
  return res.json({
    token,
    role: roleId,
    roleInfo: roleDef,
    user,
  });
});

app.get("/api/health", async (_req, res) => {
  try {
    if (!mlWorker.ready) {
      await mlWorker.start();
    }
    res.json({
      ok: true,
      ml_ready: mlWorker.ready,
      tf_version: mlWorker.initData?.tf_version || null,
      load_time_ms: mlWorker.initData?.load_time_ms || null,
      uptime_sec: Math.round((Date.now() - STARTED_AT) / 1000),
    });
  } catch (err) {
    res.status(503).json({ ok: false, ml_ready: false, error: err.message });
  }
});

app.get("/api/presets", (_req, res) => {
  res.json({ presets: PRESETS });
});

app.get("/api/samples", (_req, res) => {
  res.json({ samples: listDemoSamples() });
});

app.get("/api/samples/:name", (req, res) => {
  const safeName = path.basename(req.params.name);
  const target = path.join(DEMO_DIR, safeName);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return res.status(404).json({ error: "Sample not found" });
  }
  return res.sendFile(target);
});

app.get("/api/models", requireRole("admin"), async (_req, res) => {
  try {
    const info = await mlWorker.call("info");
    res.json({
      tf_version: info.tf_version,
      load_time_ms: info.load_time_ms,
      models: info.models,
      replay_buffer: info.replay_buffer,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/model-info", async (req, res) => {
  try {
    const role = extractRole(req);
    const info = await mlWorker.call("info");
    if (role !== "admin") {
      return res.json({
        status: info.status,
        tf_version: info.tf_version,
        load_time_ms: info.load_time_ms,
        feedback_count: info.feedback_count,
        samples: listDemoSamples(),
        presets: PRESETS,
      });
    }
    return res.json({ ...info, samples: listDemoSamples(), presets: PRESETS });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/predict", upload.single("image"), async (req, res) => {
  try {
    const telemetry = validateTelemetry(req.body);
    if (telemetry.error) {
      return res.status(400).json({ error: telemetry.error });
    }

    const sample_name = req.body.sample_name || null;
    let image_base64 = req.body.image_base64 || null;
    if (req.file && req.file.buffer) {
      image_base64 = req.file.buffer.toString("base64");
    }

    const result = await mlWorker.call("predict", {
      ...telemetry,
      sample_name,
      image_base64,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/predict/batch", requireRole("admin", "ngo_rescue"), async (req, res) => {
  try {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "items must be a non-empty array" });
    }
    const normalized = items.slice(0, 20).map((item) => {
      const telemetry = validateTelemetry(item);
      if (telemetry.error) {
        throw new Error(telemetry.error);
      }
      return {
        ...telemetry,
        label: item.label || item.sample_name || null,
        sample_name: item.sample_name || null,
      };
    });
    const batchResult = await mlWorker.call("batch_predict", { items: normalized });
    res.json(batchResult);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/feedback", async (_req, res) => {
  try {
    const history = await mlWorker.call("history");
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/feedback/export", requireRole("admin"), (_req, res) => {
  if (!fs.existsSync(LOG_PATH)) {
    return res.status(404).json({ error: "Feedback log file does not exist yet" });
  }
  return res.download(LOG_PATH, "live_feedback_log.csv");
});

app.post("/api/feedback", requireRole("admin"), async (req, res) => {
  try {
    const telemetry = validateTelemetry(req.body);
    if (telemetry.error) {
      return res.status(400).json({ error: telemetry.error });
    }
    const verified_label = Number(req.body.verified_label);
    if (![0, 1].includes(verified_label)) {
      return res.status(400).json({ error: "verified_label must be 0 or 1" });
    }

    const feedbackRes = await mlWorker.call("feedback", {
      ...telemetry,
      verified_label,
    });
    res.json(feedbackRes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Role-Based Operations Endpoints (Alerts, Incidents/SOS, NGO Resources) ---
app.get("/api/alerts", (_req, res) => {
  const store = readOpsStore();
  res.json({ alerts: store.alerts || [] });
});

app.post("/api/alerts", requireRole("admin", "ngo_rescue"), (req, res) => {
  const sector = String(req.body?.sector || "").trim();
  const message = String(req.body?.message || "").trim();
  const severity = String(req.body?.severity || "HIGH").toUpperCase();
  const risk_score = Number(req.body?.risk_score ?? 0.75);

  if (!sector || !message) {
    return res.status(400).json({ error: "sector and message are required" });
  }
  if (!["LOW", "MODERATE_HIGH", "HIGH"].includes(severity)) {
    return res.status(400).json({ error: "severity must be LOW, MODERATE_HIGH, or HIGH" });
  }

  const store = readOpsStore();
  const alert = {
    id: `ALT-${Math.floor(100 + Math.random() * 900)}`,
    sector,
    severity,
    risk_score: Number.isFinite(risk_score) ? Number(risk_score.toFixed(3)) : 0.75,
    message,
    issued_by: req.body?.issued_by || ROLES[req.userRole].defaultUser.name,
    issued_role: req.userRole,
    created_at: new Date().toISOString(),
  };
  store.alerts.unshift(alert);
  writeOpsStore(store);
  return res.status(201).json({ alert, alerts: store.alerts });
});

app.delete("/api/alerts/:id", requireRole("admin"), (req, res) => {
  const store = readOpsStore();
  const before = store.alerts.length;
  store.alerts = store.alerts.filter((a) => a.id !== req.params.id);
  if (store.alerts.length === before) {
    return res.status(404).json({ error: "Alert not found" });
  }
  writeOpsStore(store);
  return res.json({ deleted: req.params.id, alerts: store.alerts });
});

app.get("/api/incidents", (_req, res) => {
  const store = readOpsStore();
  res.json({ incidents: store.incidents || [] });
});

app.post("/api/incidents", (req, res) => {
  const role = extractRole(req);
  const title = String(req.body?.title || "").trim();
  const location = String(req.body?.location || "").trim();
  const severity = String(req.body?.severity || "HIGH").toUpperCase();
  const people_affected = Math.max(0, Number(req.body?.people_affected ?? 0) || 0);
  const notes = String(req.body?.notes || "").trim();
  const reporter_name = String(req.body?.reporter_name || ROLES[role].defaultUser.name).trim();

  if (!title || !location) {
    return res.status(400).json({ error: "title and location are required" });
  }
  if (!["LOW", "MODERATE_HIGH", "HIGH"].includes(severity)) {
    return res.status(400).json({ error: "severity must be LOW, MODERATE_HIGH, or HIGH" });
  }

  const now = new Date().toISOString();
  const store = readOpsStore();
  const incident = {
    id: `INC-${Math.floor(200 + Math.random() * 799)}`,
    title,
    location,
    reporter_name,
    reporter_role: role,
    severity,
    people_affected,
    status: "OPEN",
    assigned_team: "Unassigned",
    notes,
    created_at: now,
    updated_at: now,
  };
  store.incidents.unshift(incident);
  writeOpsStore(store);
  return res.status(201).json({ incident, incidents: store.incidents });
});

app.patch("/api/incidents/:id", requireRole("admin", "ngo_rescue"), (req, res) => {
  const store = readOpsStore();
  const idx = store.incidents.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: "Incident not found" });
  }

  const validStatuses = ["OPEN", "DISPATCHED", "ON_SITE", "EVACUATING", "RESOLVED"];
  if (req.body?.status && !validStatuses.includes(String(req.body.status).toUpperCase())) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${validStatuses.join(", ")}` });
  }

  const existing = store.incidents[idx];
  store.incidents[idx] = {
    ...existing,
    status: req.body?.status ? String(req.body.status).toUpperCase() : existing.status,
    assigned_team:
      req.body?.assigned_team !== undefined ? String(req.body.assigned_team) : existing.assigned_team,
    notes: req.body?.notes !== undefined ? String(req.body.notes) : existing.notes,
    updated_at: new Date().toISOString(),
  };
  writeOpsStore(store);
  return res.json({ incident: store.incidents[idx], incidents: store.incidents });
});

app.get("/api/resources", (_req, res) => {
  const store = readOpsStore();
  res.json({ resources: store.resources || [] });
});

app.post("/api/resources", requireRole("admin", "ngo_rescue"), (req, res) => {
  const org = String(req.body?.org || "").trim();
  const type = String(req.body?.type || "Rescue Squad").trim();
  const location = String(req.body?.location || "").trim();
  const capacity = String(req.body?.capacity || "").trim();
  const contact = String(req.body?.contact || "").trim();

  if (!org || !location || !capacity) {
    return res.status(400).json({ error: "org, location, and capacity are required" });
  }

  const store = readOpsStore();
  const resource = {
    id: `RES-${Math.floor(300 + Math.random() * 699)}`,
    org,
    type,
    location,
    capacity,
    available: req.body?.available !== false,
    contact: contact || "+91-1070-0000",
    updated_at: new Date().toISOString(),
  };
  store.resources.unshift(resource);
  writeOpsStore(store);
  return res.status(201).json({ resource, resources: store.resources });
});

app.patch("/api/resources/:id", requireRole("admin", "ngo_rescue"), (req, res) => {
  const store = readOpsStore();
  const idx = store.resources.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: "Resource not found" });
  }
  const existing = store.resources[idx];
  store.resources[idx] = {
    ...existing,
    available:
      typeof req.body?.available === "boolean" ? req.body.available : !existing.available,
    capacity: req.body?.capacity !== undefined ? String(req.body.capacity) : existing.capacity,
    updated_at: new Date().toISOString(),
  };
  writeOpsStore(store);
  return res.json({ resource: store.resources[idx], resources: store.resources });
});

// Return JSON 404 for unknown /api routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found" });
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`[TerraGuard API] Listening on http://localhost:${PORT}`);
  mlWorker.start().catch((err) => {
    console.error("[ML Worker] Failed initial warmup:", err.message);
  });
});

function shutdownWorker() {
  if (mlWorker.proc && !mlWorker.proc.killed) {
    mlWorker.proc.kill();
  }
}

process.on("exit", shutdownWorker);
process.on("SIGINT", () => {
  shutdownWorker();
  process.exit(0);
});
process.on("SIGTERM", () => {
  shutdownWorker();
  process.exit(0);
});
