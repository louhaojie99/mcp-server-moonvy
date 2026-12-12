import {
  DEFAULT_API_BASE,
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_MAX_GENOME_BYTES,
  DEFAULT_RPX_BASE_WIDTH,
} from "./constants";
import type { UnitConfig } from "./types/style";
import { toFiniteNumber, toPositiveInteger } from "./utils/number";

/** 环境变量，可注入以便测试。 */
export type Environment = Record<string, string | undefined>;

export interface MoonvyConfig extends UnitConfig {
  /** 月维访问令牌，未配置时为空字符串。 */
  token: string;
  apiBase: string;
  cacheTtlMs: number;
  maxGenomeBytes: number;
  /** 是否输出调试日志。 */
  debug: boolean;
}

/** 去掉令牌的 `Bearer ` 前缀和首尾空白。 */
export const normalizeToken = (value: unknown): string =>
  String(value ?? "")
    .trim()
    .replace(/^Bearer\s+/i, "")
    .trim();

const readUnit = (value: string | undefined): UnitConfig["cssUnit"] => {
  const unit = (value ?? "auto").trim().toLowerCase();
  return unit === "px" || unit === "rpx" ? unit : "auto";
};

/** 从环境变量读取配置。非法取值回退为默认值；缺少令牌时不报错，由需要令牌的工具调用报错。 */
export const loadConfig = (env: Environment = process.env): MoonvyConfig => {
  const rpxScale = toFiniteNumber(env.MOONVY_RPX_SCALE);
  return {
    token: normalizeToken(env.MOONVY_TOKEN),
    apiBase: (env.MOONVY_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, ""),
    cacheTtlMs: toPositiveInteger(env.MOONVY_CACHE_TTL_MS, DEFAULT_CACHE_TTL_MS),
    maxGenomeBytes: toPositiveInteger(env.MOONVY_MAX_GENOME_BYTES, DEFAULT_MAX_GENOME_BYTES),
    cssUnit: readUnit(env.MOONVY_CSS_UNIT),
    rpxBaseWidth: toPositiveInteger(env.MOONVY_RPX_BASE_WIDTH, DEFAULT_RPX_BASE_WIDTH),
    rpxScale: rpxScale !== null && rpxScale > 0 ? rpxScale : null,
    debug: ["1", "true", "yes"].includes((env.MOONVY_DEBUG ?? "").trim().toLowerCase()),
  };
};
