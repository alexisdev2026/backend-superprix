import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import path from "path";
import { globalLimiter } from "./middleware/rateLimit";
import { requestLogger } from "./middleware/logger";
import { errorHandler } from "./middleware/errorHandler";

import authRouter       from "./modules/auth/router";
import categoriesRouter from "./modules/categories/router";
import productsRouter   from "./modules/products/router";
import cartRouter       from "./modules/cart/router";
import ordersRouter     from "./modules/orders/router";
import usersRouter      from "./modules/users/router";
import shippingRouter   from "./modules/shipping/router";
import vendorsRouter    from "./modules/vendors/router";
import reviewsRouter    from "./modules/reviews/router";
import couponsRouter    from "./modules/coupons/router";
import bannersRouter    from "./modules/banners/router";
import adminRouter      from "./modules/admin/router";
import flashSalesRouter from "./modules/flash-sales/router";
import returnsRouter    from "./modules/returns/router";
import disputesRouter   from "./modules/disputes/router";
import uploadRouter      from "./modules/upload/router";
import newsletterRouter  from "./modules/newsletter/router";
import contactRouter     from "./modules/contact/router";

const app = express();

app.use("/uploads", express.static(path.join(process.cwd(), "public", "uploads")));

app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || /^http:\/\/localhost(:\d+)?$/.test(origin)) return cb(null, true);
      const base = (process.env.FRONTEND_URL ?? "http://localhost:3000").replace(/\/$/, "");
      const allowed = new Set([
        base,
        base.replace("https://www.", "https://"),
        base.replace("https://", "https://www."),
        "https://lesuperprix.vercel.app",
      ]);
      cb(allowed.has(origin) ? null : new Error("CORS"), allowed.has(origin));
    },
    credentials: true,
  })
);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);
app.use(globalLimiter);

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "superprix-api", timestamp: new Date().toISOString() });
});

app.use("/api/auth",       authRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/products",   productsRouter);
app.use("/api/cart",       cartRouter);
app.use("/api/orders",     ordersRouter);
app.use("/api/users",      usersRouter);
app.use("/api/shipping",   shippingRouter);
app.use("/api/vendors",    vendorsRouter);
app.use("/api/reviews",    reviewsRouter);
app.use("/api/coupons",    couponsRouter);
app.use("/api/banners",     bannersRouter);
app.use("/api/admin",       adminRouter);
app.use("/api/flash-sales", flashSalesRouter);
app.use("/api/returns",     returnsRouter);
app.use("/api/disputes",    disputesRouter);
app.use("/api/upload",      uploadRouter);
app.use("/api/newsletter",  newsletterRouter);
app.use("/api/contact",    contactRouter);

app.use(errorHandler);

export default app;
