// ── FILE: backend/config/db.js ──────────────────────────────
// MySQL connection pool using mysql2

const mysql = require("mysql2");
require("dotenv").config();

const pool = mysql.createPool({
  host:     process.env.DB_HOST     || "localhost",
  user:     process.env.DB_USER     || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME     || "mediconnect",
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
});

// Promisify for async/await
const db = pool.promise();

// Test connection on startup
pool.getConnection((err, connection) => {
  if (err) {
    console.error("❌ MySQL connection failed:", err.message);
  } else {
    console.log("✅ MySQL connected successfully");
    connection.release();
  }
});

module.exports = db;
