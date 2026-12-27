import { serveBrandFile } from "../lib/brand";

export const GET = () => serveBrandFile("image/x-icon", "icons", "favicon.ico");
