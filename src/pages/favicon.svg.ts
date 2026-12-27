import { serveBrandFile } from "../lib/brand";

export const GET = () => serveBrandFile("image/svg+xml", "icons", "favicon.svg");
