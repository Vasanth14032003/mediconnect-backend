// ── FILE: backend/routes/prescriptions.js ───────────────────

const express = require("express");
const db      = require("../config/db");
const { protect, allowRoles } = require("../middleware/auth");

const router = express.Router();

// ── GET /api/prescriptions ───────────────────────────────────
// PATIENT → their prescriptions | DOCTOR → prescriptions they wrote
router.get("/", protect, async (req, res) => {
  try {
    let query, params;

    if (req.user.role === "PATIENT") {
      query = `
        SELECT pr.*, 
               du.name AS doctor_name, d.specialization,
               pu.name AS patient_name,
               a.date AS appointment_date, a.symptoms
        FROM prescriptions pr
        JOIN users du ON pr.doctor_id = du.id
        JOIN users pu ON pr.patient_id = pu.id
        JOIN doctors d ON du.id = d.user_id
        JOIN appointments a ON pr.appointment_id = a.id
        WHERE pr.patient_id = ?
        ORDER BY pr.created_at DESC`;
      params = [req.user.id];
    } else if (req.user.role === "DOCTOR") {
      query = `
        SELECT pr.*,
               pu.name AS patient_name,
               du.name AS doctor_name, d.specialization,
               a.date AS appointment_date
        FROM prescriptions pr
        JOIN users pu ON pr.patient_id = pu.id
        JOIN users du ON pr.doctor_id = du.id
        JOIN doctors d ON du.id = d.user_id
        JOIN appointments a ON pr.appointment_id = a.id
        WHERE pr.doctor_id = ?
        ORDER BY pr.created_at DESC`;
      params = [req.user.id];
    } else {
      query = `
        SELECT pr.*, pu.name AS patient_name, du.name AS doctor_name
        FROM prescriptions pr
        JOIN users pu ON pr.patient_id = pu.id
        JOIN users du ON pr.doctor_id  = du.id
        ORDER BY pr.created_at DESC`;
      params = [];
    }

    const [rows] = await db.query(query, params);

    // Attach medicines to each prescription
    for (const rx of rows) {
      const [meds] = await db.query(
        "SELECT * FROM prescription_medicines WHERE prescription_id=?", [rx.id]
      );
      rx.medicines = meds;
    }

    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── GET /api/prescriptions/:id ───────────────────────────────
router.get("/:id", protect, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT pr.*,
             pu.name AS patient_name, pu.phone AS patient_phone,
             du.name AS doctor_name,  d.specialization, d.qualification,
             a.date AS appointment_date, a.symptoms
      FROM prescriptions pr
      JOIN users pu ON pr.patient_id = pu.id
      JOIN users du ON pr.doctor_id  = du.id
      JOIN doctors d ON du.id = d.user_id
      JOIN appointments a ON pr.appointment_id = a.id
      WHERE pr.id = ?
    `, [req.params.id]);

    if (rows.length === 0) return res.status(404).json({ message: "Prescription not found." });

    const rx = rows[0];
    const [meds] = await db.query(
      "SELECT * FROM prescription_medicines WHERE prescription_id=?", [rx.id]
    );
    rx.medicines = meds;

    res.json(rx);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// ── POST /api/prescriptions ──────────────────────────────────
// Doctor creates a prescription for a completed appointment
router.post("/", protect, allowRoles("DOCTOR"), async (req, res) => {
  try {
    const { appointment_id, patient_id, diagnosis, instructions, medicines } = req.body;

    if (!appointment_id || !patient_id || !medicines?.length) {
      return res.status(400).json({ message: "Appointment, patient and at least one medicine required." });
    }

    // Create prescription
    const [result] = await db.query(
      "INSERT INTO prescriptions (appointment_id, doctor_id, patient_id, diagnosis, instructions) VALUES (?,?,?,?,?)",
      [appointment_id, req.user.id, patient_id, diagnosis || "", instructions || ""]
    );

    const rxId = result.insertId;

    // Insert medicines
    for (const med of medicines) {
      await db.query(
        "INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, duration, instructions) VALUES (?,?,?,?,?)",
        [rxId, med.medicine_name, med.dosage || "", med.duration || "", med.instructions || ""]
      );
    }

    // Mark appointment as completed
    await db.query("UPDATE appointments SET status='COMPLETED' WHERE id=?", [appointment_id]);

    res.status(201).json({ message: "Prescription created successfully!", id: rxId });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports = router;


// ── FILE: backend/routes/medicines.js ───────────────────────
// Separate export for medicines inventory

const medRouter = express.Router();

// GET all medicines
medRouter.get("/", protect, async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM medicines ORDER BY name ASC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// POST add medicine (pharmacist/admin)
medRouter.post("/", protect, allowRoles("PHARMACIST", "ADMIN"), async (req, res) => {
  try {
    const { name, generic_name, category, stock, price, expiry_date } = req.body;
    if (!name) return res.status(400).json({ message: "Medicine name is required." });

    const [result] = await db.query(
      "INSERT INTO medicines (name, generic_name, category, stock, price, expiry_date, pharmacist_id) VALUES (?,?,?,?,?,?,?)",
      [name, generic_name || "", category || "", stock || 0, price || 0, expiry_date || null, req.user.id]
    );
    res.status(201).json({ message: "Medicine added!", id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// PUT update stock
medRouter.put("/:id/stock", protect, allowRoles("PHARMACIST", "ADMIN"), async (req, res) => {
  try {
    const { stock } = req.body;
    await db.query("UPDATE medicines SET stock=? WHERE id=?", [stock, req.params.id]);
    res.json({ message: "Stock updated." });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

// DELETE medicine
medRouter.delete("/:id", protect, allowRoles("PHARMACIST", "ADMIN"), async (req, res) => {
  try {
    await db.query("DELETE FROM medicines WHERE id=?", [req.params.id]);
    res.json({ message: "Medicine removed." });
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports.prescriptionRouter = router;
module.exports.medicineRouter     = medRouter;
