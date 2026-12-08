// Companies shown in the dashboard. Each one is a JSON seed built from its books (here: Zoho Books + Zoho Inventory).
import list from "./companies/index.json";
import saarthi from "./companies/saarthi.json";

export const COMPANIES = list;
export const DEFAULT_COMPANY = "saarthi";
const loaders = {
  saarthi: async () => saarthi,
};
export const companyMeta = (key) => list.find((c) => c.key === key) || list[0];
export async function loadCompany(key) {
  const k = loaders[key] ? key : DEFAULT_COMPANY;
  return { key: k, data: await loaders[k]() };
}
export const reportUrl = (key, filename) => `/reports/${key}/${encodeURIComponent(filename)}`;
