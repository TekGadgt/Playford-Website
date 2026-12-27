import { serveBrandFile } from "../lib/brand";

export const GET = () => serveBrandFile("image/png", "icons", "icon-512.png");
