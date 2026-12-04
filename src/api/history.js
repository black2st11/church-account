import axios from "axios";
import { tokenStorage } from "./auth";

async function request(method, path, data, params) {
  try {
    return await axios({
      method,
      url: "/api/history/" + path,
      data,
      params,
      headers: path === "camera-entry" ? undefined : { Authorization: "Bearer " + tokenStorage().getItem("access") },
    });
  } catch {
    return false;
  }
}

export const getHistories = (date) =>
  request("GET", "get_items", undefined, { date });
export const getHistory = (id) => request("GET", String(id));
export const saveHistory = (entry) => request("POST", "", entry);
export const updateHistory = ({ id, ...entry }) =>
  request("PUT", String(id), entry);
export const deleteHistory = ({ id, ids = [] }) =>
  request("POST", "discard", { pk: [...ids, id] });
export const getDeletedHistories = () => request("GET", "deleted");
export const recoverHistory = (pk) => request("POST", "recover", { pk });
export const destroyHistory = (pk) => request("DELETE", String(pk));
export const isActive = async () =>
  (await request("GET", "is_active"))?.data === true;
export const getFile = (path) => request("GET", path);

export const isCameraActive = async () =>
  (await request("GET", "camera-entry"))?.data === true;
export const saveCameraEntry = (entry) => request("POST", "camera-entry", entry);
