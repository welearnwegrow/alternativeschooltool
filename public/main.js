import { boot } from "./app.js";
import { api } from "./api.js";
boot(api, document.body.dataset.mode);
