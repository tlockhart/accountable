import { resource } from "../../shared/api/resource";
import type { DeleteImpact, Deal } from "../../shared/api/types";

export const dealsApi = resource<Deal, Deal, DeleteImpact["deal"]>("deals");
