export const maxDuration = 60;

import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

function sseHeaders() {
  return new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
}

// GET: fetch next batch of products with full details
export async function GET(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const action = req.nextUrl.searchParams.get("action");

  // list-products: return all products (+ full category list for inline selects)
  if (action === "list-products") {
    const admin = createAdminClient();
    const [{ data: products, error }, { data: cats }] = await Promise.all([
      admin
        .from("products")
        .select(`
          id, name, slug, product_description, highlights, tags, category_id, sku, daraz_id,
          categories(id, name)
        `)
        .order("id"),
      admin.from("categories").select("id, name").order("name"),
    ]);

    if (error) {
      return Response.json({ error: error.message, products: [] });
    }

    return Response.json({
      products: (products ?? []).map((p: any) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.product_description ?? "",
        highlights: p.highlights ?? "",
        tags: p.tags ?? [],
        category: p.categories?.name ?? null,
        categoryId: p.category_id,
        sku: p.sku,
        darazId: p.daraz_id,
      })),
      categories: cats ?? [],
    });
  }

  // get-batch: return next 10 products for processing
  if (action !== "get-batch") {
    return new Response("Invalid action", { status: 400 });
  }

  const offset = parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  const limit = 10;

  const admin = createAdminClient();

  // Fetch products with full details
  const { data: products, error } = await admin
    .from("products")
    .select(`
      id, name, slug, product_description, highlights, tags, category_id, sku, daraz_id,
      price, special_price, stock,
      categories(id, name),
      product_variants(id, price, special_price, stock, sku, weight, length, width, height, weight_unit, dimension_unit)
    `)
    .order("id")
    .range(offset, offset + limit - 1);

  if (error) {
    return Response.json({ error: error.message, products: [], hasMore: false, offset });
  }

  const countResult = await admin.from("products").select("id", { count: "exact", head: true });
  const totalCount = countResult.count ?? 0;

  return Response.json({
    products: (products ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.product_description ?? "",
      highlights: p.highlights ?? "",
      tags: p.tags ?? [],
      category: p.categories?.name ?? null,
      categoryId: p.category_id,
      sku: p.sku,
      darazId: p.daraz_id,
      price: p.price,
      specialPrice: p.special_price,
      stock: p.stock,
      variants: (p.product_variants ?? []).map((v: any) => ({
        id: v.id,
        price: v.price,
        specialPrice: v.special_price,
        stock: v.stock,
        sku: v.sku,
        weight: v.weight,
        length: v.length,
        width: v.width,
        height: v.height,
        weightUnit: v.weight_unit,
        dimensionUnit: v.dimension_unit,
      })),
    })),
    hasMore: offset + limit < totalCount,
    offset,
    total: totalCount,
  });
}

