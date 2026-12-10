/**
 * Purge des données de démonstration (seed) — passage en production.
 *
 * Supprime :
 *   - TOUS les produits (+ ventes flash, avis, paniers, favoris, lignes de commande)
 *   - TOUTES les commandes (+ retours, litiges), car elles référencent les produits supprimés
 *   - Les 7 comptes de démo (+ leurs vendeurs, adresses, paniers, favoris)
 *   - Les coupons BIENVENUE10 et KOUAME15
 *   - Les 5 abonnés newsletter fictifs
 *
 * Conserve : catégories, zones de livraison, bannières, compte admin@lesuperprix.com,
 *            tous les autres comptes, vendeurs et abonnés.
 *
 * Usage :
 *   npx tsx prisma/purge-demo.ts             → simulation : affiche ce qui serait supprimé
 *   npx tsx prisma/purge-demo.ts --confirm   → suppression réelle (transaction unique)
 *
 * Option : ADMIN_NEW_PASSWORD="..." remplace le mot de passe de admin@lesuperprix.com.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_EMAILS = [
  "client@lesuperprix.com",
  "vendeur@lesuperprix.com",
  "ibrahim@lesuperprix.com",
  "marie@lesuperprix.com",
  "yao@lesuperprix.com",
  "fatou@lesuperprix.com",
  "maisonconfort@lesuperprix.com",
];

const DEMO_COUPONS = ["BIENVENUE10", "KOUAME15"];

const DEMO_NEWSLETTER = [
  "fan.superprix@gmail.com",
  "abonne.test@yahoo.fr",
  "promo.ci@outlook.com",
  "client.fidele@lesuperprix.com",
  "newsletter.demo@lesuperprix.com",
];

const ADMIN_EMAIL = "admin@lesuperprix.com";

async function main() {
  const confirm = process.argv.includes("--confirm");
  const newAdminPassword = process.env.ADMIN_NEW_PASSWORD;

  const demoUsers = await prisma.user.findMany({
    where: { email: { in: DEMO_EMAILS } },
    select: { id: true, email: true, vendor: { select: { id: true, shopName: true } } },
  });
  const demoUserIds = demoUsers.map((u) => u.id);
  const demoVendorIds = demoUsers.flatMap((u) => (u.vendor ? [u.vendor.id] : []));

  // Commandes passées par de vrais clients (hors comptes démo) : signalées à part
  const realOrders = await prisma.order.count({ where: { userId: { notIn: demoUserIds } } });

  // Vendeurs hors démo qui seraient touchés (leurs produits disparaissent, eux restent)
  const otherVendors = await prisma.vendor.findMany({
    where: { id: { notIn: demoVendorIds } },
    select: { shopName: true, _count: { select: { products: true } } },
  });

  const counts = {
    "Produits":                 await prisma.product.count(),
    "Ventes flash":             await prisma.flashSale.count(),
    "Avis":                     await prisma.review.count(),
    "Articles de panier":       await prisma.cartItem.count(),
    "Favoris":                  await prisma.wishlist.count(),
    "Commandes (total)":        await prisma.order.count(),
    "  dont vrais clients":     realOrders,
    "Lignes de commande":       await prisma.orderItem.count(),
    "Retours":                  await prisma.return.count(),
    "Litiges":                  await prisma.dispute.count(),
    "Comptes démo":             demoUsers.length,
    "Vendeurs démo":            demoVendorIds.length,
    "Coupons démo":             await prisma.coupon.count({ where: { code: { in: DEMO_COUPONS } } }),
    "Coupons des vendeurs démo": await prisma.coupon.count({
      where: { vendorId: { in: demoVendorIds }, code: { notIn: DEMO_COUPONS } },
    }),
    "Abonnés newsletter démo":  await prisma.newsletterSubscriber.count({
      where: { email: { in: DEMO_NEWSLETTER } },
    }),
  };

  console.log(confirm ? "\n=== SUPPRESSION RÉELLE ===\n" : "\n=== SIMULATION (rien n'est supprimé) ===\n");
  console.table(counts);
  console.log("Comptes démo trouvés :", demoUsers.map((u) => u.email).join(", ") || "aucun");
  console.log("Vendeurs démo :", demoUsers.flatMap((u) => (u.vendor ? [u.vendor.shopName] : [])).join(", ") || "aucun");
  if (otherVendors.length) {
    console.log("\n⚠️  Vendeurs NON démo conservés (leurs produits seront supprimés) :");
    otherVendors.forEach((v) => console.log(`   - ${v.shopName} (${v._count.products} produits)`));
  }
  if (realOrders > 0) {
    console.log(`\n⚠️  ${realOrders} commande(s) de vrais clients seront supprimées avec les produits.`);
  }

  if (!confirm) {
    console.log("\nRelancez avec --confirm pour supprimer.\n");
    return;
  }

  let adminHash: string | null = null;
  if (newAdminPassword) {
    if (newAdminPassword.length < 12) throw new Error("ADMIN_NEW_PASSWORD : 12 caractères minimum.");
    const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL }, select: { id: true } });
    if (!admin) throw new Error(`${ADMIN_EMAIL} introuvable.`);
    adminHash = await bcrypt.hash(newAdminPassword, 12);
  }

  await prisma.$transaction(async (tx) => {
    // 1. Tout ce qui dépend des produits et des commandes
    await tx.flashSale.deleteMany();
    await tx.review.deleteMany();
    await tx.cartItem.deleteMany();
    await tx.wishlist.deleteMany();
    await tx.return.deleteMany();
    await tx.dispute.deleteMany();
    await tx.orderItem.deleteMany();
    await tx.order.deleteMany();

    // 2. Catalogue
    await tx.product.deleteMany();
    await tx.category.updateMany({ data: { productCount: 0 } });

    // 3. Coupons démo + coupons rattachés aux vendeurs démo
    await tx.coupon.deleteMany({
      where: { OR: [{ code: { in: DEMO_COUPONS } }, { vendorId: { in: demoVendorIds } }] },
    });

    // 4. Vendeurs et comptes démo (adresses, panier, favoris : cascade)
    await tx.vendor.deleteMany({ where: { id: { in: demoVendorIds } } });
    await tx.user.deleteMany({ where: { id: { in: demoUserIds } } });

    // 5. Newsletter fictive
    await tx.newsletterSubscriber.deleteMany({ where: { email: { in: DEMO_NEWSLETTER } } });

    // 6. Mot de passe admin (optionnel)
    if (adminHash) {
      await tx.user.update({ where: { email: ADMIN_EMAIL }, data: { passwordHash: adminHash } });
    }
  }, { timeout: 60_000 });

  console.log("\n✅ Données de démonstration supprimées.");
  console.log(
    adminHash
      ?`✅ Mot de passe de ${ADMIN_EMAIL} mis à jour.`
      : `⚠️  ${ADMIN_EMAIL} a toujours le mot de passe du seed : changez-le (ADMIN_NEW_PASSWORD).`
  );
}

main()
  .catch((e) => {
    console.error("\n❌ Échec — aucune donnée n'a été modifiée (transaction annulée).\n", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
