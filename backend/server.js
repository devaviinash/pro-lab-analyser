// --- FINAL PROFESSIONAL SERVER.JS ---

const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || "a_very_secret_key_for_lab_app";

const db = new sqlite3.Database("./lab_database.db", (err) => {
   if (err) {
      console.error("Error opening database:", err.message);
   } else {
      console.log("Successfully connected to the database.");
      // Change timestamp column to accept text from the frontend
      db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        )`);
      db.run(`CREATE TABLE IF NOT EXISTS analyses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId INTEGER,
            imagePath TEXT,
            summary TEXT,
            timestamp TEXT, 
            FOREIGN KEY(userId) REFERENCES users(id)
        )`);
   }
});

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use("/uploads", express.static("uploads"));

const storage = multer.diskStorage({
   destination: (req, file, cb) => {
      cb(null, "uploads/");
   },
   filename: (req, file, cb) => {
      cb(null, Date.now() + path.extname(file.originalname));
   },
});

const upload = multer({ storage: storage });

const cors = require("cors");
app.use(
   cors({
      origin: [
         "https://pro-lab-analyser-2h3wurl92-avinash-s-projects-bddcece2.vercel.app",
         "http://localhost:3000",
      ],
      credentials: true,
   })
);

function authenticateToken(req, res, next) {
   const authHeader = req.headers["authorization"];
   const token = authHeader && authHeader.split(" ")[1];
   if (token == null) return res.sendStatus(401);

   jwt.verify(token, JWT_SECRET, (err, user) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
   });
}

app.post("/api/register", async (req, res) => {
   const { username, password } = req.body;
   const hashedPassword = await bcrypt.hash(password, 10);
   db.run(
      "INSERT INTO users (username, password) VALUES (?, ?)",
      [username, hashedPassword],
      (err) => {
         if (err)
            return res.status(400).json({ message: "Username already taken." });
         res.status(201).json({ message: "User registered successfully!" });
      }
   );
});

app.post("/api/login", (req, res) => {
   const { username, password } = req.body;
   db.get(
      "SELECT * FROM users WHERE username = ?",
      [username],
      async (err, user) => {
         if (!user || !(await bcrypt.compare(password, user.password))) {
            return res
               .status(401)
               .json({ message: "Invalid username or password." });
         }
         const accessToken = jwt.sign(
            { id: user.id, username: user.username },
            JWT_SECRET,
            { expiresIn: "8h" }
         );
         res.json({ accessToken, username: user.username });
      }
   );
});

// UPGRADED analyze route to accept a timestamp
app.post(
   "/api/analyze",
   authenticateToken,
   upload.single("image"),
   (req, res) => {
      if (!req.file) {
         return res.status(400).json({ message: "File upload is required." });
      }
      // Now expecting summary and timestamp
      const { summary, timestamp } = req.body;
      if (!summary || !timestamp) {
         return res
            .status(400)
            .json({ message: "Analysis summary and timestamp are required." });
      }

      const imagePath = req.file.path;
      const userId = req.user.id;

      // Add timestamp to the database query
      db.run(
         "INSERT INTO analyses (userId, imagePath, summary, timestamp) VALUES (?, ?, ?, ?)",
         [userId, imagePath, summary, timestamp],
         function (err) {
            if (err) {
               console.error(
                  "SERVER ERROR: Database save failed.",
                  err.message
               );
               return res
                  .status(500)
                  .json({ message: "Error saving analysis to the database." });
            }
            res.status(201).json({
               message: "Analysis saved successfully!",
               id: this.lastID,
            });
         }
      );
   }
);

app.get("/api/history", authenticateToken, (req, res) => {
   const userId = req.user.id;
   db.all(
      "SELECT id, imagePath, summary, timestamp FROM analyses WHERE userId = ? ORDER BY timestamp DESC",
      [userId],
      (err, rows) => {
         if (err)
            return res.status(500).json({ message: "Error fetching history." });
         res.json(rows);
      }
   );
});

app.listen(PORT, () => {
   console.log(`Backend server is running on http://localhost:${PORT}`);
   const uploadsDir = "./uploads";
   if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir);
   }
});
