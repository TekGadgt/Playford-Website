import { serveBrandFile } from "../lib/brand";

export const GET = () => serveBrandFile("image/png", "icons", "apple-touch-icon.png");