// POST: process a batch with AI or revert a product
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  // Revert a product to the provided original values (client keeps the audit trail)
  if (action === "revert") {
    const body = await req.json();
    const { productId, values } = body as { productId: number; values: Record<string, unknown> };
    if (!productId || !values) return new Response("Missing productId or values", { status: 400 });

    const allowed = ["name", "slug", "product_description", "highlights", "category_id", "tags"] as const;
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (values[key] !== undefined) updates[key] = values[key];
    }
    if (Object.keys(updates).length === 0) return new Response("Nothing to revert", { status: 400 });

    const admin = createAdminClient();
    const { error: updateErr } = await admin.from("products").update(updates).eq("id", productId);
    if (updateErr) return new Response(updateErr.message, { status: 500 });

    return Response.json({ success: true });
  }

  // Edit a single product field in place
  if (action === "edit-field") {
    const body = await req.json();
    const { productId, field, value } = body as { productId: number; field: string; value: string };
    if (!productId || !field) return new Response("Missing productId or field", { status: 400 });

    const fieldMap: Record<string, string> = {
      name: "name", slug: "slug", product_description: "product_description",
      highlights: "highlights", category_id: "category_id", tags: "tags",
    };
    const dbField = fieldMap[field] ?? field;
    const allowed = ["name", "slug", "product_description", "highlights", "category_id", "tags"];
    if (!allowed.includes(dbField)) return new Response("Invalid field", { status: 400 });

    const admin = createAdminClient();
    const updates: Record<string, unknown> =
      // Tags arrive as a comma-separated list from the inline editor
      dbField === "tags"
        ? { tags: value.split(",").map((t) => t.trim()).filter(Boolean) }
        : { [dbField]: value };
    // Title edits must keep the slug in sync
    if (dbField === "name" && value) {
      const slugify = (await import("slugify")).default;
      updates.slug = slugify(value, { lower: true, strict: true });
    }
    const { error } = await admin.from("products").update(updates).eq("id", productId);
    if (error) return new Response(error.message, { status: 500 });

    return Response.json({ success: true });
  }

  // AI processing actions
  const idsParam = url.searchParams.get("ids");
  const ids = idsParam?.split(",").map(Number).filter(Boolean) ?? [];
  const offsetParam = parseInt(url.searchParams.get("offset") ?? "0", 10);

  const validActions = ["recategorize", "rewrite_highlights", "rewrite_descriptions", "rewrite_titles", "generate_tags"];
  if (!action || !validActions.includes(action) || ids.length === 0) {
    return new Response("Invalid action or ids", { status: 400 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        const admin = createAdminClient();
        const { generateGeminiJson } = await import("@/lib/ai/gemini");

        // Fetch products with full details
        const { data: products, error } = await admin
          .from("products")
          .select(`
            id, name, slug, product_description, highlights, tags, category_id, sku,
            price, special_price, stock,
            categories(id, name),
            product_variants(id, price, special_price, stock, sku, weight, length, width, height, weight_unit, dimension_unit)
          `)
          .in("id", ids);

        if (error) throw error;
        if (!products?.length) throw new Error("No products found");

        // Fetch categories for recategorize
        const { data: cats } = await admin.from("categories").select("id, name");
        const categories = cats ?? [];

        // Build a single prompt for all 10 products
        const productList = products.map((p: any) => ({
          id: p.id,
          name: p.name,
          description: p.product_description ?? "",
          highlights: p.highlights ?? "",
          category: p.categories?.name ?? null,
          categoryId: p.category_id,
          tags: p.tags ?? [],
          price: p.price,
          stock: p.stock,
          variants: (p.product_variants ?? []).map((v: any) => ({
            sku: v.sku,
            price: v.price,
            specialPrice: v.special_price,
            stock: v.stock,
            weight: v.weight,
            weightUnit: v.weight_unit,
            length: v.length,
            width: v.width,
            height: v.height,
            dimensionUnit: v.dimension_unit,
          })),
        }));

        let systemPrompt = "";
        let responseSchema: object = {};

        switch (action) {
          case "recategorize":
            systemPrompt = [
              "You assign product categories for ladiescharm.com, a Pakistani jewelry/beaks/crafts store.",
              "For each product, pick the BEST website category from the provided list.",
              "Rules: pick the closest match, return the category id as a string. Keep id exactly as given.",
            ].join("\n");
            responseSchema = {
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      category_id: { type: "string", description: "An id from the WEBSITE CATEGORIES list" },
                    },
                    required: ["id", "category_id"],
                  },
                },
              },
              required: ["results"],
            };
            break;

          case "rewrite_highlights":
            systemPrompt = [
              "You are a product listing specialist for an e-commerce craft and jewelry store. Generate standardized, high-converting product specs and highlights based on the raw product details provided.",
              "",
              "OUTPUT RULES & FORMATTING PATTERNS — analyze the product type and strictly match ONE of these patterns:",
              "",
              "Pattern A: Standard Beads / Craft Supplies (Weight-Based)",
              "Specifications:",
              "- Weight: [e.g., 40gms / Pack Weight]",
              "- Main color: [Primary Color / Textures]",
              "- Material: [Acrylic, Shell, Metal Alloy, Glass, Plastic, etc.]",
              "- Dimensions: Length [X]cm approx. | Width [X]cm approx. | Height [X]cm approx.",
              "- Hole diameter: [X]mm approx.",
              "- Quantity / Pack: [If applicable, e.g., 20 beads, 100 pcs, 6 Strings]",
              "Perfect Use for:",
              "- DIY & Crafting Projects",
              "- Jewelry Making (Bracelets, Necklaces, Earrings, Belts, Purses, Headbands)",
              "- Clothing Embellishments (Dupattas Pallu, Ghera of Shirt, Sleeves)",
              "- Home Decor & Keychains",
              "",
              "Pattern B: Jewelry & Finished Accessories (Bangles, Belts, Sets, Charms)",
              "Specifications:",
              "- Type / Product Name: [e.g., Afghan Traditional Bangles, Layered Necklace Set]",
              "- Material: [Alloy Metal, Gold/Silver Plating, Crystal, Glass Beads]",
              "- Size / Fit: [e.g., Adjustable, 28 Inches + Extension, Standard Size]",
              "- Color / Finish: [e.g., Gold-tone, Silver, Anti-tarnish, Glossy]",
              "- Set Includes / Package Includes: [Itemized list of components]",
              "Features & Qualities:",
              "- [Bullet points highlighting key selling points, design, durability, comfort, and occasion]",
              "",
              "Pattern C: Fabric & Apparel (Hijabs, Unstitched Suits)",
              "Specifications:",
              "- Fabric / Material: [e.g., Swiss Voile, Original Printed Lawn, Cambric]",
              "- Set Includes: [Shirt, Dupatta, Trouser details if unstitched]",
              "- Qualities: Soft, Breathable, Fast colors, Lightweight, Easy to wash & maintain.",
              "- Perfect For: Daily wear, Office, College, Festive, All Seasons.",
              "",
              "STYLE & TONE:",
              "- Do NOT start lines with '-' or any bullet/numbering character. The dash prefixes shown in the pattern templates are formatting illustrations only — output the CONTENT of each line only (e.g. 'Weight: 40gms approx.'), one per line, separated by \\n.",
              "- Keep the output clean, bulleted, and scannable.",
              "- Use approximate measurements ('approx.' or '~') for sizes.",
              "- Use concise, punchy phrases rather than long narrative paragraphs.",
              "- Include relevant search keywords naturally (e.g., 'Handcrafted', 'DIY Crafts', 'Anti-tarnish', 'Gift Choice').",
              "- Omit any spec line whose value isn't present or inferable from the product details.",
              "",
              "RULES: plain text only, no HTML, no URLs, no verbatim copying of the source description. NO emojis and NO special unicode characters — plain ASCII only. Always your own improved wording. Keep id exactly as given.",
            ].join("\n");
            responseSchema = {
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      highlights: { type: "string", description: "3-6 bullets separated by \\n" },
                    },
                    required: ["id", "highlights"],
                  },
                },
              },
              required: ["results"],
            };
            break;

          case "rewrite_descriptions":
            systemPrompt = [
              "You write product descriptions for ladiescharm.com, a Pakistani jewelry/beads/crafts store.",
              "For each product, write ONE polished paragraph of original English marketing copy — flowing prose only, no bullet points or lists.",
              "Naturally work in the key details (material, color, size/quantity, use cases) and search keywords like 'Handcrafted', 'DIY Crafts', 'Anti-tarnish', 'Gift Choice'.",
              "Rules: plain text only — no HTML tags, no URLs, no verbatim copying; always your own improved wording. NO emojis and NO special unicode characters — plain ASCII only. Keep id exactly as given.",
            ].join("\n");
            responseSchema = {
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      description: { type: "string" },
                    },
                    required: ["id", "description"],
                  },
                },
              },
              required: ["results"],
            };
            break;

          case "rewrite_titles":
            systemPrompt = [
              "You write product titles for ladiescharm.com, a Pakistani jewelry/beads/crafts store.",
              "For each product, write a clear, SEO-friendly title.",
              "Rules: keep it concise (max 80 chars), include key attributes (material, type, size if relevant), no special characters, no HTML. Keep id exactly as given.",
            ].join("\n");
            responseSchema = {
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      name: { type: "string" },
                    },
                    required: ["id", "name"],
                  },
                },
              },
              required: ["results"],
            };
            break;

          case "generate_tags":
            systemPrompt = [
              "You determine search tags for ladiescharm.com, a Pakistani jewelry/beads/crafts store.",
              "For each product, decide 5-10 short lowercase tags a shopper might search for:",
              "material (e.g. acrylic, gold-plated), product type (e.g. earrings, beads), use case (e.g. diy crafts, gifting) and audience (e.g. for girls).",
              "Rules: single words or short phrases only, lowercase, no duplicates, no brand names, no HTML. Keep id exactly as given.",
            ].join("\n");
            responseSchema = {
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      tags: {
                        type: "array",
                        description: "5-10 short lowercase search tags",
                        items: { type: "string" },
                      },
                    },
                    required: ["id", "tags"],
                  },
                },
              },
              required: ["results"],
            };
            break;
        }

        send({
          type: "step_progress", step: 0,
          message: `Sending ${products.length} products to AI...`,
        });

        const userPrompt = JSON.stringify({
          categories: action === "recategorize" ? categories.map((c) => ({ id: c.id, name: c.name })) : undefined,
          products: productList,
        });

        const result = await generateGeminiJson({
          systemPrompt,
          userPrompt,
          responseSchema,
        });

        if (!result.ok) {
          // Check if it's a quota error
          const isQuota = result.error.toLowerCase().includes("quota") || result.error.toLowerCase().includes("429");
          if (isQuota) {
            send({
              type: "quota_exceeded",
              message: "Gemini quota reached. Save this offset and resume tomorrow.",
              offset: offsetParam,
            });
          } else {
            throw new Error(result.error);
          }
          return;
        }

        const data = result.data as { results?: Array<Record<string, unknown>> };
        const results = data.results ?? [];

        // Apply updates — report before/after to the client, which keeps the
        // audit trail in session state (nothing extra persisted on the row).
        let processed = 0;
        const updateResults: Array<{
          id: number; name: string; updated: boolean;
          before?: Record<string, unknown>; after?: Record<string, unknown>;
          error?: string;
        }> = [];

        for (const r of results) {
          const productId = Number(r.id);
          const product = products.find((p: any) => p.id === productId);
          if (!product) {
            updateResults.push({ id: productId, name: "Unknown", updated: false, error: "Product not found" });
            continue;
          }

          try {
            const updates: Record<string, unknown> = {};
            const previousValues: Record<string, unknown> = {};
            const slugify = (await import("slugify")).default;

            switch (action) {
              case "recategorize": {
                const catId = Number(r.category_id);
                if (Number.isFinite(catId) && categories.some((c: any) => Number(c.id) === catId)) {
                  if (product.category_id !== catId) {
                    previousValues.category_id = product.category_id;
                    updates.category_id = catId;
                  }
                }
                break;
              }
              case "rewrite_highlights":
                if (product.highlights !== r.highlights) {
                  previousValues.highlights = product.highlights;
                  updates.highlights = r.highlights;
                }
                break;
              case "rewrite_descriptions":
                if (product.product_description !== r.description) {
                  previousValues.product_description = product.product_description;
                  updates.product_description = r.description;
                }
                break;
              case "rewrite_titles":
                if (product.name !== r.name) {
                  previousValues.name = product.name;
                  previousValues.slug = product.slug;
                  updates.name = r.name;
                  if (r.name) {
                    updates.slug = slugify(String(r.name), { lower: true, strict: true });
                  }
                }
                break;
              case "generate_tags": {
                // Tags are replaced wholesale; the old array goes into the
                // session audit trail so the client can revert.
                const aiTags = Array.isArray(r.tags)
                  ? r.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
                  : [];
                const currentTags = product.tags ?? [];
                if (JSON.stringify(currentTags) !== JSON.stringify(aiTags)) {
                  previousValues.tags = currentTags;
                  updates.tags = aiTags;
                }
                break;
              }
            }

            const hasChanges = Object.keys(updates).length > 0;
            if (hasChanges) {
              const { error: updateErr } = await admin.from("products").update(updates).eq("id", productId);
              if (updateErr) throw new Error(updateErr.message);
            }

            updateResults.push({
              id: productId,
              name: product.name,
              updated: hasChanges,
              ...(hasChanges ? { before: previousValues, after: updates } : {}),
            });
          } catch (err) {
            updateResults.push({ id: productId, name: product.name, updated: false, error: err instanceof Error ? err.message : "Unknown error" });
          }
          processed++;
        }

        send({
          type: "step_progress", step: 0, progress: 100,
          message: `Complete: ${updateResults.filter((r) => r.updated).length}/${products.length} updated`,
        });

        send({
          type: "done",
          data: {
            processed: updateResults.filter((r) => r.updated).length,
            failed: updateResults.filter((r) => !r.updated).length,
            nextOffset: offsetParam + products.length,
            results: updateResults,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "AI batch processing failed";
        const isQuota = msg.toLowerCase().includes("quota") || msg.toLowerCase().includes("429");
        if (isQuota) {
          send({
            type: "quota_exceeded",
            message: "Gemini quota reached. Save this offset and resume tomorrow.",
            offset: offsetParam,
          });
        } else {
          send({ type: "error", message: msg });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}
