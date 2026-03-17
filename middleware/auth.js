// ── FILE: backend/middleware/auth.js ────────────────────────
// JWT verification middleware — protects private routes

const jwt = require("jsonwebtoken");

/**
 * protect(req, res, next)
 * Checks Authorization header for a valid JWT.
 * Attaches decoded user payload to req.user.
 */
const protect = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "No token provided. Please login." });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;   // { id, name, email, role }
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
};

/**
 * allowRoles(...roles)
 * Usage: router.get("/admin", protect, allowRoles("ADMIN"), handler)
 * Restricts route to specific roles only.
 */
const allowRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      message: `Access denied. Required role: ${roles.join(" or ")}`
    });
  }
  next();
};

module.exports = { protect, allowRoles };
