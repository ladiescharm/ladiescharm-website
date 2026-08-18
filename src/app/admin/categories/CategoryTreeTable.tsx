"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronRight,
  ChevronDown,
  FolderTree,
  CornerDownRight,
  Search,
  ChevronsUpDown,
  ChevronsDownUp,
  Folder,
  Layers,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CategoryRowActions } from "./CategoryRowActions";

export interface CategoryTreeItem {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  sort_order: number;
  image_url?: string | null;
  hidden: boolean;
  parent_id?: number | null;
  product_count: number;
  parent?: { id: number; name: string } | null;
}

interface TreeNode {
  category: CategoryTreeItem;
  children: TreeNode[];
  depth: number;
}

function buildCategoryTree(categories: CategoryTreeItem[]): TreeNode[] {
  const nodeMap = new Map<number, TreeNode>();
  const rootNodes: TreeNode[] = [];

  // 1. Create nodes for all categories
  for (const cat of categories) {
    nodeMap.set(cat.id, {
      category: cat,
      children: [],
      depth: 0,
    });
  }

  // 2. Build parent-child hierarchy
  for (const cat of categories) {
    const node = nodeMap.get(cat.id)!;
    if (cat.parent_id != null && nodeMap.has(cat.parent_id)) {
      const parentNode = nodeMap.get(cat.parent_id)!;
      parentNode.children.push(node);
    } else {
      rootNodes.push(node);
    }
  }

  // 3. Assign depth & sort children recursively
  function assignDepthAndSort(nodes: TreeNode[], depth: number) {
    nodes.sort((a, b) => {
      if (a.category.sort_order !== b.category.sort_order) {
        return a.category.sort_order - b.category.sort_order;
      }
      return a.category.name.localeCompare(b.category.name);
    });

    for (const node of nodes) {
      node.depth = depth;
      assignDepthAndSort(node.children, depth + 1);
    }
  }

  assignDepthAndSort(rootNodes, 0);
  return rootNodes;
}

