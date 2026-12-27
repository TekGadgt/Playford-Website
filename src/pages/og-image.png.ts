import { serveBrandFile } from "../lib/brand";

export const GET = () => serveBrandFile("image/png", "icons", "og-image.png");
