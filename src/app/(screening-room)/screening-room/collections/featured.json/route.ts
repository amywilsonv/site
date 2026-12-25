import { collectionHref, collectionPreview, loadCollections } from "../../../editorial-collections";

export async function GET() {
  const { featured } = await loadCollections();
  if (!featured) return Response.json(null);
  const { image, position } = await collectionPreview(featured, "homepage");
  return Response.json({
    id: featured.id, title: featured.title, description: featured.description,
    href: collectionHref(featured.id), image,
    position,
  });
}