export function CategoryTreeTable({ categories }: { categories: CategoryTreeItem[] }) {
  const [searchQuery, setSearchQuery] = useState("");
  
  // Build category tree
  const treeRoots = useMemo(() => buildCategoryTree(categories || []), [categories]);

  // Set of expanded category IDs
  const [expandedNodes, setExpandedNodes] = useState<Set<number>>(() => {
    // Expand root nodes with children by default
    const initial = new Set<number>();
    for (const root of treeRoots) {
      if (root.children.length > 0) {
        initial.add(root.category.id);
      }
    }
    return initial;
  });

  const toggleExpand = (id: number) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    const all = new Set<number>();
    for (const cat of categories) {
      all.add(cat.id);
    }
    setExpandedNodes(all);
  };

  const collapseAll = () => {
    setExpandedNodes(new Set());
  };

  // Filter tree nodes when search query is typed
  const isSearching = searchQuery.trim().length > 0;
  const filteredTreeRoots = useMemo(() => {
    if (!isSearching) return treeRoots;
    const q = searchQuery.trim().toLowerCase();

    function filterNodes(nodes: TreeNode[]): TreeNode[] {
      const matched: TreeNode[] = [];
      for (const node of nodes) {
        const nameMatch = node.category.name.toLowerCase().includes(q);
        const slugMatch = node.category.slug.toLowerCase().includes(q);
        const childMatches = filterNodes(node.children);

        if (nameMatch || slugMatch || childMatches.length > 0) {
          matched.push({
            ...node,
            children: childMatches,
          });
        }
      }
      return matched;
    }

    return filterNodes(treeRoots);
  }, [treeRoots, searchQuery, isSearching]);

  // Flatten tree into visible rows based on expansion state
  const visibleRows = useMemo(() => {
    const rows: TreeNode[] = [];

    function traverse(nodes: TreeNode[]) {
      for (const node of nodes) {
        rows.push(node);

        // If searching OR node is expanded, traverse children
        const isExpanded = isSearching || expandedNodes.has(node.category.id);
        if (isExpanded && node.children.length > 0) {
          traverse(node.children);
        }
      }
    }

    traverse(filteredTreeRoots);
    return rows;
  }, [filteredTreeRoots, expandedNodes, isSearching]);

  const rootCategoriesCount = treeRoots.length;
  const subcategoriesCount = categories.length - rootCategoriesCount;

  return (
    <div className="space-y-4">
      {/* ── Toolbar: Search & Tree Controls ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-4 rounded-xl border border-border">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories by name or slug..."
            className="pl-9 text-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={expandAll}
            className="text-xs gap-1.5 h-9"
          >
            <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground" />
            Expand All
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={collapseAll}
            className="text-xs gap-1.5 h-9"
          >
            <ChevronsDownUp className="w-3.5 h-3.5 text-muted-foreground" />
            Collapse All
          </Button>
        </div>
      </div>

      {/* Metrics Header */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground px-1">
        <span className="flex items-center gap-1 font-medium text-foreground">
          <Layers className="w-3.5 h-3.5 text-primary" />
          Total Categories: <strong className="text-foreground">{categories.length}</strong>
        </span>
        <span>•</span>
        <span>
          Root Categories: <strong className="text-foreground">{rootCategoriesCount}</strong>
        </span>
        <span>•</span>
        <span>
          Subcategories: <strong className="text-foreground">{subcategoriesCount}</strong>
        </span>
      </div>

      {/* ── Tree Table View ────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-border overflow-hidden bg-card shadow-2xs">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[45%]">Category Hierarchy</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Level / Parent</TableHead>
              <TableHead>Products</TableHead>
              <TableHead>Sort</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-16 text-sm">
                  {isSearching ? (
                    `No categories match "${searchQuery}"`
                  ) : (
                    <>
                      No categories yet.{" "}
                      <Link href="/admin/categories/new" className="text-primary underline underline-offset-2">
                        Add your first one.
                      </Link>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map(({ category, children, depth }) => {
                const hasChildren = children.length > 0;
                const isExpanded = isSearching || expandedNodes.has(category.id);
                const isRoot = depth === 0;

                return (
                  <TableRow
                    key={category.id}
                    className={`group transition-colors ${
                      isRoot ? "bg-background font-normal" : "bg-muted/10 hover:bg-muted/30"
                    }`}
                  >
                    {/* Category Hierarchy Column */}
                    <TableCell className="py-3">
                      <div
                        className="flex items-center gap-2"
                        style={{ paddingLeft: `${depth * 24}px` }}
                      >
                        {/* Connector icon for subcategories */}
                        {depth > 0 && (
                          <CornerDownRight className="w-4 h-4 text-muted-foreground/40 shrink-0 -ml-1" />
                        )}

                        {/* Expand / Collapse Toggle Button */}
                        {hasChildren ? (
                          <button
                            type="button"
                            onClick={() => toggleExpand(category.id)}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                            aria-label={isExpanded ? "Collapse subcategories" : "Expand subcategories"}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-primary" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-muted-foreground" />
                            )}
                          </button>
                        ) : (
                          <div className="w-6 h-6 flex items-center justify-center shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                          </div>
                        )}

                        {/* Category Image / Thumbnail */}
                        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20">
                          {category.image_url ? (
                            <Image
                              src={category.image_url}
                              alt={category.name}
                              fill
                              sizes="36px"
                              className="object-cover"
                            />
                          ) : isRoot ? (
                            <Folder className="h-4 w-4 text-primary/70" />
                          ) : (
                            <FolderTree className="h-4 w-4 text-muted-foreground/60" />
                          )}
                        </div>

                        {/* Category Name & Meta */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/category/${category.slug}`}
                              target="_blank"
                              className={`leading-tight hover:underline ${
                                isRoot
                                  ? "font-semibold text-foreground text-sm"
                                  : "font-medium text-foreground/90 text-sm"
                              }`}
                            >
                              {category.name}
                            </Link>

                            {hasChildren && (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-primary/5 text-primary border-primary/20 px-1.5 py-0"
                              >
                                {children.length} subcat{children.length !== 1 ? "s" : ""}
                              </Badge>
                            )}

                            {category.hidden && (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground py-0">
                                Hidden
                              </Badge>
                            )}
                          </div>

                          {category.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 max-w-sm truncate">
                              {category.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Slug */}
                    <TableCell className="text-muted-foreground text-xs font-mono">
                      {category.slug}
                    </TableCell>

                    {/* Level / Parent */}
                    <TableCell>
                      {isRoot ? (
                        <Badge variant="secondary" className="text-[11px] font-medium bg-slate-100 text-slate-700">
                          Root Level
                        </Badge>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs text-foreground font-medium flex items-center gap-1">
                            <Folder className="w-3 h-3 text-muted-foreground" />
                            {category.parent?.name || "—"}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            Level {depth + 1} Subcategory
                          </span>
                        </div>
                      )}
                    </TableCell>

                    {/* Product Count */}
                    <TableCell>
                      <Badge
                        variant={category.product_count > 0 ? "secondary" : "outline"}
                        className="text-[11px]"
                      >
                        {category.product_count} product{category.product_count !== 1 ? "s" : ""}
                      </Badge>
                    </TableCell>

                    {/* Sort Order */}
                    <TableCell className="text-muted-foreground text-xs">
                      {category.sort_order}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right">
                      <CategoryRowActions
                        categoryId={category.id}
                        categoryName={category.name}
                        productCount={category.product_count}
                        hidden={category.hidden}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
