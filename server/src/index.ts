
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import chatRoutes from "./routes/chatRoutes.js";
import {
  requireAuth,
  AuthenticatedRequest,
} from "./middleware/auth.js";

import documentRoutes from "./routes/documentRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = [
  "http://localhost:3000",
  process.env.CLIENT_URL,
].filter((origin): origin is string => Boolean(origin));

app.use(
  cors({
    origin: allowedOrigins,
  })
);

app.use(express.json());

app.get("/", (_req, res) => {
  res.send("DocuMind AI API is running!");
});

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    message: "DocuMind AI backend is healthy!",
  });
});

app.get("/api/protected", requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).user;

  res.json({
    success: true,
    message: "Authentication successful!",
    user: {
      id: user?.id,
      email: user?.email,
    },
  });
});

app.use("/api/documents", documentRoutes);
app.use("/api/chat", chatRoutes);
// Multer errors and other uncaught route errors.
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (error instanceof multer.MulterError) {
      res.status(400).json({
        success: false,
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "PDF must be 25 MB or smaller."
            : error.message,
      });
      return;
    }

    if (error instanceof Error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unexpected server error.",
    });
  }
);
app.listen(PORT, () => {
  console.log(`DocuMind AI server running on port ${PORT}`);
});
