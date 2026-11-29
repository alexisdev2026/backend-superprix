import { Router, Response, NextFunction } from "express";
import multer, { FileFilterCallback } from "multer";
import path from "path";
import fs from "fs";
import { verifyJWT, AuthRequest } from "../../middleware/auth";

const router = Router();

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

// Créer le dossier s'il n'existe pas
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/\s+/g, "-");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const fileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("TYPE_NOT_ALLOWED"));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
});

// POST /api/upload — upload un seul fichier image
router.post(
  "/",
  verifyJWT,
  (req: AuthRequest, res: Response, next: NextFunction) => {
    upload.single("file")(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          res
            .status(400)
            .json({ error: "Fichier trop volumineux (max 5MB)", code: "FILE_TOO_LARGE", statusCode: 400 });
          return;
        }
        res
          .status(400)
          .json({ error: err.message, code: "UPLOAD_ERROR", statusCode: 400 });
        return;
      }
      if (err instanceof Error && err.message === "TYPE_NOT_ALLOWED") {
        res
          .status(400)
          .json({ error: "Type de fichier non autorisé", code: "INVALID_FILE_TYPE", statusCode: 400 });
        return;
      }
      if (err) {
        return next(err);
      }

      if (!req.file) {
        res
          .status(400)
          .json({ error: "Aucun fichier reçu", code: "NO_FILE", statusCode: 400 });
        return;
      }

      const filename = req.file.filename;
      res.status(201).json({
        url: `/uploads/${filename}`,
        filename,
      });
    });
  }
);

export default router;
