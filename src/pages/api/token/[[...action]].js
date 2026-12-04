import { endpoint } from "../../../server/db.mjs";
import { tokenEndpoint } from "../../../server/auth.mjs";

export default endpoint(tokenEndpoint);
