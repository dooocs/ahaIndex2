interface Chunk {
  key: string;
  authors: string[];
  cards?: HTMLElement[];
}

// The small author index lets us skip empty pages in a filtered timeline.
// Post markup and media stay off the initial page until the reader asks.
export function feedHistory(stream: HTMLElement, posts: HTMLElement[]) {
  const chunks: Chunk[] = JSON.parse(stream.dataset.history ?? '[]');
  const initial = posts.length;
  const authors = [...posts.map(post => post.dataset.author!), ...chunks.flatMap(chunk => chunk.authors)];

  function nextEnd(start: number, matches: (author: string) => boolean) {
    let end = start;
    let added = 0;
    for (let i = start; i < authors.length; i++) {
      if (!matches(authors[i])) continue;
      end = i + 1;
      if (++added === 20) break;
    }
    return end;
  }

  async function load(chunk: Chunk, signal: AbortSignal) {
    if (chunk.cards) return chunk.cards;
    const res = await fetch(`/feed/history/${chunk.key}`, { signal });
    if (!res.ok) throw new Error(`Feed history: ${res.status}`);
    // Parse into an inert template: even video posters should wait for insertion.
    const root = document.createElement('template');
    root.innerHTML = await res.text();
    const template = root.content.querySelector<HTMLTemplateElement>('template[data-feed-chunk]');
    const cards = Array.from(template?.content.querySelectorAll<HTMLElement>('.feed-post') ?? []);
    if (template?.dataset.feedChunk !== chunk.key || cards.length !== chunk.authors.length
        || cards.some((card, i) => card.dataset.author !== chunk.authors[i])) {
      throw new Error('Feed history does not match this page');
    }
    chunk.cards = cards;
    return cards;
  }

  async function appendUntil(end: number, signal: AbortSignal) {
    if (end <= posts.length) return;
    let offset = initial;
    const needed = [];
    for (const chunk of chunks) {
      if (offset >= end) break;
      const start = offset;
      offset += chunk.authors.length;
      if (offset > posts.length) {
        needed.push(load(chunk, signal).then(cards => cards.slice(Math.max(0, posts.length - start), end - start)));
      }
    }
    const added = (await Promise.all(needed)).flat();
    if (signal.aborted) return;
    stream.append(...added);
    posts.push(...added);
  }

  return { nextEnd, appendUntil };
}
