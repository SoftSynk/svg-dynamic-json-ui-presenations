/** Build a presentation from authored diagrams in screenshot order. */
export function referenceDeck(title, scenes) {
  return {
    version: '1.0',
    title,
    slides: scenes.map(({ id, title, ...props }) => ({
      id,
      title,
      root: { id: id + '-artboard', type: 'diagram', props: { ...props, fullBleed: true } },
    })),
  };
}
