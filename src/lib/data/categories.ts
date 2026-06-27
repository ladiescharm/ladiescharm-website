import { Category } from "@/lib/types";

export const categories: Category[] = [
  // ─── Top-level ───
  {
    id: "cat-beads",
    name: "Beads",
    slug: "beads",
    description:
      "Explore our vast collection of beads in every material, shape, and colour. Perfect for crafting one-of-a-kind jewelry pieces.",
    image: "/images/categories/beads.jpg",
    parentId: null,
    sortOrder: 1,
  },
  {
    id: "cat-jewelry",
    name: "Jewelry",
    slug: "jewelry",
    description:
      "Ready-to-wear jewelry sets, bangles, bracelets, necklaces, earrings, and more — crafted with care and designed to dazzle.",
    image: "/images/categories/jewelry.jpg",
    parentId: null,
    sortOrder: 2,
  },
  {
    id: "cat-accessories",
    name: "Accessories",
    slug: "accessories",
    description:
      "Elevate every look with our curated accessories: belts, charms, keychains, hair pieces, and little luxuries.",
    image: "/images/categories/accessories.jpg",
    parentId: null,
    sortOrder: 3,
  },
  {
    id: "cat-findings",
    name: "Jewelry Making & Findings",
    slug: "findings",
    description:
      "Everything you need to bring your jewelry designs to life — clasps, wires, crimp beads, chains, and essential tools.",
    image: "/images/categories/findings.jpg",
    parentId: null,
    sortOrder: 4,
  },

  // ─── Beads subcategories ───
  {
    id: "sub-glass-beads",
    name: "Glass Beads",
    slug: "glass-beads",
    description: "Hand-crafted glass beads in vibrant colours and unique shapes.",
    image: "/images/categories/glass-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 1,
  },
  {
    id: "sub-plastic-beads",
    name: "Plastic Beads",
    slug: "plastic-beads",
    description: "Lightweight, colourful plastic beads ideal for fun, everyday designs.",
    image: "/images/categories/plastic-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 2,
  },
  {
    id: "sub-acrylic-beads",
    name: "Acrylic Beads",
    slug: "acrylic-beads",
    description: "Crystal-clear and frosted acrylic beads in every hue.",
    image: "/images/categories/acrylic-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 3,
  },
  {
    id: "sub-crystal-beads",
    name: "Crystal Beads",
    slug: "crystal-beads",
    description: "Sparkling crystal beads that catch the light beautifully.",
    image: "/images/categories/crystal-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 4,
  },
  {
    id: "sub-seed-beads",
    name: "Seed Beads",
    slug: "seed-beads",
    description: "Tiny, uniform seed beads perfect for intricate bead-weaving and embroidery.",
    image: "/images/categories/seed-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 5,
  },
  {
    id: "sub-wooden-beads",
    name: "Wooden Beads",
    slug: "wooden-beads",
    description: "Natural wooden beads for boho-inspired and earthy designs.",
    image: "/images/categories/wooden-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 6,
  },
  {
    id: "sub-metal-beads",
    name: "Metal Beads",
    slug: "metal-beads",
    description: "Gold, silver, and antique-finish metal beads and spacers.",
    image: "/images/categories/metal-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 7,
  },
  {
    id: "sub-pearl-beads",
    name: "Pearl Beads",
    slug: "pearl-beads",
    description: "Faux and freshwater pearl beads for timeless, elegant pieces.",
    image: "/images/categories/pearl-beads.jpg",
    parentId: "cat-beads",
    sortOrder: 8,
  },

  // ─── Jewelry subcategories ───
  {
    id: "sub-sets",
    name: "Jewelry Sets",
    slug: "jewelry-sets",
    description: "Complete matching sets — necklace, earrings, bracelet — ready to wear.",
    image: "/images/categories/sets.jpg",
    parentId: "cat-jewelry",
    sortOrder: 1,
  },
  {
    id: "sub-bangles",
    name: "Bangles",
    slug: "bangles",
    description: "Traditional and modern bangles in every style and metal.",
    image: "/images/categories/bangles.jpg",
    parentId: "cat-jewelry",
    sortOrder: 2,
  },
  {
    id: "sub-bracelets",
    name: "Bracelets",
    slug: "bracelets",
    description: "Chain, cuff, and charm bracelets to stack and style.",
    image: "/images/categories/bracelets.jpg",
    parentId: "cat-jewelry",
    sortOrder: 3,
  },
  {
    id: "sub-necklaces",
    name: "Necklaces",
    slug: "necklaces",
    description: "Pendants, chokers, and statement necklaces for every occasion.",
    image: "/images/categories/necklaces.jpg",
    parentId: "cat-jewelry",
    sortOrder: 4,
  },
  {
    id: "sub-earrings",
    name: "Earrings",
    slug: "earrings",
    description: "Studs, hoops, drops, and dangles to frame your face.",
    image: "/images/categories/earrings.jpg",
    parentId: "cat-jewelry",
    sortOrder: 5,
  },
  {
    id: "sub-rings",
    name: "Rings",
    slug: "rings",
    description: "Adjustable and sized rings in classic and contemporary designs.",
    image: "/images/categories/rings.jpg",
    parentId: "cat-jewelry",
    sortOrder: 6,
  },
  {
    id: "sub-anklets",
    name: "Anklets",
    slug: "anklets",
    description: "Delicate ankle bracelets and chain anklets.",
    image: "/images/categories/anklets.jpg",
    parentId: "cat-jewelry",
    sortOrder: 7,
  },

  // ─── Accessories subcategories ───
  {
    id: "sub-belts",
    name: "Belts",
    slug: "belts",
    description: "Decorative and functional belts with chain and bead detailing.",
    image: "/images/categories/belts.jpg",
    parentId: "cat-accessories",
    sortOrder: 1,
  },
  {
    id: "sub-charms",
    name: "Charms",
    slug: "charms",
    description: "Collect and combine charms to tell your own story.",
    image: "/images/categories/charms.jpg",
    parentId: "cat-accessories",
    sortOrder: 2,
  },
  {
    id: "sub-keychains",
    name: "Keychains",
    slug: "keychains",
    description: "Stylish keychains and bag charms that add personality.",
    image: "/images/categories/keychains.jpg",
    parentId: "cat-accessories",
    sortOrder: 3,
  },
  {
    id: "sub-hair-accessories",
    name: "Hair Accessories",
    slug: "hair-accessories",
    description: "Clips, pins, tiaras, and headbands for every hairstyle.",
    image: "/images/categories/hair-accessories.jpg",
    parentId: "cat-accessories",
    sortOrder: 4,
  },
  {
    id: "sub-scarves",
    name: "Scarves & Wraps",
    slug: "scarves",
    description: "Lightweight scarves and wraps to complement your outfit.",
    image: "/images/categories/scarves.jpg",
    parentId: "cat-accessories",
    sortOrder: 5,
  },
  {
    id: "sub-bags",
    name: "Bags & Pouches",
    slug: "bags",
    description: "Beaded bags, clutches, and jewelry pouches.",
    image: "/images/categories/bags.jpg",
    parentId: "cat-accessories",
    sortOrder: 6,
  },

  // ─── Findings subcategories ───
  {
    id: "sub-clasps",
    name: "Clasps & Closures",
    slug: "clasps",
    description: "Lobster, toggle, magnetic, and spring ring clasps.",
    image: "/images/categories/clasps.jpg",
    parentId: "cat-findings",
    sortOrder: 1,
  },
  {
    id: "sub-jump-rings",
    name: "Jump Rings & Split Rings",
    slug: "jump-rings",
    description: "Open and closed jump rings in all sizes and metals.",
    image: "/images/categories/jump-rings.jpg",
    parentId: "cat-findings",
    sortOrder: 2,
  },
  {
    id: "sub-ear-wires",
    name: "Ear Wires & Posts",
    slug: "ear-wires",
    description: "French hooks, lever-backs, and earring posts.",
    image: "/images/categories/ear-wires.jpg",
    parentId: "cat-findings",
    sortOrder: 3,
  },
  {
    id: "sub-crimp-beads",
    name: "Crimp Beads & Tubes",
    slug: "crimp-beads",
    description: "Crimp beads for secure, professional wire finishes.",
    image: "/images/categories/crimp-beads.jpg",
    parentId: "cat-findings",
    sortOrder: 4,
  },
  {
    id: "sub-head-pins",
    name: "Head Pins & Eye Pins",
    slug: "head-pins",
    description: "Pins for creating drops, dangles, and linked designs.",
    image: "/images/categories/head-pins.jpg",
    parentId: "cat-findings",
    sortOrder: 5,
  },
  {
    id: "sub-chains",
    name: "Chains",
    slug: "chains",
    description: "Cable, curb, figaro, and ball chains sold by the metre.",
    image: "/images/categories/chains.jpg",
    parentId: "cat-findings",
    sortOrder: 6,
  },
  {
    id: "sub-bead-caps",
    name: "Bead Caps & Cones",
    slug: "bead-caps",
    description: "Decorative caps and cones to finish your bead strands.",
    image: "/images/categories/bead-caps.jpg",
    parentId: "cat-findings",
    sortOrder: 7,
  },
  {
    id: "sub-toggles",
    name: "Toggle Clasps",
    slug: "toggles",
    description: "Beautiful toggle clasps that double as a design feature.",
    image: "/images/categories/toggles.jpg",
    parentId: "cat-findings",
    sortOrder: 8,
  },
  {
    id: "sub-wire",
    name: "Wire & Cord",
    slug: "wire-cord",
    description: "Beading wire, leather cord, waxed thread, and elastic.",
    image: "/images/categories/wire.jpg",
    parentId: "cat-findings",
    sortOrder: 9,
  },
  {
    id: "sub-tools",
    name: "Tools & Equipment",
    slug: "tools",
    description: "Pliers, cutters, bead boards, and essential crafting tools.",
    image: "/images/categories/tools.jpg",
    parentId: "cat-findings",
    sortOrder: 10,
  },
];

export function getTopCategories(): Category[] {
  return categories
    .filter((c) => c.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getSubcategories(parentId: string): Category[] {
  return categories
    .filter((c) => c.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug);
}

export function getAllCategorySlugs(): string[] {
  return categories.map((c) => c.slug);
}
