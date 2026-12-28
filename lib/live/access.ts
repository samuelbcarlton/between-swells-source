type LiveEnvironment = {
  node: string;
  vercel?: string;
  target?: string;
  local?: string;
  preview?: string;
  production?: string;
};

export function liveEnabled({ node, vercel, target, local, preview, production }: LiveEnvironment) {
  if (!vercel && !target) return node === "development" && local === "1";
  if (node !== "production" || vercel !== "1") return false;
  // Set the preview switch only on a deployment protected by Vercel Authentication.
  if (target === "preview") return preview === "1";
  return target === "production" && production === "1";
}
