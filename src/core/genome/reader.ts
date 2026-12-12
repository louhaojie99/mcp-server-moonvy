import { TRAVERSAL_LIMITS } from "../../constants";
import { MoonvyError } from "../../errors";
import type { GenomeNode, JsonObject } from "../../types/moonvy";
import type {
  DesignMeta,
  DesignTokens,
  DesignUnits,
  EffectStyle,
  FlatLayerIndex,
  LayerRow,
  LayerTree,
  LayerTreeNode,
  LineHeightDetail,
  NodeStyle,
  TraversalOptions,
  TreeOptions,
  UnitConfig,
} from "../../types/style";
import { roundTo, uniqueByKey, uniqueSortedNumbers, uniqueSortedStrings } from "../../utils/number";
import {
  asRecord,
  childrenOf,
  getString,
  isRecord,
  pickDefined,
  records,
  stringify,
} from "../../utils/record";
import { getRect, relativeMetrics } from "./layout";
import { extractNodeStyle } from "./style";
import { inferDesignUnits } from "./units";

/** 节点及其父图层。 */
export interface FoundNode {
  node: GenomeNode;
  parent: GenomeNode | null;
}

const nodeIdOf = (node: GenomeNode): string => stringify(node.id ?? node.nodeId);

/** 取 genome 的顶层画板。 */
export const getGenomePages = (genome: unknown): GenomeNode[] => {
  if (!isRecord(genome)) return [];
  if (Array.isArray(genome.pages)) return records(genome.pages);
  return records(asRecord(genome.document).children);
};

const containsNode = (root: GenomeNode, target: GenomeNode): boolean => {
  if (root === target || nodeIdOf(root) === nodeIdOf(target)) return true;
  return childrenOf(root).some((child) => containsNode(child, target));
};

/** `node` 所在的画板，找不到时取第一个。 */
const findContainingPage = (
  pages: readonly GenomeNode[],
  node: GenomeNode | null,
): GenomeNode | null => {
  if (!node) return pages[0] ?? null;
  return pages.find((page) => containsNode(page, node)) ?? pages[0] ?? null;
};

/** 按 ID 查找图层。ID 可能带前缀（如 `page;4:1224`），因此同时比较最后一段。 */
const findNode = (pages: readonly GenomeNode[], targetId: string): FoundNode | null => {
  const wanted = targetId.trim();
  const shortId = wanted.split(";").pop() ?? wanted;
  if (!wanted) return null;

  const matches = (id: string): boolean =>
    id !== "" && (id === wanted || id === shortId || id.endsWith(shortId) || wanted.endsWith(id));

  const visit = (node: GenomeNode, parent: GenomeNode | null): FoundNode | null => {
    if (matches(nodeIdOf(node))) return { node, parent };
    for (const child of childrenOf(node)) {
      const found = visit(child, node);
      if (found) return found;
    }
    return null;
  };

  for (const page of pages) {
    const found = visit(page, null);
    if (found) return found;
  }
  return null;
};

/** 把遍历参数限制在允许范围内，无效时取默认值。 */
const bounded = (value: number | undefined, fallback: number, min: number, max: number): number => {
  const number = roundTo(value);
  return number === null ? fallback : Math.min(max, Math.max(min, number));
};

const pagesInScope = (
  pages: readonly GenomeNode[],
  frameId: string | null | undefined,
): GenomeNode[] => {
  if (!frameId) return [...pages];
  const scoped = pages.filter((page) => nodeIdOf(page) === frameId);
  if (scoped.length === 0) {
    throw new MoonvyError("NOT_FOUND", `Frame ${frameId} was not found in the design.`);
  }
  return scoped;
};

const isShadow = (effect: EffectStyle): boolean => effect.type.toLowerCase().includes("shadow");

/** 收集间距：子图层到父图层边缘的距离，以及相邻图层间的间隙。 */
const collectSpacing = (node: GenomeNode, values: number[]): void => {
  const children = childrenOf(node).filter(
    (child) => child.visible !== false && child.hidden !== true,
  );
  if (children.length > 0) {
    const parentRect = getRect(node);
    const rects = children.map((child) => relativeMetrics(child, node));
    const left = Math.min(...rects.map((rect) => rect.relativeX));
    const top = Math.min(...rects.map((rect) => rect.relativeY));
    const right = parentRect.width - Math.max(...rects.map((rect) => rect.relativeX + rect.width));
    const bottom =
      parentRect.height - Math.max(...rects.map((rect) => rect.relativeY + rect.height));
    for (const value of [left, top, right, bottom]) {
      if (value > 0) values.push(roundTo(value) ?? value);
    }

    const byX = [...rects].sort((a, b) => a.relativeX - b.relativeX);
    for (let index = 1; index < byX.length; index += 1) {
      const previous = byX[index - 1];
      const current = byX[index];
      if (!previous || !current) continue;
      const gap = current.relativeX - (previous.relativeX + previous.width);
      if (gap > 0) values.push(roundTo(gap) ?? gap);
    }
    const byY = [...rects].sort((a, b) => a.relativeY - b.relativeY);
    for (let index = 1; index < byY.length; index += 1) {
      const previous = byY[index - 1];
      const current = byY[index];
      if (!previous || !current) continue;
      const gap = current.relativeY - (previous.relativeY + previous.height);
      if (gap > 0) values.push(roundTo(gap) ?? gap);
    }
  }
  for (const child of children) collectSpacing(child, values);
};

