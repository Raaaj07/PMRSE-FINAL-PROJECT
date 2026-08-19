require("dotenv").config({ path: require("path").resolve(__dirname, ".env") });

const dns = require("node:dns");
const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");

// Fixes the local DNS/SRV failure with MongoDB Atlas.
// Set DNS_SERVERS in .env only when needed.
if (process.env.DNS_SERVERS) {
  dns.setServers(
    process.env.DNS_SERVERS.split(",").map((server) => server.trim())
  );
}

const requiredVariables = ["MONGODB_URI", "CLIENT_ORIGIN"];

for (const variable of requiredVariables) {
  if (!process.env[variable]) {
    throw new Error(`${variable} is required in the env configuration`);
  }
}

const app = express();
const server = http.createServer(app);

// Dynamic CORS configuration supporting multiple client origins
// Trailing slashes are stripped so an env var set as
// "https://example.com/" still matches an Origin header of
// "https://example.com" — a very easy mistake to make when pasting a URL
// from the browser address bar into a dashboard.
const normalizeOrigin = (o) => o.trim().replace(/\/+$/, "");

const allowedOrigins = process.env.CLIENT_ORIGIN
  .split(",")
  .map(normalizeOrigin);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5000,
  message: { error: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ extended: true, limit: "100mb" }));

// Health Endpoints
// (No handler for GET "/" here on purpose — once the frontend build exists,
// "/" is served by the static-file block further down. Registering a JSON
// handler for "/" above the static middleware would always win and hide the
// frontend, since Express matches routes in registration order.)
app.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "P-MRSE API",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

// Configure Socket.IO Server with dynamic CORS origins
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

io.on("connection", (socket) => {
  const userId = socket.handshake.query.userId;
  if (userId) {
    socket.join(userId);
    console.log(`🔌 Socket connected & joined room: ${userId}`);
  }
  socket.on("disconnect", () => {
    // console.log(`🔌 Socket disconnected: ${userId}`);
  });
});

// Inject Socket.IO into express requests
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/upload", require("./routes/upload"));
app.use("/api/search", require("./routes/search"));
app.use("/api/share", require("./routes/share"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/notify", require("./routes/notify"));

// ─── Serve the built frontend (single-deployment mode) ──────────────────────
// If pmrse-frontend/dist exists (i.e. it was built as part of this deploy),
// serve it as static files and fall back to index.html for any non-API,
// non-file route so React Router's client-side routing works on refresh/
// direct links (e.g. /shared, /owner). If the frontend is deployed
// separately, this directory simply won't exist and these lines are skipped.
const path = require("path");
const fs = require("fs");
const frontendDist = path.join(__dirname, "..", "pmrse-frontend", "dist");

if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));

  app.get(/^(?!\/api|\/health).*/, (_req, res) => {
    res.sendFile(path.join(frontendDist, "index.html"));
  });

  console.log("🖥️  Serving frontend static build from", frontendDist);
} else {
  console.log("ℹ️  No frontend build found at", frontendDist, "— running API-only.");
  // No frontend build present (e.g. backend deployed standalone) — give "/"
  // a friendly JSON response instead of a bare 404.
  app.get("/", (_req, res) => {
    res.status(200).json({ message: "P-MRSE API is running" });
  });
}

// Global error handler
app.use((err, req, res, next) => {
  console.error("Global error:", err);
  res.status(err.status || 500).json({
    error: err.message || "Internal server error",
  });
});

async function startServer() {
  try {
    // Reuse DB connection logic with seed logic from db.js
    const connectDB = require("./db");
    await connectDB();

    const port = Number(process.env.PORT) || 5000;
    server.listen(port, "0.0.0.0", () => {
      console.log(`🚀 P-MRSE API running on port ${port}`);
    });
  } catch (error) {
    console.error("❌ Startup error:", error.message);
    process.exit(1);
  }
}

startServer();