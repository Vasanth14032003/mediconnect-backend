// ── FILE: backend/routes/patients.js ────────────────────────

const express = require("express");
const db      = require("../config/db");
const { protect, allowRoles } = require("../middleware/auth");

const router = express.Router();

// ── GET /api/patients/profile ────────────────────────────────
router.get("/profile", protect, allowRoles("PATIENT"), async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.location,
             p.dob, p.gender, p.blood_group, p.allergies,
             p.medical_history, p.emergency_contact
      FROM users u
      LEFT JOIN patients p ON u.id = p.user_id
      WHERE u.id = ?
    `, [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Profile not found." });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── PUT /api/patients/profile ────────────────────────────────
router.put("/profile", protect, allowRoles("PATIENT"), async (req, res) => {
  try {
    const { phone, location, dob, gender, blood_group, allergies, medical_history, emergency_contact } = req.body;

    await db.query("UPDATE users SET phone=?, location=? WHERE id=?", [phone, location, req.user.id]);
    await db.query(
      `UPDATE patients SET dob=?, gender=?, blood_group=?, allergies=?, medical_history=?, emergency_contact=?
       WHERE user_id=?`,
      [dob, gender, blood_group, allergies, medical_history, emergency_contact, req.user.id]
    );
    res.json({ message: "Profile updated." });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/patients/health-records ────────────────────────
router.get("/health-records", protect, allowRoles("PATIENT", "DOCTOR", "ADMIN"), async (req, res) => {
  try {
    const patientId = req.user.role === "PATIENT" ? req.user.id : req.query.patient_id;
    if (!patientId) return res.status(400).json({ message: "Patient ID required." });

    const [rows] = await db.query(
      "SELECT * FROM health_records WHERE patient_id=? ORDER BY recorded_at DESC",
      [patientId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── POST /api/patients/health-records ───────────────────────
router.post("/health-records", protect, allowRoles("PATIENT", "DOCTOR"), async (req, res) => {
  try {
    const { type, value, unit, notes } = req.body;
    const patientId = req.user.role === "PATIENT" ? req.user.id : req.body.patient_id;

    const [result] = await db.query(
      "INSERT INTO health_records (patient_id, type, value, unit, notes) VALUES (?,?,?,?,?)",
      [patientId, type, value, unit || "", notes || ""]
    );
    res.status(201).json({ message: "Health record added.", id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/patients/stats ──────────────────────────────────
router.get("/stats", protect, allowRoles("PATIENT"), async (req, res) => {
  try {
    const id = req.user.id;
    const [total]   = await db.query("SELECT COUNT(*) as c FROM appointments WHERE patient_id=?", [id]);
    const [pending] = await db.query("SELECT COUNT(*) as c FROM appointments WHERE patient_id=? AND status='PENDING'", [id]);
    const [rx]      = await db.query("SELECT COUNT(*) as c FROM prescriptions WHERE patient_id=?", [id]);
    const [records] = await db.query("SELECT COUNT(*) as c FROM health_records WHERE patient_id=?", [id]);

    res.json({
      totalAppointments:   total[0].c,
      pendingAppointments: pending[0].c,
      prescriptions:       rx[0].c,
      healthRecords:       records[0].c,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports = router;
