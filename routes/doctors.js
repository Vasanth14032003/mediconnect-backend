// ── FILE: backend/routes/doctors.js ─────────────────────────
// GET  /api/doctors          — list all doctors (public)
// GET  /api/doctors/:id      — doctor profile
// PUT  /api/doctors/profile  — update own profile (doctor only)

const express = require("express");
const db      = require("../config/db");
const { protect, allowRoles } = require("../middleware/auth");

const router = express.Router();

// ── GET /api/doctors ─────────────────────────────────────────
// Public — patients use this to browse and book
router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.location,
             d.specialization, d.qualification, d.experience,
             d.fee, d.available_days, d.slot_duration
      FROM users u
      JOIN doctors d ON u.id = d.user_id
      WHERE u.role = 'DOCTOR'
      ORDER BY d.experience DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/doctors/:id ─────────────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.location,
             d.specialization, d.qualification, d.experience,
             d.fee, d.available_days, d.slot_duration
      FROM users u
      JOIN doctors d ON u.id = d.user_id
      WHERE u.id = ?
    `, [req.params.id]);

    if (rows.length === 0) return res.status(404).json({ message: "Doctor not found." });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── PUT /api/doctors/profile ─────────────────────────────────
// Doctor updates their own profile
router.put("/profile", protect, allowRoles("DOCTOR"), async (req, res) => {
  try {
    const { specialization, qualification, experience, fee, available_days, slot_duration, phone, location } = req.body;

    await db.query(
      `UPDATE doctors SET specialization=?, qualification=?, experience=?, fee=?, available_days=?, slot_duration=?
       WHERE user_id=?`,
      [specialization, qualification, experience, fee, available_days, slot_duration, req.user.id]
    );

    await db.query(
      "UPDATE users SET phone=?, location=? WHERE id=?",
      [phone, location, req.user.id]
    );

    res.json({ message: "Profile updated successfully." });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/doctors/stats/me ────────────────────────────────
// Doctor's own dashboard stats
router.get("/stats/me", protect, allowRoles("DOCTOR"), async (req, res) => {
  try {
    const [total]     = await db.query("SELECT COUNT(*) as count FROM appointments WHERE doctor_id=?", [req.user.id]);
    const [today]     = await db.query("SELECT COUNT(*) as count FROM appointments WHERE doctor_id=? AND date=CURDATE()", [req.user.id]);
    const [pending]   = await db.query("SELECT COUNT(*) as count FROM appointments WHERE doctor_id=? AND status='PENDING'", [req.user.id]);
    const [completed] = await db.query("SELECT COUNT(*) as count FROM appointments WHERE doctor_id=? AND status='COMPLETED'", [req.user.id]);

    res.json({
      total:     total[0].count,
      today:     today[0].count,
      pending:   pending[0].count,
      completed: completed[0].count,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports = router;
