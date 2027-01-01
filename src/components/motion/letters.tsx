/** A title whose letters open out one after another. Read as one word by screen readers. */
export function Letters({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{[...text].map((letter, i) => <span key={`${i}${letter}`} className="letter" style={{ '--i': i } as React.CSSProperties}>{letter}</span>)}</span>
    </>
  );
}
