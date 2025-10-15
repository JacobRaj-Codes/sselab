// server.js
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { body, query, validationResult } from "express-validator";
import xss from "xss";

dotenv.config();

const app = express();
app.use(helmet());
app.use(express.json({ limit: "10kb" }));

// ----------------------------
// ROOT route for testing
// ----------------------------
app.get("/", (req, res) => {
  res.send("Welcome to the News Aggregator API!");
});

// ----------------------------
// Rate Limiting
// ----------------------------
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  message: { error: "Too many requests" }
});
app.use(limiter);

// ----------------------------
// In-memory store for demo
// ----------------------------
const articles = [];

// ----------------------------
// Auth middleware
// ----------------------------
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) 
    return res.status(401).json({ error: "Unauthorized" });

  const token = auth.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || "dev_secret");
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid token" });
  }
}

// ----------------------------
// Login example
// ----------------------------
app.post(
  "/auth/login",
  body("username").isString(),
  body("password").isString(),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { username, password } = req.body;

    // demo credentials: admin / adminpass
    if (username === "admin" && password === "adminpass") {
      const token = jwt.sign(
        { sub: username, role: "admin" },
        process.env.JWT_SECRET || "dev_secret",
        { expiresIn: "15m" }
      );
      return res.json({ token });
    }

    return res.status(401).json({ error: "Invalid credentials" });
  }
);

// ----------------------------
// POST /articles - protected
// ----------------------------
app.post(
  "/articles",
  authMiddleware,
  body("title").isLength({ min: 3 }).trim(),
  body("source").isString().trim(),
  body("url").isURL(),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const title = xss(req.body.title);
    const source = xss(req.body.source);
    const url = req.body.url;

    const article = {
      id: Date.now().toString(),
      title,
      source,
      url,
      published_at: new Date().toISOString()
    };

    articles.push(article);
    res.status(201).json(article);
  }
);

// ----------------------------
// GET /articles
// ----------------------------
app.get(
  "/articles",
  query("page").optional().toInt(),
  query("limit").optional().toInt(),
  (req, res) => {
    const page = req.query.page && req.query.page > 0 ? req.query.page : 1;
    const limit = req.query.limit && req.query.limit > 0 ? req.query.limit : 10;
    const start = (page - 1) * limit;

    res.json({ results: articles.slice(start, start + limit), total: articles.length });
  }
);

// ----------------------------
// Health check
// ----------------------------
app.get("/health", (req, res) => res.json({ status: "ok" }));

// ----------------------------
// Start server
// ----------------------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`News Aggregator listening on ${PORT}`));
