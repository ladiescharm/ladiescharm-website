import { Product, Testimonial } from "@/lib/types";

export const products: Product[] = [
  // ─── Beads ───
  {
    id: "prod-001",
    name: "Aurora Glass Bead Mix",
    slug: "aurora-glass-bead-mix",
    description:
      "A stunning assortment of iridescent glass beads in a rainbow of colours. Each bead catches light differently, making every piece you create truly unique. Pack of 100 mixed beads.",
    price: 450,
    compareAtPrice: 650,
    categoryId: "sub-glass-beads",
    categorySlug: "glass-beads",
    images: ["/images/products/glass-beads-1.jpg"],
    isFeatured: true,
    isNew: true,
    inStock: true,
    stockQuantity: 150,
    sku: "LC-GB-001",
    tags: ["glass", "beads", "mixed", "iridescent"],
    customizations: [
      {
        type: "color",
        label: "Colour Palette",
        options: [
          { value: "rainbow", label: "Rainbow Mix", hex: "#FF6B9D" },
          { value: "ocean", label: "Ocean Blues", hex: "#4A90D9" },
          { value: "sunset", label: "Sunset Warm", hex: "#F5A623" },
          { value: "forest", label: "Forest Greens", hex: "#7CB342" },
          { value: "monochrome", label: "Black & White", hex: "#333333" },
        ],
        isRequired: false,
      },
      {
        type: "size",
        label: "Bead Size",
        options: [
          { value: "4mm", label: "4mm" },
          { value: "6mm", label: "6mm" },
          { value: "8mm", label: "8mm" },
          { value: "10mm", label: "10mm" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-002",
    name: "Pearl Elegance Round Beads",
    slug: "pearl-elegance-round-beads",
    description:
      "Premium faux pearl beads with a lustrous, silky finish. Perfect for bridal jewelry, classic necklaces, and elegant accessories. Pack of 50 beads.",
    price: 350,
    categoryId: "sub-pearl-beads",
    categorySlug: "pearl-beads",
    images: ["/images/products/pearl-beads-1.jpg"],
    isFeatured: true,
    isNew: false,
    inStock: true,
    stockQuantity: 200,
    sku: "LC-PB-001",
    tags: ["pearl", "beads", "round", "bridal"],
    customizations: [
      {
        type: "color",
        label: "Pearl Shade",
        options: [
          { value: "ivory", label: "Ivory", hex: "#FFFFF0" },
          { value: "champagne", label: "Champagne", hex: "#F7E7CE" },
          { value: "blush", label: "Blush Pink", hex: "#F9E8E0" },
          { value: "silver", label: "Silver Grey", hex: "#C0C0C0" },
        ],
        isRequired: false,
      },
      {
        type: "size",
        label: "Bead Size",
        options: [
          { value: "6mm", label: "6mm" },
          { value: "8mm", label: "8mm" },
          { value: "10mm", label: "10mm" },
          { value: "12mm", label: "12mm" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-003",
    name: "Crystal Bicone Beads",
    slug: "crystal-bicone-beads",
    description:
      "Precision-cut crystal bicone beads with brilliant sparkle. Ideal for statement pieces and formal jewelry. Pack of 80 beads.",
    price: 550,
    compareAtPrice: 750,
    categoryId: "sub-crystal-beads",
    categorySlug: "crystal-beads",
    images: ["/images/products/crystal-beads-1.jpg"],
    isFeatured: true,
    isNew: true,
    inStock: true,
    stockQuantity: 120,
    sku: "LC-CB-001",
    tags: ["crystal", "bicone", "sparkle", "formal"],
    customizations: [
      {
        type: "color",
        label: "Crystal Colour",
        options: [
          { value: "clear", label: "Clear AB", hex: "#E8E8E8" },
          { value: "rose", label: "Rose", hex: "#D4728C" },
          { value: "sapphire", label: "Sapphire", hex: "#0F52BA" },
          { value: "emerald", label: "Emerald", hex: "#50C878" },
          { value: "amber", label: "Amber", hex: "#FFBF00" },
        ],
        isRequired: false,
      },
      {
        type: "size",
        label: "Bead Size",
        options: [
          { value: "4mm", label: "4mm" },
          { value: "6mm", label: "6mm" },
          { value: "8mm", label: "8mm" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-004",
    name: "Acrylic Pastel Mix",
    slug: "acrylic-pastel-mix",
    description:
      "Soft pastel acrylic beads in assorted shapes — rounds, hearts, stars, and flowers. A dreamy mix for playful, youthful designs. Pack of 200 beads.",
    price: 280,
    categoryId: "sub-acrylic-beads",
    categorySlug: "acrylic-beads",
    images: ["/images/products/acrylic-beads-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 300,
    sku: "LC-AB-001",
    tags: ["acrylic", "pastel", "shapes", "fun"],
    customizations: [
      {
        type: "size",
        label: "Bead Size",
        options: [
          { value: "small", label: "Small (4-6mm)" },
          { value: "medium", label: "Medium (8-10mm)" },
          { value: "large", label: "Large (12-14mm)" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-005",
    name: "Miyuki Delica Seed Beads",
    slug: "miyuki-delica-seed-beads",
    description:
      "Premium Japanese seed beads known for their uniform shape and consistent colour. Essential for precision bead weaving and peyote stitch. Approx. 1000 beads per tube.",
    price: 380,
    categoryId: "sub-seed-beads",
    categorySlug: "seed-beads",
    images: ["/images/products/seed-beads-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 80,
    sku: "LC-SB-001",
    tags: ["seed", "miyuki", "delica", "precision"],
    customizations: [
      {
        type: "color",
        label: "Colour",
        options: [
          { value: "matte-black", label: "Matte Black", hex: "#1a1a1a" },
          { value: "gold-lustre", label: "Gold Lustre", hex: "#CFB53B" },
          { value: "turquoise", label: "Turquoise", hex: "#40E0D0" },
          { value: "ruby-red", label: "Ruby Red", hex: "#9B111E" },
          { value: "midnight-blue", label: "Midnight Blue", hex: "#191970" },
        ],
        isRequired: true,
      },
    ],
  },

  // ─── Jewelry ───
  {
    id: "prod-006",
    name: "Rania Bridal Set",
    slug: "rania-bridal-set",
    description:
      "An exquisite bridal jewelry set featuring a kundan necklace with matching earrings and tikka. Hand-assembled with premium stones and gold-plated base metal.",
    price: 4500,
    compareAtPrice: 5500,
    categoryId: "sub-sets",
    categorySlug: "jewelry-sets",
    images: ["/images/products/bridal-set-1.jpg"],
    isFeatured: true,
    isNew: false,
    inStock: true,
    stockQuantity: 25,
    sku: "LC-JS-001",
    tags: ["bridal", "kundan", "set", "necklace", "earrings"],
    customizations: [
      {
        type: "color",
        label: "Stone Colour",
        options: [
          { value: "green", label: "Emerald Green", hex: "#046307" },
          { value: "red", label: "Ruby Red", hex: "#9B111E" },
          { value: "blue", label: "Sapphire Blue", hex: "#0F52BA" },
          { value: "white", label: "Crystal White", hex: "#F0F0F0" },
        ],
        isRequired: true,
      },
      {
        type: "material",
        label: "Base Metal",
        options: [
          { value: "gold-plated", label: "Gold Plated" },
          { value: "silver-plated", label: "Silver Plated" },
          { value: "rose-gold", label: "Rose Gold Plated" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-007",
    name: "Zara Charm Bracelet",
    slug: "zara-charm-bracelet",
    description:
      "A delicate chain bracelet with removable charms — butterfly, heart, star, and moon. Layer it, personalise it, make it yours.",
    price: 1200,
    compareAtPrice: 1500,
    categoryId: "sub-bracelets",
    categorySlug: "bracelets",
    images: ["/images/products/bracelet-1.jpg"],
    isFeatured: true,
    isNew: true,
    inStock: true,
    stockQuantity: 60,
    sku: "LC-BR-001",
    tags: ["charm", "bracelet", "delicate", "layering"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "gold", label: "Gold" },
          { value: "silver", label: "Silver" },
          { value: "rose-gold", label: "Rose Gold" },
        ],
        isRequired: true,
      },
      {
        type: "size",
        label: "Wrist Size",
        options: [
          { value: "small", label: "Small (6 inches)" },
          { value: "medium", label: "Medium (7 inches)" },
          { value: "large", label: "Large (8 inches)" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-008",
    name: "Silk Thread Bangles Set",
    slug: "silk-thread-bangles-set",
    description:
      "Handmade silk thread bangles in vibrant colours, adorned with stone work and tiny kundan stones. Set of 6 bangles.",
    price: 850,
    categoryId: "sub-bangles",
    categorySlug: "bangles",
    images: ["/images/products/bangles-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 45,
    sku: "LC-BG-001",
    tags: ["silk", "thread", "bangles", "handmade", "kundan"],
    customizations: [
      {
        type: "color",
        label: "Thread Colour",
        options: [
          { value: "maroon", label: "Maroon", hex: "#800000" },
          { value: "green", label: "Green", hex: "#006400" },
          { value: "navy", label: "Navy Blue", hex: "#000080" },
          { value: "pink", label: "Hot Pink", hex: "#FF69B4" },
          { value: "orange", label: "Orange", hex: "#FF8C00" },
        ],
        isRequired: true,
      },
      {
        type: "size",
        label: "Bangle Size",
        options: [
          { value: "2-4", label: "2.4" },
          { value: "2-6", label: "2.6" },
          { value: "2-8", label: "2.8" },
          { value: "2-10", label: "2.10" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-009",
    name: "Layered Pearl Necklace",
    slug: "layered-pearl-necklace",
    description:
      "A three-strand layered pearl necklace with an adjustable lobster clasp. Pairs beautifully with both traditional and western outfits.",
    price: 1800,
    compareAtPrice: 2200,
    categoryId: "sub-necklaces",
    categorySlug: "necklaces",
    images: ["/images/products/necklace-1.jpg"],
    isFeatured: true,
    isNew: false,
    inStock: true,
    stockQuantity: 35,
    sku: "LC-NK-001",
    tags: ["pearl", "necklace", "layered", "classic"],
    customizations: [
      {
        type: "color",
        label: "Pearl Colour",
        options: [
          { value: "white", label: "Classic White", hex: "#FFFAF0" },
          { value: "cream", label: "Cream", hex: "#FFFDD0" },
          { value: "blush", label: "Blush Pink", hex: "#F9E8E0" },
        ],
        isRequired: false,
      },
      {
        type: "material",
        label: "Clasp Metal",
        options: [
          { value: "gold", label: "Gold Plated" },
          { value: "silver", label: "Silver Plated" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-010",
    name: "Filigree Drop Earrings",
    slug: "filigree-drop-earrings",
    description:
      "Intricate filigree drop earrings with a vintage feel. Lightweight despite their grand appearance. Perfect for evening wear.",
    price: 750,
    categoryId: "sub-earrings",
    categorySlug: "earrings",
    images: ["/images/products/earrings-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 90,
    sku: "LC-ER-001",
    tags: ["filigree", "earrings", "drop", "vintage"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "antique-gold", label: "Antique Gold" },
          { value: "antique-silver", label: "Antique Silver" },
          { value: "oxidized", label: "Oxidized Black" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-011",
    name: "Adjustable Crystal Ring",
    slug: "adjustable-crystal-ring",
    description:
      "A sparkling adjustable ring featuring a central crystal stone surrounded by a halo of micro-pave stones. One size fits most.",
    price: 650,
    categoryId: "sub-rings",
    categorySlug: "rings",
    images: ["/images/products/ring-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 70,
    sku: "LC-RG-001",
    tags: ["ring", "crystal", "adjustable", "halo"],
    customizations: [
      {
        type: "color",
        label: "Stone Colour",
        options: [
          { value: "clear", label: "Clear Crystal", hex: "#E8E8E8" },
          { value: "pink", label: "Rose Pink", hex: "#D4728C" },
          { value: "blue", label: "Aqua Blue", hex: "#7FDBFF" },
        ],
        isRequired: false,
      },
      {
        type: "material",
        label: "Band Metal",
        options: [
          { value: "gold", label: "Gold Plated" },
          { value: "silver", label: "Silver Plated" },
          { value: "rose-gold", label: "Rose Gold" },
        ],
        isRequired: true,
      },
    ],
  },

  // ─── Accessories ───
  {
    id: "prod-012",
    name: "Boho Beaded Belt",
    slug: "boho-beaded-belt",
    description:
      "A handwoven beaded belt with wooden buckle detail. Adds bohemian charm to any kurti or summer dress.",
    price: 980,
    categoryId: "sub-belts",
    categorySlug: "belts",
    images: ["/images/products/belt-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 30,
    sku: "LC-BL-001",
    tags: ["belt", "beaded", "boho", "handwoven"],
    customizations: [
      {
        type: "color",
        label: "Bead Colour",
        options: [
          { value: "turquoise", label: "Turquoise", hex: "#40E0D0" },
          { value: "coral", label: "Coral", hex: "#FF7F50" },
          { value: "earth", label: "Earth Tones", hex: "#8B7355" },
        ],
        isRequired: false,
      },
      {
        type: "size",
        label: "Belt Length",
        options: [
          { value: "small", label: "Small (28-30 inches)" },
          { value: "medium", label: "Medium (32-34 inches)" },
          { value: "large", label: "Large (36-38 inches)" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-013",
    name: "Crystal Butterfly Keychain",
    slug: "crystal-butterfly-keychain",
    description:
      "A gorgeous crystal-studded butterfly keychain with a sturdy lobster clasp. Makes a beautiful gift or a sparkly everyday carry.",
    price: 450,
    categoryId: "sub-keychains",
    categorySlug: "keychains",
    images: ["/images/products/keychain-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 100,
    sku: "LC-KC-001",
    tags: ["keychain", "crystal", "butterfly", "gift"],
    customizations: [
      {
        type: "color",
        label: "Butterfly Colour",
        options: [
          { value: "pink", label: "Pink", hex: "#FF69B4" },
          { value: "blue", label: "Blue", hex: "#4A90D9" },
          { value: "purple", label: "Purple", hex: "#9370DB" },
          { value: "rainbow", label: "Rainbow", hex: "#FF6B9D" },
        ],
        isRequired: false,
      },
    ],
  },
  {
    id: "prod-014",
    name: "Pearl Hair Clip Set",
    slug: "pearl-hair-clip-set",
    description:
      "A set of 5 assorted pearl hair clips — snap clips, bobby pins, and barrettes. Elevate any hairstyle from simple to stunning.",
    price: 580,
    categoryId: "sub-hair-accessories",
    categorySlug: "hair-accessories",
    images: ["/images/products/hair-clips-1.jpg"],
    isFeatured: true,
    isNew: false,
    inStock: true,
    stockQuantity: 75,
    sku: "LC-HC-001",
    tags: ["pearl", "hair", "clip", "set", "bobby pin"],
    customizations: [
      {
        type: "color",
        label: "Pearl Style",
        options: [
          { value: "classic-white", label: "Classic White", hex: "#FFFAF0" },
          { value: "gold-accent", label: "Gold Accent", hex: "#CFB53B" },
        ],
        isRequired: false,
      },
    ],
  },
  {
    id: "prod-015",
    name: "Alphabet Letter Charms",
    slug: "alphabet-letter-charms",
    description:
      "Gold-plated initial letter charms. Choose your letter and add it to any necklace, bracelet, or keychain. Sold individually.",
    price: 180,
    categoryId: "sub-charms",
    categorySlug: "charms",
    images: ["/images/products/charms-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 500,
    sku: "LC-CH-001",
    tags: ["charm", "letter", "initial", "gold", "personalised"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "gold", label: "Gold" },
          { value: "silver", label: "Silver" },
          { value: "rose-gold", label: "Rose Gold" },
        ],
        isRequired: true,
      },
    ],
  },

  // ─── Findings ───
  {
    id: "prod-016",
    name: "Lobster Clasp Assortment",
    slug: "lobster-clasp-assortment",
    description:
      "An essential assortment of lobster claw clasps in mixed sizes (10mm, 12mm, 14mm). Durable spring mechanism. Pack of 50.",
    price: 320,
    categoryId: "sub-clasps",
    categorySlug: "clasps",
    images: ["/images/products/clasps-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 200,
    sku: "LC-CL-001",
    tags: ["clasp", "lobster", "findings", "mixed"],
    customizations: [
      {
        type: "material",
        label: "Metal Colour",
        options: [
          { value: "gold", label: "Gold Tone" },
          { value: "silver", label: "Silver Tone" },
          { value: "antique-bronze", label: "Antique Bronze" },
          { value: "gun-metal", label: "Gun Metal" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-017",
    name: "Jump Ring Mega Pack",
    slug: "jump-ring-mega-pack",
    description:
      "Open jump rings in mixed sizes (4mm, 5mm, 6mm, 8mm). The building blocks of chain maille and linked jewelry. Pack of 500.",
    price: 250,
    categoryId: "sub-jump-rings",
    categorySlug: "jump-rings",
    images: ["/images/products/jump-rings-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 250,
    sku: "LC-JR-001",
    tags: ["jump ring", "findings", "open ring", "chain maille"],
    customizations: [
      {
        type: "material",
        label: "Metal",
        options: [
          { value: "gold", label: "Gold Tone" },
          { value: "silver", label: "Silver Tone" },
          { value: "copper", label: "Copper" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-018",
    name: "French Hook Ear Wires",
    slug: "french-hook-ear-wires",
    description:
      "Nickel-free French hook ear wires with a small ball detail. Comfortable and secure. Pack of 50 pairs.",
    price: 280,
    categoryId: "sub-ear-wires",
    categorySlug: "ear-wires",
    images: ["/images/products/ear-wires-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 180,
    sku: "LC-EW-001",
    tags: ["ear wire", "french hook", "nickel-free", "findings"],
    customizations: [
      {
        type: "material",
        label: "Metal",
        options: [
          { value: "gold", label: "Gold Plated" },
          { value: "silver", label: "Silver Plated" },
          { value: "stainless", label: "Stainless Steel" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-019",
    name: "Beading Wire Set",
    slug: "beading-wire-set",
    description:
      "Professional-grade nylon-coated beading wire in 3 thicknesses (0.3mm, 0.5mm, 0.7mm). Kink-resistant and strong. 3 spools of 10m each.",
    price: 680,
    categoryId: "sub-wire",
    categorySlug: "wire-cord",
    images: ["/images/products/wire-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 60,
    sku: "LC-WR-001",
    tags: ["wire", "beading", "nylon-coated", "professional"],
    customizations: [
      {
        type: "color",
        label: "Wire Colour",
        options: [
          { value: "silver", label: "Silver", hex: "#C0C0C0" },
          { value: "gold", label: "Gold", hex: "#CFB53B" },
          { value: "copper", label: "Copper", hex: "#B87333" },
        ],
        isRequired: false,
      },
    ],
  },
  {
    id: "prod-020",
    name: "Head Pin & Eye Pin Set",
    slug: "head-pin-eye-pin-set",
    description:
      "A combined pack of head pins and eye pins in 2-inch length. Essential for making earring drops and pendant connections. Pack of 200 (100 each).",
    price: 220,
    categoryId: "sub-head-pins",
    categorySlug: "head-pins",
    images: ["/images/products/head-pins-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 300,
    sku: "LC-HP-001",
    tags: ["head pin", "eye pin", "findings", "drops"],
    customizations: [
      {
        type: "material",
        label: "Metal",
        options: [
          { value: "gold", label: "Gold Tone" },
          { value: "silver", label: "Silver Tone" },
          { value: "antique-bronze", label: "Antique Bronze" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-021",
    name: "Jewelry Pliers Tool Kit",
    slug: "jewelry-pliers-tool-kit",
    description:
      "A 3-piece plier set — round-nose, flat-nose, and wire cutters. Ergonomic rubber grip handles. Everything you need to get started.",
    price: 1200,
    compareAtPrice: 1500,
    categoryId: "sub-tools",
    categorySlug: "tools",
    images: ["/images/products/tools-1.jpg"],
    isFeatured: true,
    isNew: false,
    inStock: true,
    stockQuantity: 40,
    sku: "LC-TL-001",
    tags: ["tools", "pliers", "kit", "wire cutters"],
    customizations: [],
  },
  {
    id: "prod-022",
    name: "Cable Chain by the Metre",
    slug: "cable-chain-by-metre",
    description:
      "Fine cable chain sold per metre. Ideal for making custom necklaces and bracelets. Smooth, durable links.",
    price: 150,
    categoryId: "sub-chains",
    categorySlug: "chains",
    images: ["/images/products/chain-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 500,
    sku: "LC-CN-001",
    tags: ["chain", "cable", "per metre", "necklace"],
    customizations: [
      {
        type: "material",
        label: "Metal",
        options: [
          { value: "gold", label: "Gold Plated" },
          { value: "silver", label: "Silver Plated" },
          { value: "rose-gold", label: "Rose Gold" },
          { value: "stainless", label: "Stainless Steel" },
        ],
        isRequired: true,
      },
      {
        type: "size",
        label: "Link Size",
        options: [
          { value: "fine", label: "Fine (2mm)" },
          { value: "medium", label: "Medium (3mm)" },
          { value: "chunky", label: "Chunky (5mm)" },
        ],
        isRequired: true,
      },
    ],
  },
  // More products to round out the catalog
  {
    id: "prod-023",
    name: "Wooden Bead Collection",
    slug: "wooden-bead-collection",
    description:
      "Natural wood beads in assorted shapes and tones. Untreated and ready to stain, paint, or use as-is for rustic designs. Pack of 100.",
    price: 320,
    categoryId: "sub-wooden-beads",
    categorySlug: "wooden-beads",
    images: ["/images/products/wooden-beads-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 100,
    sku: "LC-WB-001",
    tags: ["wooden", "beads", "natural", "rustic"],
    customizations: [
      {
        type: "size",
        label: "Bead Size",
        options: [
          { value: "8mm", label: "8mm" },
          { value: "12mm", label: "12mm" },
          { value: "16mm", label: "16mm" },
          { value: "20mm", label: "20mm" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-024",
    name: "Metal Spacer Bead Mix",
    slug: "metal-spacer-bead-mix",
    description:
      "Assorted metal spacer beads in Tibetan silver style — daisy, rondelle, barrel, and tube shapes. Pack of 100 mixed spacers.",
    price: 290,
    categoryId: "sub-metal-beads",
    categorySlug: "metal-beads",
    images: ["/images/products/metal-beads-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 150,
    sku: "LC-MB-001",
    tags: ["metal", "spacer", "tibetan", "mixed"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "antique-silver", label: "Antique Silver" },
          { value: "antique-gold", label: "Antique Gold" },
          { value: "antique-bronze", label: "Antique Bronze" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-025",
    name: "Festive Plastic Bead Set",
    slug: "festive-plastic-bead-set",
    description:
      "Bright, bold plastic beads in neon and metallic finishes. Great for kids' crafts, party favors, and colourful statement pieces. Pack of 300.",
    price: 199,
    categoryId: "sub-plastic-beads",
    categorySlug: "plastic-beads",
    images: ["/images/products/plastic-beads-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 400,
    sku: "LC-PL-001",
    tags: ["plastic", "beads", "neon", "kids", "party"],
    customizations: [
      {
        type: "color",
        label: "Colour Set",
        options: [
          { value: "neon", label: "Neon Mix", hex: "#39FF14" },
          { value: "metallic", label: "Metallic Mix", hex: "#CFB53B" },
          { value: "pastel", label: "Pastel Mix", hex: "#FFB6C1" },
        ],
        isRequired: false,
      },
    ],
  },
  {
    id: "prod-026",
    name: "Dainty Anklet Chain",
    slug: "dainty-anklet-chain",
    description:
      "A delicate chain anklet with tiny dangling charms. Adjustable length with extender chain. Tarnish-resistant finish.",
    price: 480,
    categoryId: "sub-anklets",
    categorySlug: "anklets",
    images: ["/images/products/anklet-1.jpg"],
    isFeatured: false,
    isNew: true,
    inStock: true,
    stockQuantity: 55,
    sku: "LC-AK-001",
    tags: ["anklet", "chain", "dainty", "charms"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "gold", label: "Gold" },
          { value: "silver", label: "Silver" },
          { value: "rose-gold", label: "Rose Gold" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-027",
    name: "Beaded Clutch Bag",
    slug: "beaded-clutch-bag",
    description:
      "A hand-beaded evening clutch bag with a magnetic snap closure. Features intricate floral pattern on both sides. Comes with a removable shoulder chain.",
    price: 2800,
    compareAtPrice: 3500,
    categoryId: "sub-bags",
    categorySlug: "bags",
    images: ["/images/products/bag-1.jpg"],
    isFeatured: true,
    isNew: true,
    inStock: true,
    stockQuantity: 20,
    sku: "LC-BG-002",
    tags: ["bag", "clutch", "beaded", "evening", "floral"],
    customizations: [
      {
        type: "color",
        label: "Colour",
        options: [
          { value: "black-gold", label: "Black & Gold", hex: "#1a1a1a" },
          { value: "ivory", label: "Ivory", hex: "#FFFFF0" },
          { value: "blush-pink", label: "Blush Pink", hex: "#F9E8E0" },
          { value: "navy", label: "Navy Blue", hex: "#000080" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-028",
    name: "Crimp Bead Variety Pack",
    slug: "crimp-bead-variety-pack",
    description:
      "Crimp beads and crimp tubes in mixed sizes. Essential for secure wire endings. Includes a crimp bead cover set. Pack of 300.",
    price: 190,
    categoryId: "sub-crimp-beads",
    categorySlug: "crimp-beads",
    images: ["/images/products/crimp-beads-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 200,
    sku: "LC-CR-001",
    tags: ["crimp", "beads", "tubes", "wire finishing"],
    customizations: [
      {
        type: "material",
        label: "Metal",
        options: [
          { value: "gold", label: "Gold Tone" },
          { value: "silver", label: "Silver Tone" },
          { value: "copper", label: "Copper" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-029",
    name: "Ornate Bead Caps",
    slug: "ornate-bead-caps",
    description:
      "Filigree-style bead caps in a flower pattern. Add an elegant finish to any bead. Available in multiple sizes. Pack of 100.",
    price: 230,
    categoryId: "sub-bead-caps",
    categorySlug: "bead-caps",
    images: ["/images/products/bead-caps-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 160,
    sku: "LC-BC-001",
    tags: ["bead cap", "filigree", "flower", "findings"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "gold", label: "Gold Tone" },
          { value: "silver", label: "Silver Tone" },
          { value: "antique-bronze", label: "Antique Bronze" },
        ],
        isRequired: true,
      },
      {
        type: "size",
        label: "Cap Size",
        options: [
          { value: "6mm", label: "6mm (for 6-8mm beads)" },
          { value: "8mm", label: "8mm (for 8-10mm beads)" },
          { value: "10mm", label: "10mm (for 10-12mm beads)" },
        ],
        isRequired: true,
      },
    ],
  },
  {
    id: "prod-030",
    name: "Decorative Toggle Clasp Set",
    slug: "decorative-toggle-clasp-set",
    description:
      "Ornate toggle clasps in heart, flower, and circle designs. These closures double as a decorative focal point. Pack of 15 pairs.",
    price: 350,
    categoryId: "sub-toggles",
    categorySlug: "toggles",
    images: ["/images/products/toggle-1.jpg"],
    isFeatured: false,
    isNew: false,
    inStock: true,
    stockQuantity: 80,
    sku: "LC-TG-001",
    tags: ["toggle", "clasp", "decorative", "findings"],
    customizations: [
      {
        type: "material",
        label: "Metal Finish",
        options: [
          { value: "gold", label: "Gold Tone" },
          { value: "silver", label: "Silver Tone" },
          { value: "antique-bronze", label: "Antique Bronze" },
          { value: "antique-copper", label: "Antique Copper" },
        ],
        isRequired: true,
      },
    ],
  },
];

export const testimonials: Testimonial[] = [
  {
    id: "test-1",
    name: "Ayesha Khan",
    location: "Karachi",
    rating: 5,
    comment:
      "The bridal set I ordered was absolutely stunning! The quality exceeded my expectations, and it arrived beautifully packaged. Will definitely order again.",
  },
  {
    id: "test-2",
    name: "Fatima Malik",
    location: "Lahore",
    rating: 5,
    comment:
      "I'm a jewelry maker and I source all my findings from Ladies Charm. The quality is consistently excellent and the prices are very fair.",
  },
  {
    id: "test-3",
    name: "Sana Ahmed",
    location: "Islamabad",
    rating: 4,
    comment:
      "Love the bead collections! The crystal beads are especially gorgeous. Delivery was prompt and everything was carefully packed.",
  },
  {
    id: "test-4",
    name: "Hira Noor",
    location: "Faisalabad",
    rating: 5,
    comment:
      "The customization options are what make Ladies Charm special. I was able to pick the exact colours and sizes I needed. Fantastic service!",
  },
];

// ─── Helper functions ───

export function getAllProducts(): Product[] {
  return products;
}

export function getFeaturedProducts(): Product[] {
  return products.filter((p) => p.isFeatured);
}

export function getNewArrivals(): Product[] {
  return products.filter((p) => p.isNew);
}

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getProductsByCategory(categoryId: string): Product[] {
  return products.filter((p) => p.categoryId === categoryId);
}

export function getProductsByCategorySlug(slug: string): Product[] {
  return products.filter((p) => p.categorySlug === slug);
}

export function getRelatedProducts(product: Product, limit = 4): Product[] {
  return products
    .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
    .slice(0, limit);
}

export function formatPrice(price: number): string {
  return `Rs. ${price.toLocaleString()}`;
}
