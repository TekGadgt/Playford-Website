import { logoZip } from "../../lib/logoZip";

export const GET = async () => {
  const { bytes } = await logoZip();
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/zip" } });
};
