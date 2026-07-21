"use server";

import MiniSearch from 'minisearch';
import { getAllProducts } from '@/lib/data/products';

// 1. Define your Jewelry Synonym Map
const synonymMap: Record<string, string[]> = {
  clasps: ['clasps', 'locks', 'locksters'],
  locks: ['clasps', 'locks', 'locksters'],
  locksters: ['clasps', 'locks', 'locksters']
};

let miniSearchInstance: MiniSearch<any> | null = null;
let isIndexing = false;
let indexingPromise: Promise<void> | null = null;

async function getIndex(): Promise<MiniSearch<any>> {
  if (miniSearchInstance) return miniSearchInstance;
  
  if (isIndexing && indexingPromise) {
    await indexingPromise;
    return miniSearchInstance!;
  }

  isIndexing = true;
  indexingPromise = (async () => {
    const products = await getAllProducts();

    const miniSearch = new MiniSearch({
      fields: ['name', 'product_description', 'categorySlug', 'tagsString'],
      storeFields: ['id', 'name', 'price', 'slug', 'images']
    });

    // Map products to the format MiniSearch expects
    const indexedProducts = products.map((p) => ({
      id: p.id,
      name: p.name,
      product_description: p.product_description || '',
      categorySlug: p.categorySlug || '',
      tagsString: p.tags?.join(' ') || '',
      price: p.price,
      slug: p.slug,
      images: p.images
    }));

    miniSearch.addAll(indexedProducts);
    miniSearchInstance = miniSearch;
  })();

  await indexingPromise;
  isIndexing = false;
  return miniSearchInstance!;
}

// 2. Custom Search Function to expand terms & apply fuzziness
export async function searchJewelry(queryText: string) {
  if (!queryText || queryText.trim() === '') return [];
  
  const searchIndex = await getIndex();
  const terms = queryText.toLowerCase().split(/\s+/);
  
  // Expand synonyms
  const expandedQuery = terms.flatMap(term => synonymMap[term] || term).join(' ');

  return searchIndex.search(expandedQuery, {
    combineWith: 'OR',
    fuzzy: (term) => term.length > 3 ? 0.2 : false, // Spell/typo tolerance
    prefix: true // Auto-complete support
  });
}
