// ── FILE: backend/routes/appointments.js ────────────────────
// GET  /api/appointments          — list (filtered by role)
// POST /api/appointments          — book new appointment
// PUT  /api/appointments/:id      — update status
// DELETE /api/appointments/:id   — cancel

const express = require("express");
const db      = require("../config/db");
const { protect, allowRoles } = require("../middleware/auth");

const router = express.Router();

// ── GET /api/appointments ────────────────────────────────────
// Returns appointments based on who is logged in:
//   PATIENT  → their own appointments
//   DOCTOR   → appointments assigned to them
//   ADMIN    → all appointments
router.get("/", protect, async (req, res) => {
  try {
    let query, params;

    if (req.user.role === "PATIENT") {
      query = `
        SELECT a.*, u.name AS doctor_name, d.specialization
        FROM appointments a
        JOIN users u ON a.doctor_id = u.id
        JOIN doctors d ON u.id = d.user_id
        WHERE a.patient_id = ?
        ORDER BY a.date DESC, a.time_slot ASC`;
      params = [req.user.id];

    } else if (req.user.role === "DOCTOR") {
      query = `
        SELECT a.*, u.name AS patient_name, p.blood_group, p.allergies
        FROM appointments a
        JOIN users u ON a.patient_id = u.id
        LEFT JOIN patients p ON u.id = p.user_id
        WHERE a.doctor_id = ?
        ORDER BY a.date ASC, a.time_slot ASC`;
      params = [req.user.id];

    } else {
      // ADMIN sees all
      query = `
        SELECT a.*,
               pu.name AS patient_name,
               du.name AS doctor_name,
               d.specialization
        FROM appointments a
        JOIN users pu ON a.patient_id = pu.id
        JOIN users du ON a.doctor_id  = du.id
        JOIN doctors d ON du.id = d.user_id
        ORDER BY a.date DESC`;
      params = [];
    }

    const [rows] = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error." });
  }
});

// ── POST /api/appointments ───────────────────────────────────
// Patient books an appointment
router.post("/", protect, allowRoles("PATIENT"), async (req, res) => {
  try {
    const { doctor_id, date, time_slot, symptoms } = req.body;

    if (!doctor_id || !date || !time_slot) {
      return res.status(400).json({ message: "Doctor, date and time slot are required." });
    }

    // Check for duplicate slot
    const [conflict] = await db.query(
      "SELECT id FROM appointments WHERE doctor_id=? AND date=? AND time_slot=? AND status != 'CANCELLED'",
      [doctor_id, date, time_slot]
    );
    if (conflict.length > 0) {
      return res.status(409).json({ message: "This time slot is already booked. Please choose another." });
    }

    const [result] = await db.query(
      "INSERT INTO appointments (patient_id, doctor_id, date, time_slot, symptoms) VALUES (?, ?, ?, ?, ?)",
      [req.user.id, doctor_id, date, time_slot, symptoms || null]
    );

    res.status(201).json({
      message: "Appointment booked successfully!",
      id: result.insertId
    });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── PUT /api/appointments/:id ────────────────────────────────
// Update appointment status
// DOCTOR: PENDING → CONFIRMED or CANCELLED, CONFIRMED → COMPLETED
// PATIENT: PENDING → CANCELLED
router.put("/:id", protect, async (req, res) => {
  try {
    const { status, notes } = req.body;
    const apptId = req.params.id;

    // Verify appointment exists and belongs to user
    const [rows] = await db.query("SELECT * FROM appointments WHERE id=?", [apptId]);
    if (rows.length === 0) return res.status(404).json({ message: "Appointment not found." });

    const appt = rows[0];
    const isDoctor  = req.user.role === "DOCTOR"  && appt.doctor_id  === req.user.id;
    const isPatient = req.user.role === "PATIENT" && appt.patient_id === req.user.id;
    const isAdmin   = req.user.role === "ADMIN";

    if (!isDoctor && !isPatient && !isAdmin) {
      return res.status(403).json({ message: "Not authorized to update this appointment." });
    }

    await db.query(
      "UPDATE appointments SET status=?, notes=? WHERE id=?",
      [status, notes || appt.notes, apptId]
    );

    res.json({ message: "Appointment updated successfully." });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/appointments/today ──────────────────────────────
// Doctor's appointments for today
router.get("/today/list", protect, allowRoles("DOCTOR"), async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.*, u.name AS patient_name, p.blood_group, p.allergies, p.medical_history
      FROM appointments a
      JOIN users u ON a.patient_id = u.id
      LEFT JOIN patients p ON u.id = p.user_id
      WHERE a.doctor_id = ? AND a.date = CURDATE()
      ORDER BY a.time_slot ASC
    `, [req.user.id]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports = router;