/** genome 读取器。 */
export interface GenomeReader {
  /** 顶层画板。 */
  readonly pages: readonly GenomeNode[];
  /** 遍历范围内的画板。 */
  pagesInScope: (frameId?: string | null) => GenomeNode[];
  /** `node` 所在画板的单位换算。 */
  unitsFor: (node: GenomeNode | null) => DesignUnits;
  /** 按 ID 查找图层，找不到返回 null。 */
  findNode: (targetId: string) => FoundNode | null;
  /** 图层的完整样式。 */
  extractNodeStyle: (node: GenomeNode, parent?: GenomeNode | null) => NodeStyle;
  /** 扁平图层索引。 */
  flatten: (options?: TraversalOptions) => FlatLayerIndex;
  /** 嵌套图层树。 */
  buildTree: (options?: TreeOptions) => LayerTree;
  /** 整张设计稿的设计 Token。 */
  extractTokens: () => DesignTokens;
  /** 文件元数据与画板列表。 */
  extractDesignMeta: (nodeMeta?: JsonObject) => DesignMeta;
}

/** 把 genome 与单位配置绑定，提供样式与遍历的读取方法。 */
export const createGenomeReader = (genome: unknown, unitConfig: UnitConfig): GenomeReader => {
  const pages = getGenomePages(genome);

  const unitsFor = (node: GenomeNode | null): DesignUnits => {
    const page = findContainingPage(pages, node);
    return inferDesignUnits(getRect(page).width, unitConfig);
  };

  const extractNodeStyleFor = (node: GenomeNode, parent: GenomeNode | null = null): NodeStyle =>
    extractNodeStyle(asRecord(genome), node, parent, unitsFor(node));

  const flatten = (options: TraversalOptions = {}): FlatLayerIndex => {
    const maxNodes = bounded(
      options.maxNodes,
      TRAVERSAL_LIMITS.defaultMaxNodes,
      1,
      TRAVERSAL_LIMITS.hardMaxNodes,
    );
    const includeHidden = options.includeHidden === true;
    const rows: LayerRow[] = [];

    const visit = (node: GenomeNode, parent: GenomeNode | null, depth: number): void => {
      if (rows.length >= maxNodes) return;
      const style = extractNodeStyleFor(node, parent);
      if (includeHidden || style.visible) {
        rows.push({
          id: nodeIdOf(node),
          name: stringify(node.name),
          type: stringify(node.type),
          depth,
          ...style.layout,
        });
      }
      for (const child of childrenOf(node)) visit(child, node, depth + 1);
    };

    for (const page of pagesInScope(pages, options.frameId)) visit(page, null, 0);
    return { nodes: rows, truncated: rows.length >= maxNodes, maxNodes };
  };

  const buildTree = (options: TreeOptions = {}): LayerTree => {
    const maxDepth = bounded(
      options.maxDepth,
      TRAVERSAL_LIMITS.defaultMaxDepth,
      0,
      TRAVERSAL_LIMITS.hardMaxDepth,
    );
    const maxNodes = bounded(
      options.maxNodes,
      TRAVERSAL_LIMITS.defaultMaxNodes,
      1,
      TRAVERSAL_LIMITS.hardMaxNodes,
    );
    const withStyle = options.withStyle !== false;
    const includeHidden = options.includeHidden === true;
    let count = 0;
    let truncated = false;

    const convert = (
      node: GenomeNode,
      parent: GenomeNode | null,
      depth: number,
    ): LayerTreeNode | null => {
      if (count >= maxNodes) {
        truncated = true;
        return null;
      }
      const style = extractNodeStyleFor(node, parent);
      if (!includeHidden && !style.visible) return null;
      count += 1;

      const output: LayerTreeNode = {
        id: nodeIdOf(node),
        name: stringify(node.name),
        type: stringify(node.type),
        ...style.layout,
      };
      if (style.typography?.text) output.text = style.typography.text;
      if (withStyle) output.style = style;

      const children = childrenOf(node);
      if (depth < maxDepth) {
        const nested = children
          .map((child) => convert(child, node, depth + 1))
          .filter((child): child is LayerTreeNode => child !== null);
        if (nested.length > 0) output.children = nested;
      } else if (children.length > 0) {
        // 提示模型可增大 maxDepth 继续展开。
        output.childCount = children.length;
      }
      return output;
    };

    const tree = pagesInScope(pages, options.frameId)
      .map((page) => convert(page, null, 0))
      .filter((page): page is LayerTreeNode => page !== null);

    return { tree, nodeCount: count, truncated, maxDepth, maxNodes };
  };

  const extractTokens = (): DesignTokens => {
    const colors: string[] = [];
    const gradients: string[] = [];
    const fontFamilies: string[] = [];
    const fontSizes: number[] = [];
    const fontWeights: string[] = [];
    const lineHeights: number[] = [];
    const lineHeightDetails: LineHeightDetail[] = [];
    const letterSpacings: number[] = [];
    const radii: number[] = [];
    const spacing: number[] = [];
    const shadows: EffectStyle[] = [];

    const visit = (node: GenomeNode): void => {
      const style = extractNodeStyleFor(node);
      for (const fill of style.fills) {
        if (fill.includes("gradient(")) gradients.push(fill);
        else if (!fill.startsWith("image:")) colors.push(fill);
      }
      for (const border of style.borders) if (border.color) colors.push(border.color);

      const typography = style.typography;
      if (typography) {
        if (typography.color) colors.push(typography.color);
        if (typography.fontFamily) fontFamilies.push(typography.fontFamily);
        if (typography.fontSize !== null) fontSizes.push(typography.fontSize);
        if (typography.fontWeight !== null) fontWeights.push(String(typography.fontWeight));
        if (typography.lineHeight !== null) lineHeights.push(typography.lineHeight);
        if (typography.lineHeightUnit !== null) {
          lineHeightDetails.push({
            value: typography.lineHeight,
            unit: typography.lineHeightUnit,
            css: style.css.lineHeight ?? null,
          });
        }
        if (typography.letterSpacing !== null) letterSpacings.push(typography.letterSpacing);
      }

      const radius = style.borderRadius;
      if (Array.isArray(radius)) radii.push(...radius);
      else if (radius !== null) radii.push(radius);

      shadows.push(...style.effects.filter(isShadow));
      for (const child of childrenOf(node)) visit(child);
    };

    for (const page of pages) {
      visit(page);
      collectSpacing(page, spacing);
    }

    return {
      units: unitsFor(null),
      colors: uniqueSortedStrings(colors),
      gradients: uniqueSortedStrings(gradients),
      fontFamilies: uniqueSortedStrings(fontFamilies),
      fontSizes: uniqueSortedNumbers(fontSizes),
      fontWeights: uniqueSortedStrings(fontWeights),
      lineHeights: uniqueSortedNumbers(lineHeights),
      lineHeightDetails: uniqueByKey(lineHeightDetails, (detail) => JSON.stringify(detail)),
      letterSpacings: uniqueSortedNumbers(letterSpacings),
      radii: uniqueSortedNumbers(radii),
      spacing: uniqueSortedNumbers(spacing),
      shadows: uniqueByKey(shadows, (effect) => JSON.stringify(effect)),
    };
  };

  const extractDesignMeta = (nodeMeta: JsonObject = {}): DesignMeta => {
    const frames = pages.map((page) => ({
      id: nodeIdOf(page),
      name: stringify(page.name, "Untitled"),
      ...getRect(page),
      childCount: childrenOf(page).length,
    }));
    const preview = asRecord(nodeMeta.preview);
    const rawUpdatedAt =
      pickDefined(nodeMeta, [
        "updatedAt",
        "updated_at",
        "updateTime",
        "_updateDate",
        "modifDate",
        "mtime",
      ]) ?? pickDefined(asRecord(nodeMeta.meta), ["uploadDate"]);
    const rawVersion = pickDefined(nodeMeta, ["versionId", "version_id"]);
    const source = asRecord(genome);
    const rawGenomeVersion = source.genomeVer ?? source.version;
    const isScalar = (value: unknown): value is string | number =>
      typeof value === "string" || typeof value === "number";

    return {
      id: stringify(pickDefined(nodeMeta, ["id", "nodeId"])),
      title: stringify(pickDefined(nodeMeta, ["name", "title"]), frames[0]?.name ?? "Untitled"),
      genomeVersion: isScalar(rawGenomeVersion) ? rawGenomeVersion : null,
      frameCount: frames.length,
      frames,
      units: unitsFor(null),
      preview: getString(preview.large) ?? getString(preview.normal),
      updatedAt: isScalar(rawUpdatedAt) ? rawUpdatedAt : null,
      version: {
        id: getString(rawVersion),
        number: roundTo(nodeMeta.versionLastNo),
        count: roundTo(nodeMeta.versionLen),
      },
    };
  };

  return {
    pages,
    pagesInScope: (frameId) => pagesInScope(pages, frameId),
    unitsFor,
    findNode: (targetId) => findNode(pages, targetId),
    extractNodeStyle: extractNodeStyleFor,
    flatten,
    buildTree,
    extractTokens,
    extractDesignMeta,
  };
};
