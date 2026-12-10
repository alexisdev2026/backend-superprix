import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const ONE_DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * ONE_DAY);
const daysFromNow = (n: number) => new Date(Date.now() + n * ONE_DAY);

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "true") {
    throw new Error(
      "Seed refusé en production (comptes démo avec mot de passe public). " +
      "Définissez ALLOW_SEED=true pour forcer."
    );
  }

  console.log("Seeding database...");

  // ─── Catégories principales ──────────────────────────────────────────────
  const mainCategories = [
    { name: "Téléphones & Tablettes", slug: "telephones-tablettes", icon: "smartphone" },
    { name: "Electronique",           slug: "electronique",          icon: "monitor" },
    { name: "Mode Femme",             slug: "mode-femme",            icon: "shirt" },
    { name: "Mode Homme",             slug: "mode-homme",            icon: "person-standing" },
    { name: "Maison & Cuisine",       slug: "maison-cuisine",        icon: "home" },
    { name: "Beauté & Santé",         slug: "beaute-sante",          icon: "sparkles" },
    { name: "Sport & Loisirs",        slug: "sport-loisirs",         icon: "dumbbell" },
    { name: "Alimentation",           slug: "alimentation",          icon: "shopping-basket" },
  ];

  const catMap: Record<string, string> = {};

  for (const cat of mainCategories) {
    const created = await prisma.category.upsert({
      where:  { slug: cat.slug },
      update: {},
      create: cat,
    });
    catMap[cat.slug] = created.id;
  }

  // ─── Sous-catégories (navigation / mega-menu) ────────────────────────────
  const subCategories = [
    { name: "Smartphones",             slug: "smartphones",          icon: "smartphone", parent: "telephones-tablettes" },
    { name: "Tablettes",               slug: "tablettes",             icon: "tv",         parent: "telephones-tablettes" },
    { name: "Accessoires Téléphone",   slug: "accessoires-telephone", icon: "wrench",     parent: "telephones-tablettes" },
    { name: "Montres Connectées",      slug: "montres-connectees",    icon: "sparkles",   parent: "telephones-tablettes" },

    { name: "Ordinateurs Portables",   slug: "ordinateurs-portables", icon: "monitor",    parent: "electronique" },
    { name: "TV & Home Cinéma",        slug: "tv-home-cinema",        icon: "tv",         parent: "electronique" },
    { name: "Audio & Casques",         slug: "audio-casques",         icon: "music",      parent: "electronique" },
    { name: "Appareils Photo",         slug: "appareils-photo",       icon: "camera",     parent: "electronique" },

    { name: "Robes",                   slug: "robes",                 icon: "shirt",        parent: "mode-femme" },
    { name: "Chaussures Femme",        slug: "chaussures-femme",      icon: "shopping-bag", parent: "mode-femme" },
    { name: "Sacs & Accessoires",      slug: "sacs-accessoires",      icon: "shopping-bag", parent: "mode-femme" },
    { name: "Bijoux",                  slug: "bijoux",                icon: "sparkles",     parent: "mode-femme" },

    { name: "Vêtements Homme",         slug: "vetements-homme",       icon: "shirt",        parent: "mode-homme" },
    { name: "Chaussures Homme",        slug: "chaussures-homme",      icon: "shopping-bag", parent: "mode-homme" },
    { name: "Montres & Bijoux Homme",  slug: "montres-bijoux-homme",  icon: "sparkles",     parent: "mode-homme" },

    { name: "Électroménager",          slug: "electromenager",        icon: "wrench", parent: "maison-cuisine" },
    { name: "Cuisine & Ustensiles",    slug: "cuisine-ustensiles",    icon: "cake",   parent: "maison-cuisine" },
    { name: "Décoration",              slug: "decoration",            icon: "home",   parent: "maison-cuisine" },

    { name: "Soins du Visage",         slug: "soins-visage",          icon: "sparkles", parent: "beaute-sante" },
    { name: "Maquillage",              slug: "maquillage",            icon: "heart",    parent: "beaute-sante" },
    { name: "Parfums",                 slug: "parfums",               icon: "gift",     parent: "beaute-sante" },

    { name: "Fitness & Musculation",   slug: "fitness-musculation",   icon: "dumbbell", parent: "sport-loisirs" },
    { name: "Football",                slug: "football",              icon: "trophy",   parent: "sport-loisirs" },
    { name: "Jeux & Loisirs",          slug: "jeux-loisirs",          icon: "ticket",   parent: "sport-loisirs" },

    { name: "Boissons",                slug: "boissons",              icon: "cake",          parent: "alimentation" },
    { name: "Épicerie",                slug: "epicerie",              icon: "shopping-cart", parent: "alimentation" },
    { name: "Produits Locaux",         slug: "produits-locaux",       icon: "globe",         parent: "alimentation" },
  ];

  for (const sub of subCategories) {
    const created = await prisma.category.upsert({
      where:  { slug: sub.slug },
      update: {},
      create: { name: sub.name, slug: sub.slug, icon: sub.icon, parentId: catMap[sub.parent] },
    });
    catMap[sub.slug] = created.id;
  }

  console.log(`Catégories créées : ${Object.keys(catMap).length}.`);

  // ─── Utilisateurs ──────────────────────────────────────────────────────────
  const hash = await bcrypt.hash("password123", 12);

  const userClient = await prisma.user.upsert({
    where:  { email: "client@lesuperprix.com" },
    update: {},
    create: {
      email:        "client@lesuperprix.com",
      phone:        "0700000001",
      name:         "Aminata Coulibaly",
      role:         "USER",
      passwordHash: hash,
    },
  });

  const userVendor = await prisma.user.upsert({
    where:  { email: "vendeur@lesuperprix.com" },
    update: {},
    create: {
      email:        "vendeur@lesuperprix.com",
      phone:        "0700000002",
      name:         "Kouamé Tech",
      role:         "VENDOR",
      passwordHash: hash,
    },
  });

  await prisma.user.upsert({
    where:  { email: "admin@lesuperprix.com" },
    update: {},
    create: {
      email:        "admin@lesuperprix.com",
      phone:        "0700000003",
      name:         "Admin SuperPrix",
      role:         "ADMIN",
      passwordHash: hash,
    },
  });

  const userIbrahim = await prisma.user.upsert({
    where:  { email: "ibrahim@lesuperprix.com" },
    update: {},
    create: {
      email:        "ibrahim@lesuperprix.com",
      phone:        "0700000004",
      name:         "Ibrahim Koné",
      role:         "USER",
      passwordHash: hash,
    },
  });

  const userMarie = await prisma.user.upsert({
    where:  { email: "marie@lesuperprix.com" },
    update: {},
    create: {
      email:        "marie@lesuperprix.com",
      phone:        "0700000005",
      name:         "Marie Dubois",
      role:         "USER",
      passwordHash: hash,
    },
  });

  const userYao = await prisma.user.upsert({
    where:  { email: "yao@lesuperprix.com" },
    update: {},
    create: {
      email:        "yao@lesuperprix.com",
      phone:        "0700000006",
      name:         "Yao Serge",
      role:         "USER",
      passwordHash: hash,
    },
  });

  const userFatou = await prisma.user.upsert({
    where:  { email: "fatou@lesuperprix.com" },
    update: {},
    create: {
      email:        "fatou@lesuperprix.com",
      phone:        "0700000007",
      name:         "Fatou Diabaté",
      role:         "VENDOR",
      passwordHash: hash,
    },
  });

  const userMaisonConfort = await prisma.user.upsert({
    where:  { email: "maisonconfort@lesuperprix.com" },
    update: {},
    create: {
      email:        "maisonconfort@lesuperprix.com",
      phone:        "0700000008",
      name:         "Jean-Baptiste Koffi",
      role:         "USER",
      passwordHash: hash,
    },
  });

  console.log("Utilisateurs créés.");

  // ─── Vendeurs ───────────────────────────────────────────────────────────────
  const vendorKouame = await prisma.vendor.upsert({
    where:  { userId: userVendor.id },
    update: {},
    create: {
      userId:      userVendor.id,
      shopName:    "Kouamé Electronics",
      description: "Vente de produits électroniques et téléphones à Abidjan.",
      category:    "Electronique",
      city:        "Abidjan",
      status:      "VALIDATED",
    },
  });

  const vendorFatou = await prisma.vendor.upsert({
    where:  { userId: userFatou.id },
    update: {},
    create: {
      userId:      userFatou.id,
      shopName:    "Fatou Fashion CI",
      description: "Mode féminine et masculine, articles tendance importés et fabrication locale.",
      category:    "Mode Femme & Homme",
      city:        "Abidjan",
      status:      "VALIDATED",
    },
  });

  const vendorMaisonConfort = await prisma.vendor.upsert({
    where:  { userId: userMaisonConfort.id },
    update: {},
    create: {
      userId:      userMaisonConfort.id,
      shopName:    "Maison Confort CI",
      description: "Électroménager et articles de cuisine pour la maison.",
      category:    "Maison & Cuisine",
      city:        "Yamoussoukro",
      status:      "PENDING",
    },
  });

  console.log("Vendeurs créés.");

  const vendorMap: Record<string, string> = {
    kouame:        vendorKouame.id,
    fatou:         vendorFatou.id,
    maisonConfort: vendorMaisonConfort.id,
  };

  // ─── Adresses (client) ───────────────────────────────────────────────────────
  const addrDomicile = await prisma.address.upsert({
    where:  { id: "addr-aminata-domicile" },
    update: {},
    create: {
      id:           "addr-aminata-domicile",
      userId:       userClient.id,
      label:        "Domicile",
      quartier:     "Angré 8e Tranche",
      commune:      "Cocody",
      city:         "Abidjan",
      phone:        "0700000001",
      instructions: "Portail bleu, deuxième maison après la pharmacie",
      isDefault:    true,
    },
  });

  const addrBureau = await prisma.address.upsert({
    where:  { id: "addr-aminata-bureau" },
    update: {},
    create: {
      id:           "addr-aminata-bureau",
      userId:       userClient.id,
      label:        "Bureau",
      quartier:     "Zone 4",
      commune:      "Marcory",
      city:         "Abidjan",
      phone:        "0700000001",
      instructions: "Immeuble Alpha 2000, 3ème étage",
      isDefault:    false,
    },
  });

  console.log("Adresses créées.");

  // ─── Bannières ─────────────────────────────────────────────────────────────
  const banners = [
    { id: "banner-hero-1",    type: "HERO",    bg: "from-brand-navy to-brand-orange",     title: "Cash à la livraison, partout en Côte d'Ivoire", subtitle: "Commandez maintenant, payez quand le livreur arrive", ctaLabel: "Voir les offres", link: "/categories/telephones-tablettes", emoji: "💵", order: 1 },
    { id: "banner-hero-2",    type: "HERO",    bg: "from-brand-forest to-emerald-600",    title: "Ventes Flash — Jusqu'à -50%",                    subtitle: "Offres limitées chaque jour, stock limité",            ctaLabel: "Voir les offres", link: "/ventes-flash",                   emoji: "⚡", order: 2 },
    { id: "banner-hero-3",    type: "HERO",    bg: "from-purple-700 to-pink-500",         title: "Mode Femme — Nouvelle Collection",               subtitle: "Robes, sacs et bijoux tendances",                       ctaLabel: "Découvrir",       link: "/categories/mode-femme",          emoji: "👗", order: 3 },
    { id: "banner-sidebar-1", type: "SIDEBAR", bg: "from-brand-orange to-orange-400",     title: "Smartphones dès 49 000 FCFA",                    subtitle: "Tecno, Samsung, Itel, Infinix",                         ctaLabel: "Voir",            link: "/categories/telephones-tablettes", emoji: "📱", order: 10 },
    { id: "banner-sidebar-2", type: "SIDEBAR", bg: "from-brand-navy to-blue-600",         title: "Maison & Cuisine",                               subtitle: "Équipez votre foyer à bon prix",                        ctaLabel: "Explorer",        link: "/categories/maison-cuisine",      emoji: "🏠", order: 11 },
    { id: "banner-flash-1",   type: "FLASH",   bg: "from-brand-forest to-emerald-500",    title: "Beauté & Bien-être",                             subtitle: "Soins & cosmétiques à petit prix",                      ctaLabel: "Acheter",         link: "/categories/beaute-sante",        emoji: "💄", order: 20 },
    { id: "banner-flash-2",   type: "FLASH",   bg: "from-purple-700 to-pink-500",         title: "Sport & Loisirs",                                subtitle: "Équipement sportif pour tous",                          ctaLabel: "Découvrir",       link: "/categories/sport-loisirs",       emoji: "⚽", order: 21 },
  ];

  for (const b of banners) {
    await prisma.banner.upsert({
      where:  { id: b.id },
      update: {},
      create: { ...b, active: true },
    });
  }

  console.log("Bannières créées.");

  // ─── Zones de livraison ───────────────────────────────────────────────────────
  const shippingZones = [
    { zone: "abidjan",       label: "Abidjan",              standard: 1500, express: 3500, delay: "24h" },
    { zone: "interieur",     label: "Villes de l'intérieur", standard: 3000, express: 6000, delay: "48-72h" },
    { zone: "san-pedro",     label: "San-Pédro",             standard: 2500, express: 5000, delay: "48h" },
    { zone: "yamoussoukro",  label: "Yamoussoukro",          standard: 2000, express: 4000, delay: "48h" },
  ];

  for (const z of shippingZones) {
    await prisma.shipping.upsert({
      where:  { zone: z.zone },
      update: {},
      create: z,
    });
  }

  console.log("Zones de livraison créées.");

  // ─── Produits ──────────────────────────────────────────────────────────────
  interface ProductSeed {
    name: string;
    categorySlug: string;
    vendorKey?: "kouame" | "fatou" | "maisonConfort";
    brand: string;
    price: number;
    originalPrice?: number;
    badge?: "SALE" | "NEW" | "TOP";
    isFlashSale?: boolean;
    flashDiscount?: number;
    flashDays?: number;
    specs?: Record<string, string>;
    avgRating?: number;
    reviewCount?: number;
    soldCount?: number;
    stock: number;
    status?: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
    daysAgo: number;
    description: string;
  }

  const products: ProductSeed[] = [
    // ─── Téléphones & Tablettes ───
    { name: "Tecno Spark 20 Pro", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Tecno",
      price: 89000, originalPrice: 115000, badge: "SALE", isFlashSale: true, flashDiscount: 23, flashDays: 3,
      specs: { Couleur: "Noir", "Écran": '6.78" AMOLED', Stockage: "256 Go", RAM: "8 Go", Batterie: "5000 mAh" },
      avgRating: 4.3, reviewCount: 127, soldCount: 342, stock: 15, daysAgo: 20,
      description: "Écran AMOLED 6.78 pouces, 256 Go de stockage, batterie 5000 mAh. Livraison cash partout en Côte d'Ivoire." },

    { name: "Samsung Galaxy A15", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Samsung",
      price: 105000, originalPrice: 120000, badge: "TOP",
      specs: { Couleur: "Bleu", "Écran": '6.5" Super AMOLED', Stockage: "128 Go", RAM: "4 Go" },
      avgRating: 4.5, reviewCount: 89, soldCount: 218, stock: 8, daysAgo: 18,
      description: "Smartphone Samsung Galaxy A15, écran Super AMOLED 6.5 pouces, appareil photo 50MP." },

    { name: "Itel A70 — 128 Go", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Itel",
      price: 49000, originalPrice: 65000, badge: "SALE", isFlashSale: true, flashDiscount: 25, flashDays: 2,
      specs: { Couleur: "Vert", Stockage: "128 Go", RAM: "4 Go", Batterie: "5000 mAh" },
      avgRating: 3.9, reviewCount: 203, soldCount: 567, stock: 50, daysAgo: 25,
      description: "Smartphone entrée de gamme, double SIM, écran HD+ 6.6 pouces, 128 Go de stockage." },

    { name: "Infinix Hot 40", categorySlug: "telephones-tablettes", brand: "Infinix",
      price: 95000, originalPrice: 130000, badge: "SALE",
      specs: { Couleur: "Noir", "Écran": '6.78" AMOLED', Stockage: "256 Go", RAM: "8 Go" },
      avgRating: 4.4, reviewCount: 56, soldCount: 142, stock: 20, daysAgo: 12,
      description: "Infinix Hot 40, design fin, charge rapide 33W, capteur photo 108MP." },

    { name: "Samsung Galaxy S23", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Samsung",
      price: 450000, badge: "TOP",
      specs: { Couleur: "Argent", "Écran": '6.1" Dynamic AMOLED', Stockage: "256 Go", RAM: "8 Go" },
      avgRating: 4.7, reviewCount: 34, soldCount: 21, stock: 5, daysAgo: 8,
      description: "Samsung Galaxy S23, performance flagship, triple capteur photo 50MP." },

    { name: "Apple iPhone 13", categorySlug: "telephones-tablettes", brand: "Apple",
      price: 380000, originalPrice: 430000, badge: "SALE",
      specs: { Couleur: "Blanc", "Écran": '6.1" Super Retina XDR', Stockage: "128 Go" },
      avgRating: 4.8, reviewCount: 19, soldCount: 9, stock: 2, daysAgo: 5,
      description: "iPhone 13 reconditionné grade A, écran Super Retina XDR 6.1 pouces." },

    { name: "Tecno Camon 20", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Tecno",
      price: 145000, badge: "NEW",
      specs: { Couleur: "Violet", "Écran": '6.67" AMOLED', Stockage: "256 Go", RAM: "8 Go" },
      avgRating: 4.2, reviewCount: 11, soldCount: 17, stock: 12, daysAgo: 3,
      description: "Tecno Camon 20, capteur photo 64MP avec stabilisation optique, design incurvé." },

    { name: "Samsung Galaxy Tab A9", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Samsung",
      price: 135000, originalPrice: 160000, badge: "SALE",
      specs: { Couleur: "Gris", "Écran": '8.7" LCD', Stockage: "64 Go" },
      avgRating: 4.3, reviewCount: 27, soldCount: 38, stock: 7, daysAgo: 14,
      description: "Tablette Samsung Galaxy Tab A9, idéale pour le divertissement et la productivité." },

    { name: "Tecno Pad 10", categorySlug: "telephones-tablettes", brand: "Tecno",
      price: 98000,
      specs: { Couleur: "Noir", "Écran": '10.1" IPS', Stockage: "128 Go" },
      avgRating: 4.0, reviewCount: 8, soldCount: 14, stock: 0, daysAgo: 22,
      description: "Tablette Tecno Pad 10, grand écran 10.1 pouces, parfaite pour le streaming." },

    { name: "Chargeur Rapide 33W Tecno", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Tecno",
      price: 6500,
      specs: { Couleur: "Blanc" },
      avgRating: 4.4, reviewCount: 64, soldCount: 580, stock: 100, daysAgo: 30,
      description: "Chargeur rapide 33W compatible avec la plupart des smartphones Android." },

    { name: "Coque Silicone iPhone 13", categorySlug: "telephones-tablettes", brand: "Generic",
      price: 3500, originalPrice: 5000, badge: "SALE",
      specs: { Couleur: "Rose" },
      avgRating: 4.1, reviewCount: 22, soldCount: 95, stock: 60, daysAgo: 9,
      description: "Coque en silicone souple, protection anti-choc, compatible iPhone 13." },

    { name: "Écouteurs Bluetooth Oraimo FreePods", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Oraimo",
      price: 12000, originalPrice: 18000, badge: "SALE", isFlashSale: true, flashDiscount: 33, flashDays: 4,
      specs: { Couleur: "Noir" },
      avgRating: 4.3, reviewCount: 41, soldCount: 156, stock: 25, daysAgo: 7,
      description: "Écouteurs sans fil Oraimo FreePods, autonomie 20h avec boîtier de charge." },

    { name: "Montre Connectée Oraimo Watch 2", categorySlug: "telephones-tablettes", vendorKey: "kouame", brand: "Oraimo",
      price: 28000, originalPrice: 35000, badge: "SALE",
      specs: { Couleur: "Noir", "Écran": '1.8" AMOLED' },
      avgRating: 4.2, reviewCount: 18, soldCount: 47, stock: 18, daysAgo: 6,
      description: "Montre connectée avec suivi santé, notifications et autonomie 7 jours." },

    // ─── Electronique ───
    { name: "HP 250 G8", categorySlug: "electronique", brand: "HP",
      price: 320000, originalPrice: 380000, badge: "TOP",
      specs: { Couleur: "Gris", "Écran": '15.6" FHD', RAM: "8 Go", Stockage: "256 Go SSD" },
      avgRating: 4.5, reviewCount: 15, soldCount: 12, stock: 4, daysAgo: 16,
      description: "Ordinateur portable HP 250 G8, processeur Intel Core i3, SSD 256 Go." },

    { name: "Lenovo IdeaPad 3", categorySlug: "electronique", brand: "Lenovo",
      price: 295000, badge: "NEW",
      specs: { Couleur: "Argent", "Écran": '15.6" FHD', RAM: "8 Go", Stockage: "512 Go SSD" },
      avgRating: 4.4, reviewCount: 9, soldCount: 6, stock: 6, daysAgo: 4,
      description: "Lenovo IdeaPad 3, performant pour le bureau et les études, SSD 512 Go." },

    { name: "Dell Inspiron 15", categorySlug: "electronique", brand: "Dell",
      price: 410000, originalPrice: 480000, badge: "SALE",
      specs: { Couleur: "Noir", "Écran": '15.6" FHD', RAM: "16 Go", Stockage: "512 Go SSD" },
      avgRating: 4.6, reviewCount: 7, soldCount: 4, stock: 2, daysAgo: 11,
      description: "Dell Inspiron 15, 16 Go de RAM, idéal pour le multitâche et la création." },

    { name: 'Smart TV Samsung 43" LED', categorySlug: "electronique", brand: "Samsung",
      price: 185000, originalPrice: 230000, badge: "SALE",
      specs: { Couleur: "Noir", "Écran": '43" LED Full HD' },
      avgRating: 4.5, reviewCount: 33, soldCount: 28, stock: 9, daysAgo: 19,
      description: "Smart TV Samsung 43 pouces, Full HD, applications intégrées (YouTube, Netflix)." },

    { name: "Barre de Son Sony 2.1", categorySlug: "electronique", brand: "Sony",
      price: 65000, badge: "NEW",
      specs: { Couleur: "Noir" },
      avgRating: 4.3, reviewCount: 12, soldCount: 19, stock: 14, daysAgo: 2,
      description: "Barre de son Sony 2.1 avec caisson de basses, connexion Bluetooth et HDMI." },

    { name: "Casque Bluetooth JBL Tune 510BT", categorySlug: "electronique", brand: "JBL",
      price: 22000, originalPrice: 30000, badge: "SALE", isFlashSale: true, flashDiscount: 27, flashDays: 1,
      specs: { Couleur: "Bleu" },
      avgRating: 4.6, reviewCount: 52, soldCount: 134, stock: 30, daysAgo: 10,
      description: "Casque JBL Tune 510BT, son pur JBL, autonomie 40h, pliable." },

    { name: "Enceinte Portable Oraimo Boom", categorySlug: "electronique", vendorKey: "kouame", brand: "Oraimo",
      price: 18500,
      specs: { Couleur: "Rouge" },
      avgRating: 4.1, reviewCount: 24, soldCount: 71, stock: 22, daysAgo: 13,
      description: "Enceinte Bluetooth portable Oraimo Boom, résistante aux éclaboussures." },

    { name: "Caméra de Surveillance WiFi 1080p", categorySlug: "electronique", brand: "Generic",
      price: 25000, originalPrice: 35000, badge: "SALE",
      specs: { Couleur: "Blanc" },
      avgRating: 4.0, reviewCount: 16, soldCount: 33, stock: 17, daysAgo: 17,
      description: "Caméra de surveillance WiFi 1080p, vision nocturne, application mobile." },

    // ─── Mode Femme ───
    { name: "Robe Wax Ankara", categorySlug: "mode-femme", vendorKey: "fatou", brand: "SuperPrix Fashion",
      price: 12500, badge: "NEW",
      specs: { Couleur: "Orange", Tissu: "Wax 100% coton" },
      avgRating: 4.8, reviewCount: 45, soldCount: 134, stock: 30, daysAgo: 9,
      description: "Robe en tissu wax 100% coton, motifs Ankara, coupe ajustée." },

    { name: "Robe de Soirée Élégante", categorySlug: "mode-femme", vendorKey: "fatou", brand: "Fashionova CI",
      price: 22000, originalPrice: 30000, badge: "SALE",
      specs: { Couleur: "Rouge", Tissu: "Satin" },
      avgRating: 4.5, reviewCount: 21, soldCount: 38, stock: 14, daysAgo: 6,
      description: "Robe de soirée en satin, coupe sirène, idéale pour les évènements." },

    { name: "Robe Pagne Traditionnelle", categorySlug: "mode-femme", vendorKey: "fatou", brand: "SuperPrix Fashion",
      price: 15000,
      specs: { Couleur: "Jaune", Tissu: "Pagne" },
      avgRating: 4.6, reviewCount: 17, soldCount: 29, stock: 25, daysAgo: 15,
      description: "Robe en pagne traditionnel ivoirien, motifs colorés, fabrication locale." },

    { name: "Sandales Talons Compensés", categorySlug: "mode-femme", vendorKey: "fatou", brand: "Fashionova CI",
      price: 9500, originalPrice: 13500, badge: "SALE",
      specs: { Couleur: "Beige" },
      avgRating: 4.2, reviewCount: 19, soldCount: 64, stock: 40, daysAgo: 8,
      description: "Sandales à talons compensés, confortables, plusieurs coloris disponibles." },

    { name: "Escarpins Vernis Noir", categorySlug: "mode-femme", vendorKey: "fatou", brand: "Fashionova CI",
      price: 14000, badge: "NEW",
      specs: { Couleur: "Noir" },
      avgRating: 4.4, reviewCount: 13, soldCount: 22, stock: 18, daysAgo: 1,
      description: "Escarpins vernis élégants, talon 8cm, parfaits pour le bureau ou une sortie." },

    { name: "Sac à Main Cuir PU", categorySlug: "mode-femme", vendorKey: "fatou", brand: "Fashionova CI",
      price: 8500,
      specs: { Couleur: "Marron" },
      avgRating: 4.2, reviewCount: 31, soldCount: 89, stock: 18, daysAgo: 12,
      description: "Sac à main tendance en simili-cuir, plusieurs compartiments, coloris variés." },

    { name: "Lunettes de Soleil Tendance", categorySlug: "mode-femme", brand: "Ray-Glam",
      price: 5000, originalPrice: 10000, badge: "SALE", isFlashSale: true, flashDiscount: 50, flashDays: 5,
      specs: { Couleur: "Noir" },
      avgRating: 4.0, reviewCount: 28, soldCount: 112, stock: 35, daysAgo: 4,
      description: "Lunettes de soleil unisexes, protection UV400, monture légère." },

    { name: "Collier Plaqué Or", categorySlug: "mode-femme", vendorKey: "fatou", brand: "BijouxCI",
      price: 7500, badge: "NEW",
      specs: { Couleur: "Doré" },
      avgRating: 4.5, reviewCount: 14, soldCount: 26, stock: 22, daysAgo: 2,
      description: "Collier plaqué or 18 carats, design fin, idéal pour toutes occasions." },

    // ─── Mode Homme ───
    { name: "Ensemble Pagne Homme Bazin", categorySlug: "mode-homme", vendorKey: "fatou", brand: "SuperPrix Fashion",
      price: 25000, originalPrice: 35000, badge: "SALE",
      specs: { Couleur: "Bleu", Tissu: "Bazin riche" },
      avgRating: 4.6, reviewCount: 9, soldCount: 21, stock: 12, daysAgo: 7,
      description: "Ensemble en bazin riche, finitions brodées, coupe traditionnelle." },

    { name: "Polo Homme Coton Premium", categorySlug: "mode-homme", vendorKey: "fatou", brand: "Dapper CI",
      price: 9000, badge: "NEW",
      specs: { Couleur: "Blanc", Tissu: "Coton" },
      avgRating: 4.3, reviewCount: 16, soldCount: 54, stock: 50, daysAgo: 3,
      description: "Polo homme en coton premium, coupe droite, disponible en plusieurs couleurs." },

    { name: "Jean Slim Homme", categorySlug: "mode-homme", brand: "Dapper CI",
      price: 13500, originalPrice: 18000, badge: "SALE",
      specs: { Couleur: "Bleu" },
      avgRating: 4.1, reviewCount: 22, soldCount: 67, stock: 28, daysAgo: 11,
      description: "Jean slim homme, denim stretch confortable, plusieurs tailles disponibles." },

    { name: "Sneakers Homme Sport", categorySlug: "mode-homme", brand: "Dapper CI",
      price: 17500, originalPrice: 25000, badge: "SALE", isFlashSale: true, flashDiscount: 30, flashDays: 3,
      specs: { Couleur: "Blanc" },
      avgRating: 4.4, reviewCount: 37, soldCount: 98, stock: 33, daysAgo: 5,
      description: "Sneakers de sport légères, semelle amortissante, idéales pour le quotidien." },

    { name: "Montre Classique Cuir Homme", categorySlug: "mode-homme", vendorKey: "fatou", brand: "Dapper CI",
      price: 16000, badge: "TOP",
      specs: { Couleur: "Marron" },
      avgRating: 4.5, reviewCount: 11, soldCount: 19, stock: 15, daysAgo: 14,
      description: "Montre classique avec bracelet en cuir véritable, mouvement quartz." },

    // ─── Maison & Cuisine ───
    { name: "Ventilateur de Table 40cm", categorySlug: "maison-cuisine", brand: "Midea",
      price: 18500, originalPrice: 22000, badge: "SALE",
      specs: { Couleur: "Blanc" },
      avgRating: 4.1, reviewCount: 67, soldCount: 289, stock: 22, daysAgo: 21,
      description: "Ventilateur de table silencieux, 3 vitesses, oscillation 90°." },

    { name: "Mixeur Blender 1.5L Binatone", categorySlug: "maison-cuisine", brand: "Binatone",
      price: 21000, originalPrice: 28000, badge: "SALE",
      specs: { Couleur: "Rouge" },
      avgRating: 4.2, reviewCount: 29, soldCount: 76, stock: 16, daysAgo: 10,
      description: "Mixeur blender 1.5L, lames en inox, idéal pour jus et smoothies." },

    { name: "Fer à Repasser Vapeur Philips", categorySlug: "maison-cuisine", brand: "Philips",
      price: 15500, badge: "NEW",
      specs: { Couleur: "Blanc" },
      avgRating: 4.4, reviewCount: 18, soldCount: 41, stock: 0, daysAgo: 1,
      description: "Fer à repasser vapeur Philips, semelle anti-adhésive, jet de vapeur puissant." },

    { name: "Climatiseur Split 1.5CV Midea", categorySlug: "maison-cuisine", brand: "Midea",
      price: 295000, originalPrice: 350000, badge: "SALE",
      specs: { Couleur: "Blanc" },
      avgRating: 4.6, reviewCount: 8, soldCount: 5, stock: 5, daysAgo: 23,
      description: "Climatiseur split 1.5CV Midea, économe en énergie, installation incluse." },

    { name: "Service de Casseroles Inox (5 pièces)", categorySlug: "maison-cuisine", brand: "Tefal",
      price: 32000,
      specs: { Couleur: "Argent" },
      avgRating: 4.5, reviewCount: 23, soldCount: 47, stock: 11, daysAgo: 16,
      description: "Set de 5 casseroles en inox, compatible tous feux dont induction." },

    { name: "Mug Thermique Inox 500ml", categorySlug: "maison-cuisine", brand: "Generic",
      price: 3500, originalPrice: 5000, badge: "SALE",
      specs: { Couleur: "Noir" },
      avgRating: 4.0, reviewCount: 12, soldCount: 88, stock: 80, daysAgo: 6,
      description: "Mug thermique en inox 500ml, garde la température 6h, étanche." },

    { name: "Lampe de Bureau LED", categorySlug: "maison-cuisine", brand: "Generic",
      price: 8500, badge: "NEW",
      specs: { Couleur: "Blanc" },
      avgRating: 4.3, reviewCount: 14, soldCount: 36, stock: 24, daysAgo: 4,
      description: "Lampe de bureau LED, 3 modes de luminosité, port USB intégré." },

    { name: "Tapis de Salon Moderne 160x230", categorySlug: "maison-cuisine", brand: "Generic",
      price: 28000, originalPrice: 40000, badge: "SALE",
      specs: { Couleur: "Beige" },
      avgRating: 4.4, reviewCount: 9, soldCount: 17, stock: 9, daysAgo: 18,
      description: "Tapis de salon moderne 160x230cm, motifs géométriques, doux et résistant." },

    // ─── Beauté & Santé ───
    { name: "Crème Hydratante Visage Karité", categorySlug: "beaute-sante", brand: "Shea Naturelle CI",
      price: 5500, badge: "NEW",
      specs: { Couleur: "Beige" },
      avgRating: 4.6, reviewCount: 38, soldCount: 121, stock: 45, daysAgo: 5,
      description: "Crème hydratante au beurre de karité pur, nourrit et protège la peau." },

    { name: "Sérum Vitamine C Éclat Nivea", categorySlug: "beaute-sante", brand: "Nivea",
      price: 9500, originalPrice: 14000, badge: "SALE", isFlashSale: true, flashDiscount: 32, flashDays: 2,
      specs: {},
      avgRating: 4.5, reviewCount: 27, soldCount: 84, stock: 28, daysAgo: 3,
      description: "Sérum vitamine C pour un teint éclatant, réduit les taches pigmentaires." },

    { name: "Palette de Maquillage 12 Couleurs", categorySlug: "beaute-sante", brand: "Huda Beauty",
      price: 13000, originalPrice: 20000, badge: "SALE",
      specs: { Couleur: "Rose" },
      avgRating: 4.3, reviewCount: 19, soldCount: 52, stock: 19, daysAgo: 9,
      description: "Palette de fards à paupières 12 couleurs, longue tenue, pigmentation intense." },

    { name: "Parfum Homme Bois Ambré 100ml", categorySlug: "beaute-sante", brand: "Lacoste",
      price: 27000, badge: "TOP",
      specs: { Couleur: "Marron" },
      avgRating: 4.7, reviewCount: 16, soldCount: 31, stock: 13, daysAgo: 12,
      description: "Eau de toilette homme aux notes boisées et ambrées, flacon 100ml." },

    // ─── Sport & Loisirs ───
    { name: "Tapis de Yoga Antidérapant", categorySlug: "sport-loisirs", brand: "Generic",
      price: 9000, originalPrice: 12000, badge: "SALE",
      specs: { Couleur: "Violet" },
      avgRating: 4.4, reviewCount: 21, soldCount: 58, stock: 38, daysAgo: 7,
      description: "Tapis de yoga antidérapant, épaisseur 6mm, sac de transport inclus." },

    { name: "Haltères Réglables 20kg (Paire)", categorySlug: "sport-loisirs", brand: "Generic",
      price: 35000, badge: "TOP",
      specs: { Couleur: "Noir" },
      avgRating: 4.6, reviewCount: 7, soldCount: 9, stock: 7, daysAgo: 20,
      description: "Paire d'haltères réglables jusqu'à 20kg chacun, idéal pour la musculation à domicile." },

    { name: "Ballon de Football Officiel", categorySlug: "sport-loisirs", brand: "Adidas",
      price: 12500, originalPrice: 17500, badge: "SALE",
      specs: { Couleur: "Blanc" },
      avgRating: 4.5, reviewCount: 24, soldCount: 73, stock: 26, daysAgo: 14,
      description: "Ballon de football taille 5, conforme aux normes officielles FIFA." },

    { name: "Maillot Équipe Nationale CI", categorySlug: "sport-loisirs", brand: "Puma",
      price: 18000, badge: "NEW",
      specs: { Couleur: "Orange" },
      avgRating: 4.7, reviewCount: 33, soldCount: 87, stock: 20, daysAgo: 2,
      description: "Maillot officiel de l'équipe nationale de Côte d'Ivoire, saison actuelle." },

    { name: "Manette Gamepad Bluetooth", categorySlug: "sport-loisirs", brand: "Generic",
      price: 11000, originalPrice: 16000, badge: "SALE",
      specs: { Couleur: "Noir" },
      avgRating: 4.2, reviewCount: 18, soldCount: 44, stock: 22, daysAgo: 8,
      description: "Manette de jeu Bluetooth compatible smartphone, tablette et PC." },

    // ─── Alimentation ───
    { name: "Pack Jus de Bissap 1L x6", categorySlug: "alimentation", brand: "SuperPrix Fresh",
      price: 7500,
      specs: {},
      avgRating: 4.5, reviewCount: 12, soldCount: 64, stock: 60, daysAgo: 5,
      description: "Pack de 6 bouteilles de jus de bissap artisanal, 1L chacune, sans conservateurs." },

    { name: "Café Moulu Premium 500g", categorySlug: "alimentation", brand: "Café Baoulé",
      price: 4500, originalPrice: 6000, badge: "SALE",
      specs: {},
      avgRating: 4.6, reviewCount: 21, soldCount: 97, stock: 55, daysAgo: 11,
      description: "Café moulu premium 100% arabica, torréfaction artisanale, 500g." },

    { name: "Huile Végétale 5L Dinor", categorySlug: "alimentation", brand: "Dinor",
      price: 8500,
      specs: {},
      avgRating: 4.4, reviewCount: 31, soldCount: 156, stock: 70, daysAgo: 9,
      description: "Huile végétale Dinor 5L, idéale pour la cuisine quotidienne." },

    { name: "Riz Parfumé 25kg Uncle Sam", categorySlug: "alimentation", brand: "Uncle Sam",
      price: 15500, originalPrice: 18000, badge: "SALE",
      specs: {},
      avgRating: 4.7, reviewCount: 44, soldCount: 203, stock: 40, daysAgo: 13,
      description: "Sac de riz parfumé 25kg, qualité supérieure, idéal pour les familles." },

    { name: "Attiéké Premium 1kg", categorySlug: "alimentation", brand: "Terroir CI",
      price: 2000,
      specs: {},
      avgRating: 4.6, reviewCount: 19, soldCount: 142, stock: 90, daysAgo: 4,
      description: "Attiéké traditionnel ivoirien, prêt à cuisiner, sachet de 1kg." },

    { name: "Épices Yassa Maison 200g", categorySlug: "alimentation", brand: "Terroir CI",
      price: 2500, badge: "NEW",
      specs: {},
      avgRating: 4.5, reviewCount: 9, soldCount: 38, stock: 65, daysAgo: 1,
      description: "Mélange d'épices maison pour yassa, recette traditionnelle, sachet 200g." },

    // ─── Modération admin (Maison Confort CI) ───
    { name: "Mixeur Plastique Konka 1L", categorySlug: "maison-cuisine", vendorKey: "maisonConfort", brand: "Konka",
      price: 12000,
      specs: { Couleur: "Blanc" },
      stock: 10, status: "PENDING", daysAgo: 0,
      description: "Mixeur plastique 1L, 2 vitesses, idéal pour petites préparations." },

    { name: "Set de Couverts Inox 24 pièces Konka", categorySlug: "maison-cuisine", vendorKey: "maisonConfort", brand: "Konka",
      price: 9500,
      specs: { Couleur: "Argent" },
      stock: 15, status: "PENDING", daysAgo: 0,
      description: "Set de 24 couverts en inox, coffret cadeau inclus." },

    { name: "Grille-Pain 2 Fentes Konka", categorySlug: "maison-cuisine", vendorKey: "maisonConfort", brand: "Konka",
      price: 8000,
      specs: { Couleur: "Noir" },
      stock: 5, status: "REJECTED", daysAgo: 0,
      description: "Grille-pain 2 fentes, fonction décongélation, ramasse-miettes amovible." },
  ];

  const productMap: Record<string, string> = {};
  const flashSales: { slug: string; discount: number; days: number }[] = [];

  for (const p of products) {
    const slug = slugify(p.name);
    const created = await prisma.product.upsert({
      where:  { slug },
      update: {},
      create: {
        name:            p.name,
        slug,
        categoryId:      catMap[p.categorySlug],
        vendorId:        p.vendorKey ? vendorMap[p.vendorKey] : null,
        brand:           p.brand,
        price:           p.price,
        originalPrice:   p.originalPrice ?? null,
        stock:           p.stock,
        badge:           p.badge ?? null,
        isFlashSale:     p.isFlashSale ?? false,
        flashSaleEndsAt: p.isFlashSale ? daysFromNow(p.flashDays ?? 3) : null,
        avgRating:       p.avgRating ?? 0,
        reviewCount:     p.reviewCount ?? 0,
        soldCount:       p.soldCount ?? 0,
        status:          p.status ?? "APPROVED",
        images:          [],
        description:     p.description,
        specs:           p.specs ?? {},
        createdAt:       daysAgo(p.daysAgo),
      },
    });
    productMap[slug] = created.id;

    if (p.isFlashSale) {
      flashSales.push({ slug, discount: p.flashDiscount ?? 10, days: p.flashDays ?? 3 });
    }
  }

  console.log(`Produits créés : ${products.length}.`);

  // ─── Ventes flash ──────────────────────────────────────────────────────────
  for (const f of flashSales) {
    await prisma.flashSale.upsert({
      where:  { productId: productMap[f.slug] },
      update: {},
      create: {
        productId: productMap[f.slug],
        discount:  f.discount,
        endsAt:    daysFromNow(f.days),
        active:    true,
      },
    });
  }

  console.log(`Ventes flash créées : ${flashSales.length}.`);

  // ─── Recalcul du nombre de produits par catégorie ────────────────────────────
  const allCategories = await prisma.category.findMany();
  for (const cat of allCategories) {
    const count = await prisma.product.count({ where: { categoryId: cat.id, status: "APPROVED" } });
    if (count !== cat.productCount) {
      await prisma.category.update({ where: { id: cat.id }, data: { productCount: count } });
    }
  }

  console.log("Compteurs de catégories mis à jour.");

  // ─── Avis clients ──────────────────────────────────────────────────────────
  interface ReviewSeed {
    slug: string;
    userId: string;
    rating: number;
    comment: string;
    verified: boolean;
    reply?: string;
  }

  const reviews: ReviewSeed[] = [
    { slug: "tecno-spark-20-pro", userId: userClient.id, rating: 5,
      comment: "Excellent téléphone, l'écran est magnifique et la batterie tient toute la journée !", verified: true },
    { slug: "tecno-spark-20-pro", userId: userIbrahim.id, rating: 4,
      comment: "Bon rapport qualité-prix, livraison rapide à Cocody.", verified: true,
      reply: "Merci pour votre confiance, n'hésitez pas à nous contacter en cas de besoin !" },

    { slug: "samsung-galaxy-a15", userId: userMarie.id, rating: 5,
      comment: "Très satisfaite, l'écran AMOLED est top et l'appareil photo est net.", verified: true },

    { slug: "itel-a70-128-go", userId: userYao.id, rating: 4,
      comment: "Parfait pour le prix, idéal pour un premier smartphone.", verified: true },
    { slug: "itel-a70-128-go", userId: userClient.id, rating: 3,
      comment: "Correct mais la batterie chauffe un peu en charge rapide.", verified: false },

    { slug: "robe-wax-ankara", userId: userMarie.id, rating: 5,
      comment: "Magnifique robe, tissu de très bonne qualité, je recommande !", verified: true,
      reply: "Merci beaucoup, ravie que la robe vous plaise !" },
    { slug: "robe-wax-ankara", userId: userClient.id, rating: 5,
      comment: "Très belle robe, les couleurs sont fidèles aux photos.", verified: true },

    { slug: "sac-a-main-cuir-pu", userId: userYao.id, rating: 4,
      comment: "Beau sac, bon rapport qualité prix, juste un peu petit.", verified: true },

    { slug: "ventilateur-de-table-40cm", userId: userIbrahim.id, rating: 4,
      comment: "Fonctionne bien, silencieux comme annoncé.", verified: true },

    { slug: "casque-bluetooth-jbl-tune-510bt", userId: userMarie.id, rating: 5,
      comment: "Son excellent, autonomie impressionnante !", verified: true },

    { slug: "ballon-de-football-officiel", userId: userYao.id, rating: 5,
      comment: "Très bon ballon, parfait pour les entraînements.", verified: true },
  ];

  for (const r of reviews) {
    await prisma.review.upsert({
      where: { userId_productId: { userId: r.userId, productId: productMap[r.slug] } },
      update: {},
      create: {
        userId:    r.userId,
        productId: productMap[r.slug],
        rating:    r.rating,
        comment:   r.comment,
        verified:  r.verified,
        reply:     r.reply ?? null,
      },
    });
  }

  console.log(`Avis créés : ${reviews.length}.`);

  // ─── Coupons ───────────────────────────────────────────────────────────────
  await prisma.coupon.upsert({
    where:  { code: "BIENVENUE10" },
    update: {},
    create: {
      code:     "BIENVENUE10",
      type:     "PERCENT",
      value:    10,
      minOrder: 3000,
      maxUses:  500,
      active:   true,
    },
  });

  await prisma.coupon.upsert({
    where:  { code: "KOUAME15" },
    update: {},
    create: {
      code:     "KOUAME15",
      vendorId: vendorKouame.id,
      type:     "PERCENT",
      value:    15,
      minOrder: 50000,
      maxUses:  100,
      active:   true,
    },
  });

  console.log("Coupons créés.");

  // ─── Commandes (toutes les valeurs de OrderStatus) ───────────────────────────
  interface OrderSeed {
    id: string;
    status: "PENDING_CASH" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURN_REQUESTED" | "CASH_REFUNDED";
    addressId: string;
    shippingMode?: "STANDARD" | "EXPRESS" | "RELAY";
    couponCode?: string;
    items: { slug: string; quantity: number; unitPrice: number }[];
    subtotal: number;
    shipping: number;
    discount: number;
    total: number;
    daysAgo: number;
  }

  const orders: OrderSeed[] = [
    {
      id: "order-seed-001", status: "DELIVERED", addressId: addrDomicile.id,
      items: [
        { slug: "tecno-spark-20-pro", quantity: 1, unitPrice: 89000 },
        { slug: "coque-silicone-iphone-13", quantity: 2, unitPrice: 3500 },
      ],
      subtotal: 96000, shipping: 0, discount: 0, total: 96000, daysAgo: 20,
    },
    {
      id: "order-seed-002", status: "DELIVERED", addressId: addrDomicile.id, couponCode: "BIENVENUE10",
      items: [
        { slug: "robe-wax-ankara", quantity: 1, unitPrice: 12500 },
        { slug: "sac-a-main-cuir-pu", quantity: 1, unitPrice: 8500 },
      ],
      subtotal: 21000, shipping: 0, discount: 2100, total: 18900, daysAgo: 15,
    },
    {
      id: "order-seed-003", status: "SHIPPED", addressId: addrBureau.id, shippingMode: "EXPRESS",
      items: [
        { slug: "casque-bluetooth-jbl-tune-510bt", quantity: 1, unitPrice: 22000 },
      ],
      subtotal: 22000, shipping: 3500, discount: 0, total: 25500, daysAgo: 5,
    },
    {
      id: "order-seed-004", status: "PROCESSING", addressId: addrDomicile.id,
      items: [
        { slug: "ventilateur-de-table-40cm", quantity: 1, unitPrice: 18500 },
        { slug: "creme-hydratante-visage-karite", quantity: 2, unitPrice: 5500 },
      ],
      subtotal: 29500, shipping: 0, discount: 0, total: 29500, daysAgo: 2,
    },
    {
      id: "order-seed-005", status: "CONFIRMED", addressId: addrDomicile.id,
      items: [
        { slug: "mug-thermique-inox-500ml", quantity: 1, unitPrice: 3500 },
      ],
      subtotal: 3500, shipping: 1500, discount: 0, total: 5000, daysAgo: 1,
    },
    {
      id: "order-seed-006", status: "PENDING_CASH", addressId: addrDomicile.id,
      items: [
        { slug: "montre-connectee-oraimo-watch-2", quantity: 1, unitPrice: 28000 },
      ],
      subtotal: 28000, shipping: 0, discount: 0, total: 28000, daysAgo: 0,
    },
    {
      id: "order-seed-007", status: "CANCELLED", addressId: addrDomicile.id,
      items: [
        { slug: "lunettes-de-soleil-tendance", quantity: 1, unitPrice: 5000 },
      ],
      subtotal: 5000, shipping: 0, discount: 0, total: 5000, daysAgo: 10,
    },
    {
      id: "order-seed-008", status: "RETURN_REQUESTED", addressId: addrDomicile.id,
      items: [
        { slug: "service-de-casseroles-inox-5-pieces", quantity: 1, unitPrice: 32000 },
      ],
      subtotal: 32000, shipping: 0, discount: 0, total: 32000, daysAgo: 8,
    },
    {
      id: "order-seed-009", status: "CASH_REFUNDED", addressId: addrDomicile.id,
      items: [
        { slug: "manette-gamepad-bluetooth", quantity: 1, unitPrice: 11000 },
      ],
      subtotal: 11000, shipping: 0, discount: 0, total: 11000, daysAgo: 12,
    },
  ];

  for (const o of orders) {
    await prisma.order.upsert({
      where:  { id: o.id },
      update: {},
      create: {
        id:           o.id,
        userId:       userClient.id,
        addressId:    o.addressId,
        status:       o.status,
        shippingMode: o.shippingMode ?? "STANDARD",
        couponCode:   o.couponCode ?? null,
        subtotal:     o.subtotal,
        shipping:     o.shipping,
        discount:     o.discount,
        total:        o.total,
        createdAt:    daysAgo(o.daysAgo),
        items: {
          create: o.items.map((it) => ({
            productId: productMap[it.slug],
            quantity:  it.quantity,
            unitPrice: it.unitPrice,
          })),
        },
      },
    });
  }

  console.log(`Commandes créées : ${orders.length}.`);

  // ─── Retours & litige (SAV) ───────────────────────────────────────────────────
  await prisma.return.upsert({
    where:  { id: "return-seed-001" },
    update: {},
    create: {
      id:      "return-seed-001",
      orderId: "order-seed-008",
      reason:  "Le produit reçu est différent de celui commandé (couleur incorrecte).",
      status:  "REQUESTED",
      notes:   "Le client souhaite un remboursement ou un échange.",
    },
  });

  await prisma.return.upsert({
    where:  { id: "return-seed-002" },
    update: {},
    create: {
      id:      "return-seed-002",
      orderId: "order-seed-009",
      reason:  "Manette défectueuse, ne se connecte pas en Bluetooth.",
      status:  "REFUNDED",
      notes:   "Remboursement cash effectué par le livreur lors du retour.",
    },
  });

  await prisma.dispute.upsert({
    where:  { id: "dispute-seed-001" },
    update: {},
    create: {
      id:          "dispute-seed-001",
      userId:      userClient.id,
      orderId:     "order-seed-008",
      subject:     "Produit non conforme à la commande",
      description: "J'ai reçu un service de casseroles avec une couleur différente de celle affichée sur le site. Je souhaite un échange ou un remboursement rapide.",
      status:      "OPEN",
    },
  });

  console.log("Retours et litige créés.");

  // ─── Newsletter ────────────────────────────────────────────────────────────
  const newsletterEmails = [
    "fan.superprix@gmail.com",
    "abonne.test@yahoo.fr",
    "promo.ci@outlook.com",
    "client.fidele@lesuperprix.com",
    "newsletter.demo@lesuperprix.com",
  ];

  for (const email of newsletterEmails) {
    await prisma.newsletterSubscriber.upsert({
      where:  { email },
      update: {},
      create: { email, active: true },
    });
  }

  console.log("Abonnés newsletter créés.");
  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
