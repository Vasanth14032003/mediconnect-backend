// ── FILE: backend/routes/admin.js ───────────────────────────

const express = require("express");
const db      = require("../config/db");
const { protect, allowRoles } = require("../middleware/auth");

const router = express.Router();

// All admin routes require ADMIN role
router.use(protect, allowRoles("ADMIN"));

// ── GET /api/admin/stats ─────────────────────────────────────
router.get("/stats", async (req, res) => {
  try {
    const [[users]]        = await db.query("SELECT COUNT(*) as c FROM users");
    const [[doctors]]      = await db.query("SELECT COUNT(*) as c FROM users WHERE role='DOCTOR'");
    const [[patients]]     = await db.query("SELECT COUNT(*) as c FROM users WHERE role='PATIENT'");
    const [[appointments]] = await db.query("SELECT COUNT(*) as c FROM appointments");
    const [[pending]]      = await db.query("SELECT COUNT(*) as c FROM appointments WHERE status='PENDING'");
    const [[prescriptions]]= await db.query("SELECT COUNT(*) as c FROM prescriptions");
    const [[medicines]]    = await db.query("SELECT COUNT(*) as c FROM medicines");
    const [[lowStock]]     = await db.query("SELECT COUNT(*) as c FROM medicines WHERE stock < 50");

    res.json({
      totalUsers:      users.c,
      totalDoctors:    doctors.c,
      totalPatients:   patients.c,
      totalAppointments: appointments.c,
      pendingAppointments: pending.c,
      totalPrescriptions: prescriptions.c,
      totalMedicines:  medicines.c,
      lowStockAlert:   lowStock.c,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/admin/users ─────────────────────────────────────
router.get("/users", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name, email, role, phone, location, created_at FROM users ORDER BY created_at DESC"
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── DELETE /api/admin/users/:id ──────────────────────────────
router.delete("/users/:id", async (req, res) => {
  try {
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ message: "You cannot delete your own account." });
    }
    await db.query("DELETE FROM users WHERE id=?", [req.params.id]);
    res.json({ message: "User deleted." });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/admin/appointments/monthly ──────────────────────
// Chart data — appointments grouped by month
router.get("/appointments/monthly", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT DATE_FORMAT(date, '%Y-%m') AS month, COUNT(*) AS count
      FROM appointments
      GROUP BY month
      ORDER BY month ASC
      LIMIT 12
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports = router;
