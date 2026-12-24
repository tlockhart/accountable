import { resource } from "../../shared/api/resource";
import type {
  Contact,
  ContactDetail,
  DeleteImpact,
} from "../../shared/api/types";

export const contactsApi = resource<
  Contact,
  ContactDetail,
  DeleteImpact["contact"]
>("contacts");
