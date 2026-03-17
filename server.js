// ═══════════════════════════════════════════════════════════
//  FILE: backend/server.js
//  MediConnect — Express REST API entry point
// ═══════════════════════════════════════════════════════════

require("dotenv").config();
const express = require("express");
const cors    = require("cors");

// Routes
const authRouter         = require("./routes/auth");
const doctorsRouter      = require("./routes/doctors");
const appointmentsRouter = require("./routes/appointments");
const patientsRouter     = require("./routes/patients");
const adminRouter        = require("./routes/admin");
const { prescriptionRouter, medicineRouter } = require("./routes/prescriptions");

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ───────────────────────────────────────────────
app.use(cors({ origin: "http://localhost:3000", credentials: true }));
app.use(express.json());

// ── Routes ───────────────────────────────────────────────────
app.use("/api/auth",          authRouter);
app.use("/api/doctors",       doctorsRouter);
app.use("/api/appointments",  appointmentsRouter);
app.use("/api/patients",      patientsRouter);
app.use("/api/prescriptions", prescriptionRouter);
app.use("/api/medicines",     medicineRouter);
app.use("/api/admin",         adminRouter);

// ── Health check ─────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    message: "🏥 MediConnect API is running!",
    version: "1.0.0",
    endpoints: [
      "POST /api/auth/register",
      "POST /api/auth/login",
      "GET  /api/doctors",
      "GET  /api/appointments",
      "POST /api/appointments",
      "GET  /api/prescriptions",
      "GET  /api/medicines",
      "GET  /api/admin/stats",
    ]
  });
});

// ── 404 handler ──────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.path} not found.` });
});

// ── Global error handler ─────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ message: "Internal server error." });
});

// ── Start server ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🏥 MediConnect API running on http://localhost:${PORT}`);
  console.log(`📋 Health check: http://localhost:${PORT}/\n`);
});
