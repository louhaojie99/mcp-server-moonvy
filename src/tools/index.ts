import { registerAssetTools } from "./assets";
import { registerCacheTools } from "./cache";
import { registerDesignTools } from "./design";
import { registerProjectTools } from "./project";
import type { ToolModule } from "./types";

/** 全部工具模块。 */
export const toolModules: readonly ToolModule[] = [
  registerProjectTools,
  registerDesignTools,
  registerAssetTools,
  registerCacheTools,
];
