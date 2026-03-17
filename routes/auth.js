// ── FILE: backend/routes/auth.js ────────────────────────────
// POST /api/auth/register — create account
// POST /api/auth/login    — get JWT token
// GET  /api/auth/me       — get logged-in user info

const express  = require("express");
const bcrypt   = require("bcryptjs");
const jwt      = require("jsonwebtoken");
const db       = require("../config/db");
const { protect } = require("../middleware/auth");

const router = express.Router();

// ── Helper: generate JWT ─────────────────────────────────────
const generateToken = (user) =>
  jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

// ── POST /api/auth/register ──────────────────────────────────
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role, phone, location } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: "Name, email, password and role are required." });
    }

    // Check duplicate email
    const [existing] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: "Email already registered." });
    }

    // Hash password
    const hashed = password;

    // Insert user
    const [result] = await db.query(
      "INSERT INTO users (name, email, password, role, phone, location) VALUES (?, ?, ?, ?, ?, ?)",
      [name, email, hashed, role, phone || null, location || null]
    );

    const userId = result.insertId;

    // Create role-specific profile
    if (role === "DOCTOR") {
      await db.query(
        "INSERT INTO doctors (user_id, specialization, qualification, experience, fee) VALUES (?, ?, ?, ?, ?)",
        [userId, req.body.specialization || "", req.body.qualification || "", 0, 0]
      );
    } else if (role === "PATIENT") {
      await db.query(
        "INSERT INTO patients (user_id, gender, blood_group) VALUES (?, ?, ?)",
        [userId, req.body.gender || "Other", req.body.blood_group || ""]
      );
    }

    // Return token
    const user = { id: userId, name, email, role };
    res.status(201).json({ token: generateToken(user), user });

  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: "Server error during registration." });
  }
});

// ── POST /api/auth/login ─────────────────────────────────────
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    // Find user
    const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
    if (rows.length === 0) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const user = rows[0];

    // Compare password
    const match = password === user.password;
   if (!match) {
      return res.status(401).json({ message: "Invalid email or password." });
   }

    // Return token + user info (never send password)
    const { password: _, ...safeUser } = user;
    res.json({ token: generateToken(safeUser), user: safeUser });

  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error during login." });
  }
});

// ── GET /api/auth/me ─────────────────────────────────────────
router.get("/me", protect, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name, email, role, phone, location, created_at FROM users WHERE id = ?",
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "User not found." });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: "Server error." });
  }
});

module.exports = router;
