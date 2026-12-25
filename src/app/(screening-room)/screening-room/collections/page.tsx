import { collectionHref, collectionPreview, loadCollections } from "../../editorial-collections";
import { ScreeningRoomBreadcrumb, ScreeningRoomFrame } from "../../screening-room-frame";
import s from "./collections.module.css";
import a from "./archive.module.css";

export const metadata = { title: "Collections" };

function FolioEntry({ preview, featured = false }: {
  preview: Awaited<ReturnType<typeof collectionPreview>>; featured?: boolean;
}) {
  const { collection, image, imageTitle, position } = preview;
  const titleId = `collection-${collection.id}`;
  const Heading = featured ? "h2" : "h3";
  return <a className={a.entry} data-featured={featured || undefined}
    data-accent={collection.archiveAccent} data-artwork={Boolean(image)}
    href={collectionHref(collection.id)} aria-labelledby={titleId}>
    <div className={a.copy}>
      {featured && <p className={a.label}>Featured collection</p>}
      <Heading id={titleId} className={a.entryTitle}>{collection.title}</Heading>
      <p className={a.description}>{collection.description}</p>
    </div>
    {image && <figure className={a.artwork}>
      <div className={a.crop}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" width={1280} height={640} style={{ objectPosition: position }}
          fetchPriority={featured ? "high" : undefined} loading={featured ? undefined : "lazy"} />
      </div>
      <figcaption>{imageTitle}</figcaption>
    </figure>}
  </a>;
}

export default async function Collections() {
  const { featured, collections } = await loadCollections();
  const others = collections.filter(item => item.id !== featured?.id);
  const [lead, past] = await Promise.all([
    featured ? collectionPreview(featured, "archive") : undefined,
    Promise.all(others.map(item => collectionPreview(item, "archive"))),
  ]);
  return <ScreeningRoomFrame active="discover" navigation={null}>
    <article className={`${s.page} ${a.folio}`}>
      <ScreeningRoomBreadcrumb parent={{ href: "/screening-room/#editorial-collections", label: "Discover" }} current="Collections" />
      <h1 className={a.title}>Collections</h1>
      {lead && <FolioEntry preview={lead} featured />}
      {past.length > 0 && <section className={a.archive} aria-labelledby="archive-title">
        <h2 id="archive-title">From the archive</h2>
        <ul>{past.map(preview => <li key={preview.collection.id}>
          <FolioEntry preview={preview} />
        </li>)}</ul>
      </section>}
    </article>
  </ScreeningRoomFrame>;
}
