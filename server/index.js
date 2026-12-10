const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const readline = require("readline");

const ROOT_DIR = path.resolve(__dirname, "..");
const DEMO_DIR = path.join(ROOT_DIR, "demo_test_samples");
const LOG_PATH = path.join(ROOT_DIR, "live_feedback_log.csv");
const CLIENT_DIST = path.join(ROOT_DIR, "client", "dist");
const PORT = Number(process.env.PORT || 5000);
const STARTED_AT = Date.now();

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

function resolvePythonExecutable() {
  const candidates = [
    path.join(ROOT_DIR, ".venv", "Scripts", "python.exe"),
    path.join(ROOT_DIR, ".venv", "bin", "python"),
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

app.get("/api", (_req, res) => {
  res.json({
    service: "TerraGuard-Landslide Node.js API",
    version: "1.0.0",
    endpoints: [
      { method: "GET", path: "/api/health", description: "Server & ML worker readiness check" },
      { method: "GET", path: "/api/model-info", description: "Full Keras model metadata, samples, presets, and feedback log" },
      { method: "GET", path: "/api/models", description: "Pre-installed Keras model layer architectures and parameter counts" },
      { method: "GET", path: "/api/presets", description: "Environmental telemetry scenario templates" },
      { method: "GET", path: "/api/samples", description: "List built-in unseen terrain sample tiles" },
      { method: "GET", path: "/api/samples/:name", description: "Fetch a specific built-in sample tile image" },
      { method: "POST", path: "/api/predict", description: "Run tri-modal or tabular-only landslide risk inference + XAI maps" },
      { method: "POST", path: "/api/predict/batch", description: "Evaluate multiple scenarios or sample tiles in one batch" },
      { method: "GET", path: "/api/feedback", description: "Read continual-learning ground-truth log and replay buffer stats" },
      { method: "POST", path: "/api/feedback", description: "Log verified reading and fine-tune tabular_model.keras" },
      { method: "GET", path: "/api/feedback/export", description: "Download live_feedback_log.csv" },
    ],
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

app.get("/api/models", async (_req, res) => {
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

app.get("/api/model-info", async (_req, res) => {
  try {
    const info = await mlWorker.call("info");
    res.json({ ...info, samples: listDemoSamples(), presets: PRESETS });
  } catch (err) {
    res.status(500).json({ error: err.message });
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

app.post("/api/predict/batch", async (req, res) => {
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

app.get("/api/feedback/export", (_req, res) => {
  if (!fs.existsSync(LOG_PATH)) {
    return res.status(404).json({ error: "Feedback log file does not exist yet" });
  }
  return res.download(LOG_PATH, "live_feedback_log.csv");
});

app.post("/api/feedback", async (req, res) => {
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
