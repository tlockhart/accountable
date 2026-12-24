import { resource } from "../../shared/api/resource";
import type {
  DeleteImpact,
  Organization,
  OrganizationDetail,
} from "../../shared/api/types";

export const organizationsApi = resource<
  Organization,
  OrganizationDetail,
  DeleteImpact["organization"]
>("organizations");
