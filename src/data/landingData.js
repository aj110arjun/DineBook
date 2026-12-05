/** Static landing-page data: featured cuisines and the Unsplash photo URL helper. */

/** Cuisines shown on the landing page with their cover photo ids. */
export const cuisines = [
  { name: "Italian", image: "photo-1473093295043-cdd812d0e601" },
  { name: "Japanese", image: "photo-1579871494447-9811cf80d66c" },
  { name: "Indian", image: "photo-1585937421612-70a008356fbe" },
  { name: "Mexican", image: "photo-1565299624946-b28f40a0ae38" },
  { name: "Thai", image: "photo-1559847844-5315695dadae" },
  { name: "Chinese", image: "photo-1563245372-f21724e3856d" },
  { name: "Mediterranean", image: "photo-1547592180-85f173990554" },
  { name: "Korean", image: "photo-1498654896293-37a009fdcdcb" },
];

/** Build an Unsplash image URL for a photo id at the given width. */
export const photo = (id, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
