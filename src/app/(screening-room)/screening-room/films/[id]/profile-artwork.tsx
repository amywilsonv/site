"use client";

import { useEffect, useRef, type ImgHTMLAttributes } from "react";

export function ProfileArtwork({ alt = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (element?.complete) element.hidden = element.naturalWidth === 0;
  }, [props.src]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={alt} ref={image}
      onLoad={event => { event.currentTarget.hidden = false; }}
      onError={event => { event.currentTarget.hidden = true; }} />
  );
}
