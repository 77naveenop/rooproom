import { PrismaClient, ProductStatus, ChannelStatus, AffiliateStatus, DiscountType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ROOPROOM database...');

  // 1. Permissions & Roles
  const permissionsData = [
    { code: 'dashboard:read', module: 'dashboard', description: 'View executive dashboard' },
    { code: 'products:manage', module: 'products', description: 'Create, update, archive products' },
    { code: 'categories:manage', module: 'categories', description: 'Manage categories' },
    { code: 'inventory:manage', module: 'inventory', description: 'Adjust inventory and view movements' },
    { code: 'orders:manage', module: 'orders', description: 'Manage orders, shipments, returns' },
    { code: 'payments:manage', module: 'payments', description: 'View and reconcile payments & refunds' },
    { code: 'customers:read', module: 'customers', description: 'View customer profiles and history' },
    { code: 'custom_requests:manage', module: 'custom_requests', description: 'Quote and manage custom requests' },
    { code: 'affiliates:manage', module: 'affiliates', description: 'Approve affiliates, commissions, payouts' },
    { code: 'marketing:manage', module: 'marketing', description: 'Manage coupons and campaigns' },
    { code: 'channels:manage', module: 'channels', description: 'Manage omnichannel connectors and mappings' },
    { code: 'reports:read', module: 'reports', description: 'View and export business reports' },
    { code: 'settings:manage', module: 'settings', description: 'Update store settings' },
    { code: 'staff:manage', module: 'staff', description: 'Manage staff roles and view audit logs' },
  ];

  for (const perm of permissionsData) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: perm,
      create: perm,
    });
  }

  const allPerms = await prisma.permission.findMany();

  const ownerRole = await prisma.role.upsert({
    where: { slug: 'owner' },
    update: {},
    create: {
      name: 'Owner',
      slug: 'owner',
      description: 'Full access to ROOPROOM platform and business controls',
      isSystem: true,
    },
  });

  const opsRole = await prisma.role.upsert({
    where: { slug: 'operations-manager' },
    update: {},
    create: {
      name: 'Operations Manager',
      slug: 'operations-manager',
      description: 'Manages catalogue, inventory, orders, and channels',
      isSystem: true,
    },
  });

  const customerRole = await prisma.role.upsert({
    where: { slug: 'customer' },
    update: {},
    create: {
      name: 'Customer',
      slug: 'customer',
      description: 'Standard ROOPROOM shopper account',
      isSystem: true,
    },
  });

  for (const p of allPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: ownerRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: ownerRole.id, permissionId: p.id },
    });
  }

  const opsPermCodes = new Set([
    'dashboard:read',
    'products:manage',
    'categories:manage',
    'inventory:manage',
    'orders:manage',
    'custom_requests:manage',
    'channels:manage',
    'reports:read',
  ]);
  for (const p of allPerms.filter((item) => opsPermCodes.has(item.code))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: opsRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: opsRole.id, permissionId: p.id },
    });
  }

  // 2. Demo Users (Admin, Customer, Creator)
  const adminPassword = await bcrypt.hash('RooproomAdmin@2026', 10);
  const customerPassword = await bcrypt.hash('RooproomUser@2026', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'owner@rooproom.com' },
    update: {},
    create: {
      email: 'owner@rooproom.com',
      phone: '+919800000001',
      name: 'Subhi',
      passwordHash: adminPassword,
      emailVerified: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: ownerRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: ownerRole.id },
  });

  const customerUser = await prisma.user.upsert({
    where: { email: 'meera@example.com' },
    update: {},
    create: {
      email: 'meera@example.com',
      phone: '+919800000002',
      name: 'Meera Nair',
      passwordHash: customerPassword,
      emailVerified: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: customerUser.id, roleId: customerRole.id } },
    update: {},
    create: { userId: customerUser.id, roleId: customerRole.id },
  });
  await prisma.customerProfile.upsert({
    where: { userId: customerUser.id },
    update: {},
    create: { userId: customerUser.id, marketingOptIn: true, loyaltyTier: 'GOLD' },
  });
  await prisma.wishlist.upsert({
    where: { userId: customerUser.id },
    update: {},
    create: { userId: customerUser.id },
  });

  const existingAddr = await prisma.address.findFirst({ where: { userId: customerUser.id } });
  if (!existingAddr) {
    await prisma.address.create({
      data: {
        userId: customerUser.id,
        label: 'Home',
        recipientName: 'Meera Nair',
        phone: '+919800000002',
        line1: '24, Lotus Enclave, Indiranagar 100ft Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
        isDefault: true,
      },
    });
  }

  const creatorUser = await prisma.user.upsert({
    where: { email: 'kavya.creator@example.com' },
    update: {},
    create: {
      email: 'kavya.creator@example.com',
      phone: '+919800000003',
      name: 'Kavya Kapoor',
      passwordHash: customerPassword,
      emailVerified: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: creatorUser.id, roleId: customerRole.id } },
    update: {},
    create: { userId: creatorUser.id, roleId: customerRole.id },
  });

  // 3. Default Inventory Location
  console.log('Seed progress: roles & users ready, seeding categories & products...');
  const mainWarehouse = await prisma.inventoryLocation.upsert({
    where: { code: 'JPR-MAIN' },
    update: {},
    create: {
      code: 'JPR-MAIN',
      name: 'Jaipur Studio & Fulfilment Hub',
      address: 'C-Scheme, Jaipur, Rajasthan 302001',
      isDefault: true,
      isActive: true,
    },
  });

  // 4. Categories (5 launch categories)
  const categoriesSeed = [
    {
      name: 'Scrunchies',
      slug: 'scrunchies',
      description: 'Silk, satin, handblock floral and festive fabric scrunchies gentle on every hair texture.',
      imageUrl: '/images/cat-scrunchies.svg',
      sortOrder: 1,
    },
    {
      name: 'Hair Pins',
      slug: 'hair-pins',
      description: 'Minimal pearls, delicate motifs and antique gold hair pins crafted for effortless styling.',
      imageUrl: '/images/cat-hair-pins.svg',
      sortOrder: 2,
    },
    {
      name: 'Hair Bands',
      slug: 'hair-bands',
      description: 'Plush padded, hand-embroidered and traditional printed headbands for all-day comfort.',
      imageUrl: '/images/cat-hair-bands.svg',
      sortOrder: 3,
    },
    {
      name: 'Hair Clips',
      slug: 'hair-clips',
      description: 'Sculptural claw clips, bow clips and everyday decorative clips in warm earthy finishes.',
      imageUrl: '/images/cat-hair-clips.svg',
      sortOrder: 4,
    },
    {
      name: 'Gift Sets',
      slug: 'gift-sets',
      description: 'Curated traditional and contemporary accessory boxes ready for gifting & celebrations.',
      imageUrl: '/images/cat-gift-sets.svg',
      sortOrder: 5,
    },
  ];

  const categoryMap: Record<string, string> = {};
  for (const cat of categoriesSeed) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
    categoryMap[cat.slug] = saved.id;
  }

  // 5. 15 Sample Products
  const productsSeed = [
    {
      sku: 'RR-SCR-001',
      name: 'Mulberry Satin Scrunchie',
      slug: 'mulberry-satin-scrunchie',
      categorySlug: 'scrunchies',
      shortDescription: 'Lustrous anti-frizz satin scrunchie in warm boutique tones.',
      description: 'Sample Data — Hand-finished mulberry satin scrunchie designed to prevent hair breakage and creasing while elevating everyday buns and ponytails.',
      materialCare: 'Poly-silk satin blend. Hand wash cold with mild detergent; air dry flat.',
      baseCostPrice: 65,
      sellingPrice: 199,
      mrp: 249,
      compareAtPrice: 249,
      weightGrams: 25,
      tags: ['scrunchie', 'satin', 'everyday', 'bestseller'],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      imageUrl: '/images/prod-satin-scrunchie.svg',
      variants: [
        { sku: 'RR-SCR-001-IVR', title: 'Warm Ivory', colorName: 'Warm Ivory', colorHex: '#F8F5F0', stock: 45 },
        { sku: 'RR-SCR-001-ROS', title: 'Dusty Rose', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 38 },
        { sku: 'RR-SCR-001-ESP', title: 'Deep Espresso', colorName: 'Deep Espresso', colorHex: '#352D2B', stock: 30 },
      ],
    },
    {
      sku: 'RR-SCR-002',
      name: 'Bagh Floral Cotton Scrunchie',
      slug: 'bagh-floral-cotton-scrunchie',
      categorySlug: 'scrunchies',
      shortDescription: 'Breathable hand-printed floral cotton scrunchie inspired by Indian block prints.',
      description: 'Sample Data — Soft cambric cotton featuring delicate botanical motifs inspired by Jaipur artisan prints.',
      materialCare: '100% Cotton. Gentle cold wash.',
      baseCostPrice: 70,
      sellingPrice: 229,
      mrp: 279,
      compareAtPrice: 279,
      weightGrams: 28,
      tags: ['scrunchie', 'floral', 'cotton', 'block-print'],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: false,
      imageUrl: '/images/prod-floral-scrunchie.svg',
      variants: [
        { sku: 'RR-SCR-002-TER', title: 'Terracotta Bloom', colorName: 'Terracotta', colorHex: '#8B6255', stock: 32 },
        { sku: 'RR-SCR-002-SND', title: 'Soft Sand Floral', colorName: 'Soft Sand', colorHex: '#EAE2D8', stock: 26 },
      ],
    },
    {
      sku: 'RR-SCR-003',
      name: 'Banarasi Brocade Traditional Scrunchie',
      slug: 'banarasi-brocade-traditional-scrunchie',
      categorySlug: 'scrunchies',
      shortDescription: 'Festive zari-woven fabric scrunchie with subtle champagne shimmer.',
      description: 'Sample Data — Crafted with heritage-inspired woven brocade and soft inner elastic for festive mornings, mehendi functions, and ethnic wear.',
      materialCare: 'Woven brocade blend. Spot clean only; store in pouch.',
      baseCostPrice: 95,
      sellingPrice: 299,
      mrp: 349,
      compareAtPrice: 349,
      weightGrams: 35,
      tags: ['scrunchie', 'traditional', 'festive', 'zari'],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      imageUrl: '/images/prod-traditional-scrunchie.svg',
      variants: [
        { sku: 'RR-SCR-003-GLD', title: 'Champagne Gold', colorName: 'Champagne Gold', colorHex: '#D3B77D', stock: 24 },
        { sku: 'RR-SCR-003-ROS', title: 'Rose Zari', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 18 },
      ],
    },
    {
      sku: 'RR-PIN-004',
      name: 'Moti Pearl Hair Pin Set (Set of 4)',
      slug: 'moti-pearl-hair-pin-set',
      categorySlug: 'hair-pins',
      shortDescription: 'Luminous faux-pearl bobby and side pins on antique gold finish.',
      description: 'Sample Data — Four minimalist pearl hair pins that pair seamlessly with sleek buns, loose curls, and saree drapes.',
      materialCare: 'Brass alloy with champagne gold plating & resin pearls. Keep dry.',
      baseCostPrice: 110,
      sellingPrice: 349,
      mrp: 429,
      compareAtPrice: 429,
      weightGrams: 40,
      tags: ['hair-pins', 'pearl', 'bridal', 'minimal'],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      imageUrl: '/images/prod-pearl-pins.svg',
      variants: [
        { sku: 'RR-PIN-004-GLD', title: 'Pearl & Champagne Gold', colorName: 'Champagne Gold', colorHex: '#D3B77D', stock: 40 },
      ],
    },
    {
      sku: 'RR-PIN-005',
      name: 'Gulab Enamel Floral Hair Pins',
      slug: 'gulab-enamel-floral-hair-pins',
      categorySlug: 'hair-pins',
      shortDescription: 'Hand-enamelled dusty rose blossoms on delicate gold pins.',
      description: 'Sample Data — Pair of romantic rose-enamel hair pins crafted for effortless festive styling and intimate celebrations.',
      materialCare: 'Enamelled alloy. Avoid direct perfume spray.',
      baseCostPrice: 95,
      sellingPrice: 319,
      mrp: 399,
      compareAtPrice: 399,
      weightGrams: 32,
      tags: ['hair-pins', 'floral', 'enamel'],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      imageUrl: '/images/prod-floral-pins.svg',
      variants: [
        { sku: 'RR-PIN-005-ROS', title: 'Dusty Rose', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 28 },
        { sku: 'RR-PIN-005-IVR', title: 'Ivory Blossom', colorName: 'Warm Ivory', colorHex: '#F8F5F0', stock: 22 },
      ],
    },
    {
      sku: 'RR-PIN-006',
      name: 'Jhumar Decorative Gold Hair Pins',
      slug: 'jhumar-decorative-gold-hair-pins',
      categorySlug: 'hair-pins',
      shortDescription: 'Sculpted traditional motif hair pins in brushed matte gold.',
      description: 'Sample Data — Subtle heritage-inspired gold pins that hold braided and twisted hairstyles gracefully.',
      materialCare: 'Matte gold-toned brass. Wipe with soft dry cloth.',
      baseCostPrice: 120,
      sellingPrice: 379,
      mrp: 449,
      compareAtPrice: 449,
      weightGrams: 42,
      tags: ['hair-pins', 'gold', 'traditional'],
      isFeatured: false,
      isNewArrival: false,
      isBestSeller: false,
      imageUrl: '/images/prod-gold-pins.svg',
      variants: [
        { sku: 'RR-PIN-006-GLD', title: 'Antique Champagne', colorName: 'Champagne Gold', colorHex: '#D3B77D', stock: 19 },
      ],
    },
    {
      sku: 'RR-BND-007',
      name: 'Velvet Cloud Padded Hair Band',
      slug: 'velvet-cloud-padded-hair-band',
      categorySlug: 'hair-bands',
      shortDescription: 'Cushioned zero-pinch headband wrapped in plush velvet.',
      description: 'Sample Data — Sculptural padded silhouette with soft micro-velvet finish designed for all-day comfort behind the ears.',
      materialCare: 'Micro-velvet over flexible core. Spot clean.',
      baseCostPrice: 130,
      sellingPrice: 399,
      mrp: 499,
      compareAtPrice: 499,
      weightGrams: 75,
      tags: ['hair-band', 'padded', 'velvet', 'bestseller'],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      imageUrl: '/images/prod-padded-band.svg',
      variants: [
        { sku: 'RR-BND-007-ESP', title: 'Deep Espresso', colorName: 'Deep Espresso', colorHex: '#352D2B', stock: 25 },
        { sku: 'RR-BND-007-TER', title: 'Terracotta Brown', colorName: 'Terracotta', colorHex: '#8B6255', stock: 21 },
        { sku: 'RR-BND-007-ROS', title: 'Dusty Rose', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 17 },
      ],
    },
    {
      sku: 'RR-BND-008',
      name: 'Zardozi Embroidered Hair Band',
      slug: 'zardozi-embroidered-hair-band',
      categorySlug: 'hair-bands',
      shortDescription: 'Artisanal threadwork & micro-bead embroidered headband.',
      description: 'Sample Data — Delicate hand-guided embroidery on raw silk fabric, bringing traditional Indian craft to modern silhouettes.',
      materialCare: 'Raw silk & metallic thread. Store flat in dust bag.',
      baseCostPrice: 185,
      sellingPrice: 549,
      mrp: 649,
      compareAtPrice: 649,
      weightGrams: 80,
      tags: ['hair-band', 'embroidered', 'festive', 'craft'],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: false,
      imageUrl: '/images/prod-embroidered-band.svg',
      variants: [
        { sku: 'RR-BND-008-IVR', title: 'Ivory & Gold Thread', colorName: 'Warm Ivory', colorHex: '#F8F5F0', stock: 14 },
        { sku: 'RR-BND-008-TER', title: 'Terracotta & Champagne', colorName: 'Terracotta', colorHex: '#8B6255', stock: 8 },
      ],
    },
    {
      sku: 'RR-BND-009',
      name: 'Jaipur Knot Printed Hair Band',
      slug: 'jaipur-knot-printed-hair-band',
      categorySlug: 'hair-bands',
      shortDescription: 'Top-knot fabric headband in timeless traditional motifs.',
      description: 'Sample Data — Lightweight cotton-linen knotted headband that adds effortless charm to casual kurtis and summer dresses.',
      materialCare: 'Cotton linen blend. Hand wash cold.',
      baseCostPrice: 105,
      sellingPrice: 329,
      mrp: 399,
      compareAtPrice: 399,
      weightGrams: 55,
      tags: ['hair-band', 'printed', 'everyday'],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      imageUrl: '/images/prod-printed-band.svg',
      variants: [
        { sku: 'RR-BND-009-SND', title: 'Sand Paisley', colorName: 'Soft Sand', colorHex: '#EAE2D8', stock: 30 },
        { sku: 'RR-BND-009-ROS', title: 'Rosewood Print', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 24 },
      ],
    },
    {
      sku: 'RR-CLP-010',
      name: 'Kamal Matte Floral Claw Clip',
      slug: 'kamal-matte-floral-claw-clip',
      categorySlug: 'hair-clips',
      shortDescription: 'Soft-touch floral silhouette claw clip with strong spring hold.',
      description: 'Sample Data — Sculpted lotus-inspired matte claw clip crafted from durable cellulose acetate with rounded teeth for snag-free grip.',
      materialCare: 'Cellulose acetate & steel spring. Wipe clean.',
      baseCostPrice: 95,
      sellingPrice: 299,
      mrp: 369,
      compareAtPrice: 369,
      weightGrams: 48,
      tags: ['claw-clip', 'floral', 'hair-clips', 'bestseller'],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      imageUrl: '/images/prod-floral-claw.svg',
      variants: [
        { sku: 'RR-CLP-010-ROS', title: 'Dusty Rose Matte', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 42 },
        { sku: 'RR-CLP-010-IVR', title: 'Ivory Cream', colorName: 'Warm Ivory', colorHex: '#F8F5F0', stock: 36 },
      ],
    },
    {
      sku: 'RR-CLP-011',
      name: 'Atelier Tortoise Premium Claw Clip',
      slug: 'atelier-tortoise-premium-claw-clip',
      categorySlug: 'hair-clips',
      shortDescription: 'Architectural acetate claw clip for thick & long hair.',
      description: 'Sample Data — High-tension French-style large claw clip in warm espresso tortoiseshell acetate.',
      materialCare: 'Cellulose acetate. Keep away from excess heat.',
      baseCostPrice: 125,
      sellingPrice: 389,
      mrp: 459,
      compareAtPrice: 459,
      weightGrams: 55,
      tags: ['claw-clip', 'acetate', 'minimal', 'bestseller'],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      imageUrl: '/images/prod-premium-claw.svg',
      variants: [
        { sku: 'RR-CLP-011-ESP', title: 'Warm Tortoise', colorName: 'Deep Espresso', colorHex: '#352D2B', stock: 33 },
        { sku: 'RR-CLP-011-GLD', title: 'Amber Champagne', colorName: 'Champagne Gold', colorHex: '#D3B77D', stock: 22 },
      ],
    },
    {
      sku: 'RR-CLP-012',
      name: 'Kundan & Pearl Decorative Clip Set',
      slug: 'kundan-pearl-decorative-clip-set',
      categorySlug: 'hair-clips',
      shortDescription: 'Pair of statement alligator clips with delicate pearl borders.',
      description: 'Sample Data — Refined decorative side clips uniting soft ivory pearls and traditional Indian geometric framing.',
      materialCare: 'Plated alloy & faux pearls. Store in dry pouch.',
      baseCostPrice: 135,
      sellingPrice: 429,
      mrp: 499,
      compareAtPrice: 499,
      weightGrams: 46,
      tags: ['hair-clips', 'decorative', 'festive'],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      imageUrl: '/images/prod-decorative-clips.svg',
      variants: [
        { sku: 'RR-CLP-012-GLD', title: 'Champagne Pearl', colorName: 'Champagne Gold', colorHex: '#D3B77D', stock: 20 },
      ],
    },
    {
      sku: 'RR-CLP-013',
      name: 'Silk Organza Bow Hair Clip',
      slug: 'silk-organza-bow-hair-clip',
      categorySlug: 'hair-clips',
      shortDescription: 'Airy long-tail organza bow on a velvet-lined alligator clip.',
      description: 'Sample Data — Romantic, weightless silk-organza bow clip ideal for half-up styles and low braided looks.',
      materialCare: 'Silk organza. Steam lightly on low.',
      baseCostPrice: 88,
      sellingPrice: 279,
      mrp: 349,
      compareAtPrice: 349,
      weightGrams: 30,
      tags: ['bow', 'hair-clips', 'organza', 'feminine'],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      imageUrl: '/images/prod-bow-clip.svg',
      variants: [
        { sku: 'RR-CLP-013-IVR', title: 'Warm Ivory', colorName: 'Warm Ivory', colorHex: '#F8F5F0', stock: 29 },
        { sku: 'RR-CLP-013-ROS', title: 'Dusty Rose', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 27 },
      ],
    },
    {
      sku: 'RR-SET-014',
      name: 'Utsav Traditional Hair Accessory Set',
      slug: 'utsav-traditional-hair-accessory-set',
      categorySlug: 'gift-sets',
      shortDescription: 'Curated 4-piece ethnic set: brocade scrunchie, pearl pins & gajra clip.',
      description: 'Sample Data — Thoughtfully curated festive set crafted for bridesmaids, haldi-mehendi celebrations, and timeless gifting.',
      materialCare: 'Mixed textile & brass alloy. Store in the included keepsake box.',
      baseCostPrice: 310,
      sellingPrice: 899,
      mrp: 1099,
      compareAtPrice: 1099,
      weightGrams: 160,
      tags: ['gift-set', 'traditional', 'wedding', 'bestseller'],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      imageUrl: '/images/prod-traditional-set.svg',
      variants: [
        { sku: 'RR-SET-014-GLD', title: 'Champagne Festive', colorName: 'Champagne Gold', colorHex: '#D3B77D', stock: 16 },
        { sku: 'RR-SET-014-TER', title: 'Terracotta Heritage', colorName: 'Terracotta', colorHex: '#8B6255', stock: 12 },
      ],
    },
    {
      sku: 'RR-SET-015',
      name: 'ROOPROOM Signature Everyday Gift Box',
      slug: 'rooproom-signature-everyday-gift-box',
      categorySlug: 'gift-sets',
      shortDescription: 'Boutique box with satin scrunchie, matte claw clip, velvet band & pearl pins.',
      description: 'Sample Data — Our signature gift box blending everyday functionality with warm boutique elegance. Includes complimentary handwritten note card.',
      materialCare: 'Assorted fabrics & cellulose acetate. Packaged in reusable linen-finish box.',
      baseCostPrice: 360,
      sellingPrice: 1099,
      mrp: 1299,
      compareAtPrice: 1299,
      weightGrams: 220,
      tags: ['gift-set', 'curated', 'everyday', 'bestseller'],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      imageUrl: '/images/prod-mixed-gift-set.svg',
      variants: [
        { sku: 'RR-SET-015-ROS', title: 'Dusty Rose Edit', colorName: 'Dusty Rose', colorHex: '#D8B7B0', stock: 20 },
        { sku: 'RR-SET-015-SND', title: 'Warm Sand Edit', colorName: 'Soft Sand', colorHex: '#EAE2D8', stock: 15 },
      ],
    },
  ];

  const createdProducts: Array<{ id: string; sku: string; name: string; sellingPrice: number }> = [];

  for (const p of productsSeed) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        materialCare: p.materialCare,
        categoryId: categoryMap[p.categorySlug],
        baseCostPrice: p.baseCostPrice,
        sellingPrice: p.sellingPrice,
        mrp: p.mrp,
        compareAtPrice: p.compareAtPrice,
        weightGrams: p.weightGrams,
        tags: p.tags,
        status: ProductStatus.ACTIVE,
        isFeatured: p.isFeatured,
        isNewArrival: p.isNewArrival,
        isBestSeller: p.isBestSeller,
        isSampleData: true,
      },
      create: {
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        materialCare: p.materialCare,
        categoryId: categoryMap[p.categorySlug],
        baseCostPrice: p.baseCostPrice,
        sellingPrice: p.sellingPrice,
        mrp: p.mrp,
        compareAtPrice: p.compareAtPrice,
        weightGrams: p.weightGrams,
        tags: p.tags,
        status: ProductStatus.ACTIVE,
        isFeatured: p.isFeatured,
        isNewArrival: p.isNewArrival,
        isBestSeller: p.isBestSeller,
        isSampleData: true,
        seoTitle: `${p.name} | ROOPROOM`,
        seoDescription: p.shortDescription,
      },
    });

    createdProducts.push({ id: product.id, sku: product.sku, name: product.name, sellingPrice: p.sellingPrice });

    const existingImages = await prisma.productImage.count({ where: { productId: product.id } });
    if (existingImages === 0) {
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: p.imageUrl,
          altText: p.name,
          sortOrder: 0,
          isPrimary: true,
        },
      });
    }

    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          title: v.title,
          colorName: v.colorName,
          colorHex: v.colorHex,
          sellingPrice: p.sellingPrice,
          mrp: p.mrp,
          costPrice: p.baseCostPrice,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          colorName: v.colorName,
          colorHex: v.colorHex,
          sellingPrice: p.sellingPrice,
          mrp: p.mrp,
          costPrice: p.baseCostPrice,
          weightGrams: p.weightGrams,
        },
      });

      const existingInv = await prisma.inventory.findFirst({
        where: {
          locationId: mainWarehouse.id,
          productId: product.id,
          variantId: variant.id,
        },
      });

      if (!existingInv) {
        const inv = await prisma.inventory.create({
          data: {
            locationId: mainWarehouse.id,
            productId: product.id,
            variantId: variant.id,
            availableQty: v.stock,
            reservedQty: 0,
            damagedQty: 0,
            safetyStock: 2,
            reorderLevel: 10,
          },
        });
        await prisma.inventoryMovement.create({
          data: {
            inventoryId: inv.id,
            type: 'RESTOCK',
            quantityDelta: v.stock,
            referenceType: 'SEED',
            note: 'Initial sample stock seeded',
            createdById: adminUser.id,
          },
        });
      }
    }
  }

  // 6. Sales Channels (8 channels)
  console.log(`Seed progress: ${createdProducts.length} products ready, seeding channels & coupons...`);
  const channelsSeed = [
    { code: 'website', name: 'ROOPROOM Website', type: 'D2C', integrationMethod: 'Native Storefront', status: ChannelStatus.CONNECTED },
    { code: 'amazon', name: 'Amazon India', type: 'MARKETPLACE', integrationMethod: 'SP-API Adapter / CSV Fallback', status: ChannelStatus.PENDING_SETUP },
    { code: 'flipkart', name: 'Flipkart', type: 'MARKETPLACE', integrationMethod: 'Seller API Adapter / CSV Fallback', status: ChannelStatus.PENDING_SETUP },
    { code: 'meesho', name: 'Meesho', type: 'MARKETPLACE', integrationMethod: 'Supplier CSV Workflow', status: ChannelStatus.MANUAL_WORKFLOW },
    { code: 'blinkit', name: 'Blinkit', type: 'QUICK_COMMERCE', integrationMethod: 'Quick-Commerce Feed / CSV', status: ChannelStatus.MANUAL_WORKFLOW },
    { code: 'zepto', name: 'Zepto', type: 'QUICK_COMMERCE', integrationMethod: 'Quick-Commerce Feed / CSV', status: ChannelStatus.MANUAL_WORKFLOW },
    { code: 'meta', name: 'Instagram & Facebook', type: 'SOCIAL_COMMERCE', integrationMethod: 'Meta Catalog Feed & UTM', status: ChannelStatus.MANUAL_WORKFLOW },
    { code: 'affiliate', name: 'Affiliate Network', type: 'CREATOR', integrationMethod: 'First-Party Referral Engine', status: ChannelStatus.CONNECTED },
  ];

  const channelMap: Record<string, string> = {};
  for (const ch of channelsSeed) {
    const saved = await prisma.salesChannel.upsert({
      where: { code: ch.code },
      update: ch,
      create: ch,
    });
    channelMap[ch.code] = saved.id;
  }

  // Sample channel product mappings for first 3 products
  for (const prod of createdProducts.slice(0, 3)) {
    const exists = await prisma.channelProductMapping.findFirst({
      where: { salesChannelId: channelMap['amazon'], productId: prod.id, variantId: null },
    });
    if (!exists) {
      await prisma.channelProductMapping.create({
        data: {
          salesChannelId: channelMap['amazon'],
          productId: prod.id,
          externalListingId: `AMZ-${prod.sku}`,
          externalSku: prod.sku,
          channelTitle: `${prod.name} — ROOPROOM Boutique`,
          channelPrice: prod.sellingPrice + 30,
          allocatedStock: 10,
          listingStatus: 'DRAFT_EXPORT',
        },
      });
    }
  }

  // 7. Sample Affiliate & Coupons
  const affiliate = await prisma.affiliate.upsert({
    where: { email: 'kavya.creator@example.com' },
    update: {},
    create: {
      userId: creatorUser.id,
      displayName: 'Kavya Kapoor',
      handle: '@kavyastyles',
      platform: 'Instagram',
      email: 'kavya.creator@example.com',
      phone: '+919800000003',
      referralCode: 'KAVYA10',
      commissionRate: 12.0,
      status: AffiliateStatus.APPROVED,
      payoutDetailsJson: { method: 'UPI', upiId: 'kavya@upi' },
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: {
      code: 'WELCOME10',
      description: '10% off your first ROOPROOM order above ₹499',
      discountType: DiscountType.PERCENT,
      discountValue: 10,
      minOrderAmount: 499,
      maxDiscount: 250,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'KAVYA10' },
    update: {},
    create: {
      code: 'KAVYA10',
      description: 'Creator code by Kavya Kapoor — 10% off',
      discountType: DiscountType.PERCENT,
      discountValue: 10,
      minOrderAmount: 399,
      maxDiscount: 300,
      affiliateId: affiliate.id,
      isActive: true,
    },
  });

  // 8. Store Settings
  const defaultSettings = [
    { key: 'store.name', group: 'store', valueJson: 'ROOPROOM' },
    { key: 'store.tagline', group: 'store', valueJson: 'Make Room for Style.' },
    { key: 'store.supportEmail', group: 'store', valueJson: 'care@rooproom.com' },
    { key: 'store.freeShippingThreshold', group: 'shipping', valueJson: 799 },
    { key: 'store.standardShippingFee', group: 'shipping', valueJson: 69 },
    { key: 'affiliate.attributionWindowDays', group: 'affiliate', valueJson: 14 },
    { key: 'affiliate.attributionModel', group: 'affiliate', valueJson: 'LAST_CLICK' },
    { key: 'affiliate.settlementHoldingDays', group: 'affiliate', valueJson: 7 },
    { key: 'tracking.requireConsent', group: 'marketing', valueJson: true },
  ];

  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { valueJson: s.valueJson, group: s.group },
      create: s,
    });
  }

  console.log('ROOPROOM seed completed: 15 sample products, 5 categories, 8 channels, RBAC roles & demo users.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
