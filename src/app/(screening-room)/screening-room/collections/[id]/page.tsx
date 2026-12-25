import { notFound } from "next/navigation";
import { collectionDetails, collectionHref, findCollection, loadCollections } from "../../../editorial-collections";
import { ScreeningRoomBreadcrumb, ScreeningRoomFrame } from "../../../screening-room-frame";
import s from "../collections.module.css";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props) {
  const item = findCollection((await params).id);
  return { title: item?.title || "Editorial collection", description: item?.description };
}

export default async function Collection({ params }: Props) {
  const [{ id }, { collections }] = await Promise.all([params, loadCollections()]);
  const item = collections.find(collection => collection.id === id);
  if (!item) notFound();
  const { entries, artwork, position } = await collectionDetails(item);
  const cover = artwork?.backdrop || artwork?.poster;
  const back = `${collectionHref(item.id)}#films`;
  return <ScreeningRoomFrame active="discover" navigation={null}>
    <article className={s.page}>
      <ScreeningRoomBreadcrumb parent={{ href: "/screening-room/collections", label: "Collections" }} current={item.title} />
      <header className={s.hero}>
        <div className={s.heroCopy}>
          <h1 className={s.title}>{item.title}</h1>
          <p className={s.lede}>{item.description}</p>
          <a className={s.cta} href="#films">Explore the films</a>
        </div>
        {cover && <figure className={s.cover}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover} alt="" width={1280} height={720} fetchPriority="high" style={{ objectPosition: position }} />
          <figcaption>{artwork?.title}</figcaption>
        </figure>}
      </header>
      <section id="films" aria-labelledby="collection-films-title" className={s.films}>
        <h2 id="collection-films-title">The films</h2>
        <ol>{entries.map(entry => {
          const image = entry.backdrop || entry.poster;
          return <li key={entry.workId}>
            <div className={s.still}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image && <img src={image} alt="" width={960} height={540} loading="lazy" />}
            </div>
            <div className={s.filmCopy}>
              <h3><a href={`${entry.href}&${new URLSearchParams({ back })}`} data-sr-film>{entry.title}</a></h3>
              {(entry.year || entry.director) && <p className={s.byline}>{[entry.director, entry.year].filter(Boolean).join(" · ")}</p>}
              {entry.note && <p className={s.note}>{entry.note}</p>}
            </div>
          </li>;
        })}</ol>
      </section>
      <footer className={s.credits}>
        {item.status === "provisional" && <p>Collection and notes are provisional.</p>}
        <p>Film imagery from <a href="https://www.themoviedb.org/">TMDB</a>.
          This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </footer>
    </article>
  </ScreeningRoomFrame>;
}
