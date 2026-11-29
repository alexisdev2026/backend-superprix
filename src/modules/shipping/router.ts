import { Router } from "express";

const router = Router();

const ZONES = [
  { zone: "abidjan",      label: "Abidjan",               standard: 1500, express: 3500, delay: "24h" },
  { zone: "interieur",    label: "Villes de l'intérieur",  standard: 3000, express: 6000, delay: "48-72h" },
  { zone: "san-pedro",    label: "San-Pédro",              standard: 2500, express: 5000, delay: "48h" },
  { zone: "yamoussoukro", label: "Yamoussoukro",           standard: 2000, express: 4000, delay: "48h" },
];

router.get("/zones", (req, res) => {
  res.json({ data: ZONES });
});

router.get("/estimate", (req, res) => {
  const { zone = "abidjan", mode = "STANDARD", subtotal = "0" } =
    req.query as Record<string, string>;
  const zoneData = ZONES.find((z) => z.zone === zone) ?? ZONES[0];
  const sub      = Number(subtotal);
  const isFree   = sub >= 5000 && mode === "STANDARD";
  const cost     = isFree ? 0 : mode === "EXPRESS" ? zoneData.express : zoneData.standard;
  res.json({ zone, mode, cost, isFree, delay: zoneData.delay });
});

export default router;
